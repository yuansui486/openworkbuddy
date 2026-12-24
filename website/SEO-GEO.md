> 2026-11-15 Google 最新状态：正式域名 HTML 文件所有权验证已完成；sitemap 实际提交成功、发现 19 页；首页显示已收录，更新请求已进入优先抓取队列。此前“未访问控制台 / 浏览器不可用”的条目为历史记录。完整回执见工作区 `05_营销获客/Google索引提交回执-20261115.json`。

# OpenWorkBuddy SEO / GEO 实施记录

**最新更新（2026-11-15）：** 已上线 19 页，增加深圳、广东企业智能体与私有化方案。备案已按用户确认展示；Bing 全站 HTTP 200，百度已成功推送 10 页，9 页按配额每日自动续提。下文早期 16 页内容作为历史记录保留。

部署日期：2026-11-15（Asia/Shanghai）。当前产品入口：https://aijentra.com/ai-office/

## 已上线

原有 8 个可索引页面扩展至 16 个。首页明确可编辑办公成果、企业私有化部署、自选模型和智能体二次开发四个重点。

| 搜索需求 | 旧版独立站路径（历史记录） |
| --- | --- |
| WorkBuddy 源码可查看替代方案 | `/alternatives/workbuddy/` |
| 豆包工作源码可查看替代方案 | `/alternatives/doubao/` |
| 千问办公源码可查看替代方案 | `/alternatives/qwen/` |
| Claude Cowork 源码可查看替代方案 / 自托管替代方案 | `/alternatives/claude-cowork/` |
| Codex 源码可查看替代方案 / 办公工作台 | `/alternatives/codex/` |
| AI 办公 Agent 功能 | `/features/` |
| 智能体二次开发 / Skills / MCP | `/developers/` |
| 企业 AI 私有化部署 / Docker / 内网 | `/guides/private-deployment/` |

五个平替专题分别说明相关任务、选择标准、评估提示词、验收方法、产品边界和资料来源。首页、导航、平替索引、企业页、英文页和页脚互相链接。

“源码可查看替代方案”作为选型用语，许可准确标为 PolyForm Noncommercial。个人非商用等许可用途免费，企业实际业务、客户交付和商业集成需商业授权。Codex CLI 本身开放源码，页面明确区分它与办公工作台。私有化工作台和离线模型分别说明，避免把云模型调用描述成完全离线。

## 抓取与内容理解

- 主要内容直接写入静态 HTML，不依赖 JavaScript 渲染。
- 每页独立 title、description、canonical、H1、社交分享元数据。
- WebSite、WebPage、SoftwareApplication、SoftwareSourceCode 统一产品身份；文章和面包屑对应具体页面。
- FAQPage 与页面实际可见的问答一致；不把 FAQ 标记解释为必然展示富结果。
- 中英文主页保留互相对应的 hreflang。
- sitemap.xml 收录 16 个正式域名页面，404 设为 noindex。
- robots.txt 允许公开内容抓取，显式允许 OAI-SearchBot；原有通用抓取策略保留。
- llms.txt 汇总身份、产品事实、全部入口、许可和边界；llms-full.txt 提供完整正文及来源地址。这些文件便于读取，不代表排名或 AI 引用保证。
- HTTP、www 入口跳转到 HTTPS 正式域名；直接 index.html 地址跳转到目录地址并保留查询参数。
- 保留原有 Google/Bing 验证文件，正式站不添加尚未获用户确认的备案号。

## 验证与提交

`python3 scripts/verify.py` 校验 16 个页面、694 处内部链接及资源引用、JSON-LD、可见 FAQ、canonical、robots、sitemap、AI 文本与 IndexNow Key。

`python3 scripts/verify.py --live "$OWB_SITE_URL"` 确认全部线上 HTML 与本地构建逐字节一致。额外验证 HTTP / www / index.html 跳转、查询参数、真正 404、公开抓取文件及六种爬虫 User-Agent 的 HTTP 200 响应。模拟 User-Agent 成功不等于真实搜索引擎已经访问。

IndexNow 已提交 16 个 URL，响应 **HTTP 202**，即 URL 已收到、Key 验证待完成；实际收录尚未确认。公开 Key 文件内容与构建一致。详细响应保存在被 Git 忽略的 `deployment-results.json`。

Google 和 Bing 验证文件返回 200，但文件可访问不等于已经确认搜索控制台里的账户验证状态。本次没有访问 Google Search Console 或百度搜索资源平台，没有声称在这些账户中提交 sitemap。

