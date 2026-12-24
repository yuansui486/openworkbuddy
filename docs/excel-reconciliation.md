# AI 办公助手读对了 Excel，为什么报表仍能差 30 元？

如果只问“汇总表里写了多少”，两个文件的正确答案都是 **726,000**。如果问“明细实际合计是多少”，其中一个文件的答案是 **726,030**。两种问法对应不同的验收要求。

这是艾景特工作（Aijentra Work，又称艾景特办公，原 OpenWorkBuddy）维护方提供的可复现实验。使用 120 笔虚构明细，单位按元计。**没有调用大模型**，也没有测试真实财务系统。读取由项目的 `read_document` 工具完成，复算与比较由下方独立的 Python 脚本完成。

## 只改一个单元格

[原始 Excel 样表](../website/evidence/sample.xlsx)里，“明细”第一行是表头，金额列为 B2:B121。“汇总”B1 保存的是一个数值，不是会联动更新的公式。复制一份，改动“明细”B4，其他单元格不变。

| 检查项 | 原表 | 对照表 |
| --- | ---: | ---: |
| 明细 B4 | 300 | 330 |
| 工具返回的明细第 3 至 6 行金额 | 200、300、400、500 | 200、330、400、500 |
| 这四行的小计 | 1,400 | 1,430 |
| 独立复算全部 120 笔明细 | 726,000 | 726,030 |
| 工具读取的汇总 B1 | 726,000 | 726,000 |
| 明细合计减去汇总值 | 0 | +30 |

第三项检查：读取“不存在的表”。两次均得到 `isError: true` 和实际工作表名称，而非一个看似有效的 0。表格读取成功不代表金额已经核对，行区间小计也不能当作全表合计。

## 不写代码也能复核

1. 下载原表，在副本上把“明细”B4 从 300 改成 330。
2. 在副本中新建一个空白工作表，输入 `=SUM(明细!B2:B121)-汇总!B1`。预期结果为 30。改回 300 后应为 0。
3. 把两个文件分开交给候选系统。不要提前告诉它差额；保留原始文件与每次输出。

> 请分别报告“汇总”B1 的原值、从“明细”B2:B121 复算的合计，以及明细减汇总的差额。列明使用的工作表、范围和行数。若数据不足或表名不存在，说明哪一项无法核对，不要以零补齐。只读，不覆盖源文件。

只给一个总数，或声称两个文件“已核对一致”，均不通过这项业务验收。只有拿到两份表时才能直接比较出是哪一格变了，不要要求系统仅凭单份不平的表定位责任行。

## 命令行复现

实验版本：Aijentra Work 0.23.0，提交 [ccba9bb](https://github.com/CatCatUncle/AijentraWork/tree/ccba9bb068bb53918b2d4b70343574c4342799da)，Node.js v25.4.0。下方使用 Python 3.9+ 标准库和项目已有的 [样表读取脚本](../website/evidence/check.cjs.txt)。本次在该提交的独立源码副本上复用了本机已有依赖；新环境可按以下步骤安装。

```bash
git clone https://github.com/CatCatUncle/AijentraWork.git aijentra-excel
cd aijentra-excel
git checkout --detach ccba9bb068bb53918b2d4b70343574c4342799da
npm ci
```

将下方代码保存为仓库根目录的 `verify.py`，然后运行 `python3 verify.py`。只使用本项目固定版本的合成样本，脚本会检查输入哈希并在临时目录生成对照表。它不是通用 Excel 解析器，不支持随意换表、公式重算或真实账务审计。

```python
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
from xml.etree import ElementTree as ET
import hashlib, json, subprocess

root = Path.cwd()
data = root / "website/evidence"
book = data / "sample.xlsx"
script = data / "check.cjs.txt"
for path, sha in [(book, "b6fec8443373129a7255e8a9b71b9ef631b5ac45e8eab0ae41ab72b8fcd24d8e"),
                  (script, "abc98d66ff3879519250a24f14c8319444f3756bfb064c791efde03d1f3a6ad2")]:
    assert hashlib.sha256(path.read_bytes()).hexdigest() == sha, "样本或脚本版本不匹配"

def inspect_file(path):
    with ZipFile(path) as z:
        def values(n):
            sheet = ET.fromstring(z.read("xl/worksheets/sheet%d.xml" % n))
            return {c.get("r"): c.findtext("{*}v") for c in sheet.iterfind(".//{*}c")}
        detail, summary = values(1), values(2)
    amounts = [int(detail["B%d" % i]) for i in range(2, 122)]
    return sum(amounts[1:5]), sum(amounts), int(summary["B1"])

with TemporaryDirectory() as tmp:
    for change in (False, True):
        path = Path(tmp) / "sample.xlsx"
        if not change:
            path.write_bytes(book.read_bytes())
        else:
            with ZipFile(book) as src, ZipFile(path, "w") as dst:
                for entry in src.infolist():
                    content = src.read(entry)
                    if entry.filename == "xl/worksheets/sheet1.xml":
                        cell = b'<c r="B4"><v>300</v></c>'
                        assert content.count(cell) == 1
                        content = content.replace(cell, cell.replace(b"300", b"330"))
                    dst.writestr(entry, content)
        # Node 从仓库根加载工具，样表和运行时状态都放在临时目录。
        wrapper = "process.chdir(" + json.dumps(tmp) + ");\n" + script.read_text()
        result = json.loads(subprocess.check_output(["node", "-e", wrapper], cwd=root))
        partial, total, stored = inspect_file(path)
        read = [int(row.split("\t")[1]) for row in result[0]["content"].splitlines() if "\t" in row]
        assert read == [200, 330 if change else 300, 400, 500]
        assert sum(read) == partial and int(result[1]["content"].strip().split("\t")[-1]) == stored
        assert [r["isError"] for r in result] == [False, False, True]
        assert total - stored == (30 if change else 0)
        print("B4=%d  B3:B6=%d  B2:B121=%d  汇总B1=%d  差额=%d" %
              (read[1], partial, total, stored, total - stored))
```

本次终端输出：

```text
B4=300  B3:B6=1400  B2:B121=726000  汇总B1=726000  差额=0
B4=330  B3:B6=1430  B2:B121=726030  汇总B1=726000  差额=30
```

## 用于企业选型

把“能读文件”“按指定范围复算”“遇到冲突保留双方原值”分别列进验收单。还需要独立验证模型是否能选择正确工具、处理缺失数据、按岗位控制访问，以及输出能否追溯到输入。以上脚本不能代替这些测试。

项目主体源码可查看，不等于企业可以免费商用。企业只做评估且未用于实际业务时可免费试用最长 30 天；正式使用、客户交付等需要相应商业授权。详见[授权条款](../COMMERCIAL-LICENSE.md)与[交付范围询价清单](commercial-delivery.md)。
