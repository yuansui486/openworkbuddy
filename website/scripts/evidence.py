"""Versioned evidence, readable without JavaScript and linked to the exact test sources."""
import hashlib
import html
import json
from pathlib import Path
import shutil

PAIR = ('/evidence/office-file-test/', '/en/evidence/office-file-test/')
BUNDLE = '/assets/verification-d23915e/'
DATA = Path(__file__).resolve().parents[1] / 'evidence'
REPORT = json.loads((DATA / 'results.json').read_text())
SHA = REPORT['commit']
DAY = REPORT['date']
TESTS = {t['file']: t['passed'] for t in REPORT['tests']}


def publish_evidence(doc, gh, out):
    dest = out / BUNDLE.strip('/')
    dest.mkdir(parents=True, exist_ok=True)
    for file in ('sample.xlsx', 'check.cjs.txt', 'results.json'):
        if file != 'results.json':
            assert hashlib.sha256((DATA/file).read_bytes()).hexdigest() == REPORT['files'][file]
        shutil.copyfile(DATA/file, dest/file)
    output = html.escape(REPORT['read_document'][0]['content'].strip())
    version = REPORT['packageVersion']
    node = REPORT['node']
    sources = gh + '/blob/' + SHA + '/'
    commands = html.escape(f"""git clone {gh}.git aijentra-check
cd aijentra-check
git checkout --detach {SHA}
npm ci
node test/office-tools.js
node test/mcp-policy.js
node test/deploy.js""")
    for en, path in enumerate(PAIR):
        def t(zh, english):
            return english if en else zh

        rows = ''
        labels = [t('办公工具', 'Office'), t('MCP 策略','MCP'), t('部署','Deploy')]
        for test, explanation in [
            ('test/office-tools.js', t('包括 Office 正文、表格和幻灯片提取，也覆盖工具可用性等行为。', 'Includes Office text, tables, slide extraction and tool availability.')),
            ('test/mcp-policy.js', t('检查逐工具权限和配置导入等行为。没有连接客户的业务系统。','Checks tool permissions and configuration import, not a live business integration.')),
            ('test/deploy.js', t('部署文件与依赖的静态检查。没有构建镜像或启动生产服务。','Static deployment and dependency checks. No image build or production rollout.')),
        ]:
            rows += f'<tr><th scope="row"><a href="{sources}{test}">{labels.pop(0)}</a></th><td>{TESTS[test]}</td><td>{explanation}</td></tr>'
        table = (f'<table><caption>{t("本次单独运行的三个测试脚本", "Three scripts run separately")}</caption>'
                 f'<thead><tr><th>{t("源码", "Source")}</th><th>{t("通过", "Passed")}</th><th>{t("覆盖范围", "Scope")}</th></tr></thead><tbody>{rows}</tbody></table>')
        downloads = (f'<p><a download href="{BUNDLE}sample.xlsx">{t("下载 Excel 样表","Sample workbook")}</a> · '
                     f'<a href="{BUNDLE}results.json">{t("原始返回与校验值（JSON）","Tool output and SHA-256 hashes (JSON)")}</a> · '
                     f'<a download="check.cjs" href="{BUNDLE}check.cjs.txt">{t("复现脚本","Replay script")}</a></p>')
        doc(path, t('AI 读取 Excel 怎么验收？分段读取实测与样表｜Aijentra Work',
                    'Testing Excel row extraction with a sample workbook | Aijentra Work'),
            t('下载两张工作表、120 条明细的 Excel 样本，复查 Aijentra Work 的分段读取、整表合计与错误表名处理。附源码、脚本与原始结果。',
              'Download a two-sheet workbook and replay three Aijentra Work checks for row ranges, a stored total and an invalid sheet name. Includes code and raw output.'),
            t('AI 读 Excel，<br>怎么检查漏行？','Did the tool read every row<br>or just a slice?'),
            t('先看返回的范围，再看金额。Aijentra Work 的 read_document 工具报告明细表共 121 行，但指定第 3 至 6 行时只返回 4 笔，合计 1,400。整张表的 120 笔合计是 726,000。把局部结果当作全表，会得到一个看似合理的错误答案。',
              'Check the returned range before using a total. Aijentra Work’s read_document reported 121 rows including the header, but rows 3–6 contained only four amounts. They sum to 1,400, not the full 726,000.'),
            [
            ('sample', t('用同一份样表核对数字','Check the same workbook'),
             t('<p>这是依据项目测试构造的虚拟账表。第一张表「明细」第 1 行是表头，第 2 至 121 行金额从 100 递增至 12,000。第二张表「汇总」保存的是固定值，并非公式。在空白单元格输入 <code>=SUM(明细!B2:B121)</code> 可独立复算。修改明细后，固定值不会跟着更新。</p>',
               '<p>This synthetic workbook follows the project fixture. The first sheet (明细) has a header and 120 amounts from 100 to 12,000 in steps of 100. The second sheet (汇总) stores a fixed total, not a formula. Enter <code>=SUM(明细!B2:B121)</code> in an empty cell to check it. Editing a row will not update the stored total.</p>') + downloads),
            ('range', t('指定行号后，读到了哪些数据？','What came back for rows 3–6?'),
             t('<p>参数为 <code>sheet: 明细, from: 3, to: 6</code>。表头也占一行，所以第 3 行对应第 2 笔，而非第 3 笔。以下为工具返回的正文：</p>',
               '<p>We requested <code>sheet: 明细, from: 3, to: 6</code>. Row 3 is the second transaction because the header counts. The original tool output in Chinese follows:</p>')
             + f'<pre lang="zh-CN">{output}</pre>' +
             t('<p>核对 <code>200 + 300 + 400 + 500 = 1,400</code>。第 1 笔和第 6 笔均不在结果内。另读「汇总」时返回 726000；故意指定「不存在的表」时返回 <code>isError: true</code>，并列出两个有效表名。应先更正表名，不要把读取失败当成零条记录。</p>',
               '<p>The sum is 200 + 300 + 400 + 500 = 1,400. Transactions 1 and 6 were absent. Reading 汇总 returned 726000. Requesting a non-existent sheet returned <code>isError: true</code> and listed both valid names. Correct the sheet name rather than reporting zero records.</p>')),
            ('checks', t('本次还检查了什么？','What else did we check?'),
             t('<p>数字是脚本中的检查项数，不是任务数、客户数或模型准确率。没有调用大模型，也没有评测生成文件的视觉质量。</p>',
               '<p>Counts are assertions, not tasks, customers or model accuracy. No model was called and no generated document was visually scored.</p>') + table),
            ('replay', t('如何在本地复现？','Reproduce locally'),
             f'<p>{DAY} · macOS arm64 · Node.js {node} · Aijentra Work {version} · <a href="{gh}/commit/{SHA}">{SHA[:12]}</a></p>' +
             t('<p>本次在该提交的独立目录中使用本地已有依赖的副本。下面提供从干净目录安装依赖的命令，安装环境不同可能影响结果。</p>',
               '<p>The run used a copy of existing local dependencies in an isolated checkout. These commands install dependencies from scratch; environments may differ.</p>') +
             f'<pre>{commands}</pre>' +
             t('<p>上面三个脚本使用各自的测试数据。要单独重放本文的三次读取，将样表与复现脚本保存到仓库根目录，分别命名为 <code>sample.xlsx</code> 和 <code>check.cjs</code>。检查脚本后执行 <code>node check.cjs</code>，将输出与 JSON 的 <code>read_document</code> 对照。</p>',
               '<p>The three suites use their own fixtures. To replay just our workbook, save the workbook and script as <code>sample.xlsx</code> and <code>check.cjs</code> in the repository root. Review the script, run <code>node check.cjs</code> and compare the result with <code>read_document</code> in the JSON report.</p>')),
            ('limits', t('怎样用于企业验收？','Use this in a pilot'),
             t('<p>换成脱敏样表，先让业务人员独立算出总计。要求 Agent 报告表名、行区间、漏项及核对差额，再用一个不存在的表名验证错误处理。分段读取时逐段检查行号连续且不重叠。本文只验证指定快照的工具行为，不代表模型会自动做完上述步骤。</p><p><a href="/guides/project-trial/">项目试用与验收</a> · <a href="/developers/">将核对步骤写进 Skill</a> · <a href="/about/#corrections">报告复现差异</a></p>',
               '<p>Use a redacted workbook and an independently computed total. Ask the agent for sheet names, row ranges, omissions and discrepancies. Reject gaps and overlaps. Test an invalid sheet name as a control. The tool behavior shown here does not establish that a model will perform these steps automatically.</p><p><a href="/en/">Product overview</a> · <a href="/en/about/#corrections">Report a discrepancy</a></p>')),
            ], article=True, english=bool(en), published=DAY)