浏览器预览工具报告 `The browser access host is unavailable`，因此没有完成本轮桌面/移动端截图验收。沿用原站样式并增加响应式链接与正文样式，已完成源码及 HTTP 验证。

仓库全量 `npm test` 的执行结果另记于 DEPLOYMENT.md；官网构建与验证独立于应用测试。

## 后续发布

在 `website/` 目录运行：

```sh
python3 scripts/build.py
python3 scripts/verify.py
# 发布到原部署环境后：
python3 scripts/verify.py --live "$OWB_SITE_URL"
python3 scripts/submit-indexnow.py
```

提交脚本先校验线上 sitemap 和公开 Key，再通知 IndexNow。更新正文时同步更新页面修改日期；已有文章保留首次发布日期。

Google Search Console 与百度搜索资源平台若已具备管理员账户，可在那里提交独立站根目录的 `/sitemap.xml`，并检查抓取、规范网址和收录报告。不要使用已废弃的 Google sitemap ping，也不要把普通办公产品页面提交给限定内容类型的 Google Indexing API。

建议随后用脱敏的真实成果替换部分评估示例，公开源资料范围、使用版本、模型配置与验收结果；只有实际测量后才发布成功率、耗时与竞品对比数字。通过搜索控制台记录品牌词、五个平替词、私有化与二次开发词的展示/点击，再定期抽样记录 AI 回答是否提及项目及引用了哪个 URL。不同日期、地区和模型的结果需分开记录。

