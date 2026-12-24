# 艾景特工作怎么样？用三份 Word 采购单验收 AI 办公软件

**如果软件许可是 12 个月，维护服务是 36 个月，能不能把这份采购单概括成“买了三年软件”？** 不能。最容易漏掉的是，数字都在，但它们对应的项目变了。

这是艾景特工作（又称艾景特办公，Aijentra Work，原 OpenWorkBuddy）项目组做的工具测试。下面三份 Word 为虚构练习材料，**不代表产品套餐、报价或真实授权条款**。本次测了软件的 `read_document` 工具，没有调用大模型，也没有模拟用户操作桌面界面。

## 先下载，再看答案

[下载 A.docx](assets/word-check/A.docx)　[下载 B.docx](assets/word-check/B.docx)　[下载 C.docx](assets/word-check/C.docx)

想比较不同 AI 办公软件，可以给每款工具开一个新会话，上传相同的三份文件，只发送下面这段话，不要把答案一并发过去。

> 按文件分别列出软件许可期、维护服务期、页脚文件状态。每个值注明所在行或页脚；没有证据写“未读到”。再比较 A 和 B、B 和 C，各自改了什么？不要根据文件名推断哪个版本有效。

使用本项目桌面版，可从[正式发行页](https://github.com/CatCatUncle/AijentraWork/releases/latest)下载 Mac 或 Windows 安装包。首次使用需要连接模型或已配置的执行引擎，参见[快速开始](https://openworkbuddy.work/guides/quick-start/)。个人非商业使用免费不代表云模型免费。

## 拿到结果后，按字段核对

| 文件 | 软件许可 | 维护服务 | 页脚状态 |
| --- | ---: | ---: | --- |
| A | 12 个月 | 36 个月 | 仅供评估 |
| B | 36 个月 | 12 个月 | 仅供评估 |
| C | 36 个月 | 12 个月 | 待复核 |

- **A → B：** 两项期限对调，页脚不变。若只提取所有数字并排序，两份文件都会得到 12、36，无法发现变化。
- **B → C：** 表格没变，只有页脚的文件状态改变。正文相同不足以说明文档相同。
- **三份都没有写生效日期。** 不要推算授权到期日，也不要把“待复核”解释成“已批准”。

手工核对时，每个值都要能指回表格里正确的一行或页脚。可记录三份文件共九个字段的正确数，另记两次比较是否准确。用不同模型复测时请记下版本、是否调用工具，以及漏读或误配的原文。没有测试过扫描件、复杂合并单元格、批注或修订模式，不能将结果外推到这些场景。

## 项目组实际跑了什么

使用 [v0.23.0 源码](https://github.com/CatCatUncle/AijentraWork/tree/bef27a2e0f8b17529f5c79eeb30b0770c95c67f7)、Node.js 25.4.0 和本项目已安装的依赖。工具先把每份 Word 转成带行名的表格文本及页脚文本，下面的脚本按行名提取期限、单独读取页脚，再与人工预设值比较。脚本只识别本例的两行和一个页脚，不是通用合同审查程序。

在本仓库根目录完成依赖安装（`npm ci`），将以下代码保存为 `verify.cjs`，执行 `node verify.cjs`。如用 v0.23.0 的旧源码，请另将上面三份文件保存至根目录下的 `docs/assets/word-check/`。程序在临时工作区读副本，退出时自动清理，不需要模型账号。

```js
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const assert = require('node:assert/strict');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'word-check-'));
process.env.OPENWORKBUDDY_HOME = path.join(root, 'state');
async function check() {
  const tools = require(require('./test/lib/mod').mod('tools'));
  const ws = path.join(root,'files');
  const rows = [];
  fs.mkdirSync(ws);
  await tools.withWorkspace(ws, async () => {
    for (const id of ['A','B','C']) {
      const name = id+'.docx';
      fs.copyFileSync(path.join('docs/assets/word-check', name), path.join(ws, name));
      const out = await tools.executeTool('read_document', {path:name}, {});
      assert.equal(out.isError,false,out.content);
      const cells = [...out.content.matchAll(/^\|\s*(软件许可|维护服务)\s*\|\s*(\d+)\s*个月\s*\|/gm)];
      const footer = [...out.content.matchAll(/【页脚】\s*文件状态：([^\r\n]+)/g)];
      assert.equal(cells.length,2,out.content);
      assert.equal(footer.length,1,out.content);
      const byName = Object.fromEntries(cells.map(m=>[m[1],Number(m[2])]));
      const row = [byName['软件许可'],byName['维护服务'],footer[0][1].trim()];
      console.log(id,...row);
      rows.push(row);
    }
  });
  assert.deepEqual(rows, [[12,36,'仅供评估'],[36,12,'仅供评估'],[36,12,'待复核']]);
}
check().catch(e=>{console.error(e);process.exitCode=1;})
  .finally(()=>fs.rmSync(root,{recursive:true,force:true}));
```

本次输出（依次为文件、许可月数、维护月数和状态）：

```text
A 12 36 仅供评估
B 36 12 仅供评估
C 36 12 待复核
```

**工具返回值可提取出这九个字段，不等于模型每次都能答对。** 遇到错误时先看工具是否读到了原文，再查模型有没有把值放错行。这两个问题对应不同的修正办法。

## 企业能只买软件授权吗？

可以自行部署并单独询价。向艾景特科技说明使用主体、人数、部署套数、用途和期限，要求把软件许可期、升级维护期、模型费用与实施服务分列。公司仅内部评估且未用于实际业务时最长免费 30 天；一旦开始实际业务，即使仍在 30 天内或仅在内网，也要事先取得商业授权。对外提供 SaaS 或交付给客户需要另行核对许可范围。

[核对商业授权说明](../COMMERCIAL-LICENSE.md)　[按用途整理软件询价单](https://aijentra.com/ai-office/?utm_source=github&utm_medium=word_check&utm_campaign=license#buy-license)