参考：[Google AI features and your website](https://developers.google.com/search/docs/appearance/ai-features)、[OpenAI 爬虫说明](https://developers.openai.com/api/docs/bots)、[IndexNow 协议](https://www.indexnow.org/documentation)。

全量应用测试已完成：`npm test` 共 184 个套件，182 个通过，2 个失败；端到端套件（含前端与管理后台）通过。失败项：

- `layers`：已有的 `website/assets/site.js` 被应用七层源码检查识别为未分层文件；本次未修改该 JavaScript 文件，也未改变应用分层规则。
- `conn-pool`：8 个并发任务挂载断言失败，记录为 `got6=6, up=false, held=1`；本次未修改连接池或应用运行时源码。

官网独立构建、16 页验证与线上一致性验证全部通过。全量日志保存在本机 `/tmp/owb-npm-test.log`；未把测试日志或临时数据上传到官网。


## SEO / GEO 更新（2026-11-23）

已围绕通用 SEO 基础完善 21 个可索引页面：静态 HTML 正文、独立 title / description / canonical、准确的 JSON-LD、可见 FAQ、内部链接、sitemap、robots 与可选的 llms.txt。新增内容明确 PolyForm Noncommercial 1.0.0 授权边界，避免把源码可查看描述为可无条件商用。

GEO 文案改为可验证的内容与抓取说明，不承诺固定排名或 AI 引用。Google 的 AI 搜索功能沿用常规搜索可访问性和内容政策，不要求专用 GEO 标记或 llms.txt；llms.txt 作为可选阅读索引保留。OAI-SearchBot 与 GPTBot 在 robots 策略中区分。

按最新要求，企业案例只发布在艾景特官网，不放在本产品官网或仓库 README。项目站链接至艾景特科技企业服务页，不复制客户案例。

本地构建验证：21 页、1043 处内部链接和资源引用通过 `python3 scripts/verify.py`。本轮线上发布后将补充线上一致性结果。

参考：[Google AI features and your website](https://developers.google.com/search/docs/appearance/ai-features)、[Google AI search optimization guide](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide)、[OpenAI crawler documentation](https://developers.openai.com/api/docs/bots)。

## 企业自建 AI 内容簇（2026-12-12）

正式网站继续使用 `https://openworkbuddy.work/`，项目名称统一为 Aijentra Work（艾景特工作），OpenWorkBuddy 保留为历史别名，不改域名、下载地址或 CLI。保留线上原有 23 个可索引 URL（含中英文 About），新增 2 个：

- `/guides/enterprise-ai-system/`：SaaS、自托管和自行开发的选型、五层架构、脱敏试点和验收。
- `/faq/`：品牌归属、部署与出网、二次开发、文件交付、试用及经常混淆的商业条件。

原路径 `/guides/private-deployment/` 增加部署后试点并修正克隆目录；`/developers/` 增加从企业目标选择 Skill、MCP、插件或源码扩展的入口。首页和页脚链接这些入口，About 文案保留来源与纠错办法。HTML、JSON-LD、sitemap、hreflang 与 AI 阅读索引使用同一实体和正式域名。本轮不发布客户案例，不承诺搜索排名或 AI 引用。

正式站走原 Nginx 静态站发布流程。发布目录：`/var/www/openworkbuddy/releases/20261212-aijentra-geo`；上一版 `20261209-aijentra-repo` 保留。官网独立构建及实网逐页内容比对验证通过：25 页、1340 处内部链接与资源引用。

## 2026-12-12 第二次更新：实测、引用与搜索验证

- 文章引用从可见正文中的项目文件、指定版本的实测源码、竞品官方页和实测报告提取。不要把一份 README 当作所有文章的证据。五个选型页各有独立任务与反例，未声称已运行竞品。
- 中英文记录：/evidence/office-file-test/ 与 /en/evidence/office-file-test/。website/evidence 中保存样表、脚本和固定快照结果。测试时使用隔离工作目录内的已有依赖副本；脚本只检查工具读取，不代表模型准确率、客户案例或部署验收。更新时建立新版本的证据目录，核对输入和原始输出，不要仅替换日期或版本。
- 本地重新构建：在仓库根目录执行 python3 website/scripts/build.py 和 python3 website/scripts/verify.py。构建需要 Pillow、原机字体和原有 docs/images/demo.mp4；独立工作树须另行复制未跟踪的演示文件。
- 验收：27 页、18 篇技术文章。中英文互链和日期与 sitemap 对齐；核对正文可见引用、JSON、XLSX 和复现脚本哈希。线上检查增加 --live https://openworkbuddy.work，验证页面、抓取文件、证据和站长验证文件。工具输出中的状态码不等同于搜索展示、点击或 AI 引用。
- 参考：https://developers.google.com/search/docs/fundamentals/creating-helpful-content 和 https://developers.google.com/search/docs/fundamentals/ai-optimization-guide 。

## 本地桌面 Agent（本地构建，未发布）

首页和中英文 README 先解释桌面工作流。企业自托管、授权与开发资料保留独立入口。桌面版下载指向项目 Releases，无弹窗推广、自动分享、用户追踪或会话导出。

| 用户的问题 | 入口 | 可核对依据 |
| --- | --- | --- |
| Mac 或 Windows 选哪个包？ | /guides/local-desktop-agent/#install | Releases 与 docs/安装与启动.md，Linux 区分源码和 Docker |
| 接本机 CLI 是否离线？ | /guides/local-desktop-agent/#models | 区分模型推理、工具调用和本地工作区 |
| 历史找不到，文件在哪？ | /guides/local-desktop-agent/#data | src/platform/paths.js 和 openworkbuddy paths |
| How do I find past work without a model? | /en/guides/local-desktop-agent/#history | src/cli/cli-sessions.js 和 docs/命令行用法.md |

复核：在 website 目录运行 python3 scripts/build.py 和 python3 scripts/verify.py。验证 29 个页面的正式 URL、界面可见 FAQ、社交预览字段、双向语言映射、站点地图日期和正文文本；安装说明禁止再出现默认克隆后进入旧目录。无本地 demo.mp4 时使用仓库内已有的 GIF。不要把本地构建结果或允许抓取当作已上线、已收录或被引用。

发布后再检查：
1. 实网逐页比对，抽查两个新增地址的状态码、canonical、语言切换和下载跳转。确认正常后再提交更新后的 sitemap。
2. 分开记录品牌词（含旧名）和非品牌词（本地桌面 Agent、Mac 办公 Agent、CLI 会话路径）的展示、点击、落地页与下载跳转。无下载事件数据时记为缺失，不拿 GitHub 总下载量代替来源归因。
3. 每周用表中的原问题做一次中英文抽查，记录日期、平台、是否引用项目页、回答是否混淆本机与离线、来源地址。按 28 天窗口比较；没有命中时先改善答案和原始依据，不批量生成近义页面。


## 2026-12-16 企业授权入口

- 中文主名为艾景特工作，兼容别名艾景特办公，英文为 Aijentra Work。两个中文名称指向同一产品、授权条款和代码仓库。OpenWorkBuddy 只标记项目沿革和兼容命令。与腾讯 WorkBuddy 无隶属关系。
- 公司站 /ai-office/#licensing 解释企业内用、客户交付和 SaaS。项目站 /commercial-license/ 说明试用、授权与报价准备；GitHub 保留许可原文。
- /enterprise-evaluation/ 根据 purpose=internal、delivery、saas 预选场景，来源标记 from=company、github、license。需求在浏览器生成，用户自行选择是否发送。来源记录只适用于实际收到的需求，不能将页面访问当作成交。
