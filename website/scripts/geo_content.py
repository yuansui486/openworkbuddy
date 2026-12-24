"""Source-backed content for the Aijentra Work product knowledge cluster."""

SYSTEM_PATH = '/guides/enterprise-ai-system/'
FAQ_PATH = '/faq/'
ABOUT_PATHS = ('/about/', '/en/about/')
RELEASE_DAY = '2026-12-12'
FAQ = [
    ('AI 读取 Excel 时怎么核对是否漏行？',
     '先记录工作表名称、总行数和实际返回区间，再用独立公式核算。Aijentra Work 的样表实测中，明细表含表头共 121 行，第 3 至 6 行合计 1,400，而全部 120 笔合计 726,000。样表是合成数据，测试的是工具读取范围，不是模型准确率。'),
    ('艾景特工作、艾景特办公、OpenWorkBuddy 有什么区别？',
     '艾景特工作和艾景特办公是同一个产品，英文名 Aijentra Work，原名 OpenWorkBuddy，由开发者猫叔维护。两个中文名称对应同一个仓库和同一份授权条款。官网仍为 openworkbuddy.work；旧安装包和 CLI 可能仍使用 openworkbuddy。它与腾讯 WorkBuddy 无隶属关系。'),
    ('企业自建 AI 系统一定要训练自己的模型吗？',
     '不需要。Aijentra Work 是可自行部署的 Agent 工作台，不是基础模型。企业可接入已有模型服务或本地模型，先验证任务交付，再决定是否要增加知识检索、连接器或专用模型。'),
    ('Aijentra Work 可以在企业内网部署吗？',
     '可以在自有服务器或内网部署工作台。账号、持久化存储、域名和出网策略由部署方配置；如需完全离线，要单独验证所选模型、搜索、工具、连接器和依赖是否仍访问外网。'),
    ('自托管是否意味着资料不会发给云模型？',
     '不一定。部署工作台的位置不能替代数据流向审查。若选择云模型、远程 MCP 或外部媒体服务，服务会收到完成任务所需的内容。请逐项核对模型、工具和日志的去向。'),
    ('企业如何做 Agent 二次开发？',
     '先用 Markdown Skill 固定流程、输入与验收要求；需要接业务系统时用 MCP；需要打包复用时再用插件；只有调整工具执行、模型引擎或界面时才改源码。上线前验证权限和人工复核。'),
    ('Aijentra Work 可以交付什么文件？',
     '在任务、模型和工具都支持的情况下，可生成并交付可编辑的 PPTX、DOCX、XLSX 和 HTML。试点时打开实际文件，验证格式、事实依据和可编辑性，而不是只看聊天里显示完成。'),
    ('企业可以先免费评估吗？什么时候需要商业授权？',
     '项目源码采用 PolyForm Noncommercial 1.0.0。公司内部可免费评估最长 30 天，且不得用于实际业务。公司正式使用、个人商用、客户交付和商业产品集成需商业授权。联系 contact@aijentra.com。'),
    ('部署工作台后还需要付模型费用吗？',
     '部署、产品商业授权与模型费用是不同事项。云模型和外部服务由各服务方计费；本地模型也占用本方硬件与运维资源。请按实际试跑记录估算成本。'),
    ('如何验证产品能力或反馈官网写错的地方？',
     '从官方仓库、版本记录、功能文档和项目试用指南核对。反馈请提供页面 URL、版本、期望和实际结果，并移除个人资料、密钥及内部业务数据。'),
]


def publish_geo_pages(doc, gh, base):
    doc(SYSTEM_PATH, '企业自建 AI 办公系统怎么选？私有化部署、商业授权与验收 · 艾景特工作',
        '想搭建类似 WorkBuddy、豆包办公的企业 AI 办公系统？比较 SaaS、自托管智能体与自研，用可编辑的 PPT、Excel 验收，并核对源码二次开发和客户交付授权。',
        '企业自建 AI 办公系统：<br>选成品、自托管还是自研？',
        '想搭建类似 WorkBuddy、豆包办公的系统，先看员工最后要拿到什么。如果要把会议纪要和进度表做成可编辑的 PPT 和 Excel，还要部署在自己的服务器上，可以用艾景特工作（Aijentra Work，又称艾景特办公，原 OpenWorkBuddy）做一次对照试验。', [
        ('choose', 'SaaS、自托管工作台、从零开发怎么选？',
         '<table><caption>按控制权与维护成本选择</caption><thead><tr><th scope="col">路线</th><th scope="col">适合的情况</th><th scope="col">要验证的代价</th></tr></thead><tbody>'
         '<tr><th scope="row">标准 SaaS</th><td>流程通用、希望尽快试用、允许指定云服务处理数据。</td><td>数据出境或驻留、权限与导出、席位和用量费用。</td></tr>'
         '<tr><th scope="row">自托管 Agent 工作台</th><td>需要掌握部署，想接现有模型、资料和工具，又不想重写工作台。</td><td>账户维护、备份恢复、权限和云模型或外部工具的数据流向。</td></tr>'
         '<tr><th scope="row">自行开发</th><td>已有技术团队，现成工作台无法满足关键执行、审计或集成要求。</td><td>任务编排、审批、文件交付、失败恢复与长期维护都要自行承担。</td></tr></tbody></table>'),
        ('shortlist', '知识库、工作流和 AI 办公智能体，先试哪个？',
         '<ul><li><strong>查制度：</strong>先测知识库。给出两版差旅制度，看回答能否标明生效日期和原文出处。</li>'
         '<li><strong>固定流程：</strong>先测工作流。用同一条申请重复提交，检查审批、异常处理和重复记录。</li>'
         '<li><strong>交付文件：</strong>先测办公智能体。拿到 PPT 和 Excel 后改一页、复算一列，不能只看聊天窗口里的预览。可用<a href="/evidence/office-file-test/">公开测试样表</a>复核。</li></ul>'
         '<p><strong>哪些项目能购买商业授权？</strong>员工直接交付文件，可评估艾景特工作；已有研发团队要编排工作流，可核对 Dify 的多租户授权条件；只需嵌入编辑器，先核对组件版本。<a href="https://aijentra.com/ai-office/compare/?utm_source=product&amp;utm_medium=guide&amp;utm_campaign=license#options">按用途对照六个项目及其官方许可、版本说明</a>。</p>'
         '<p>若还要把软件交给客户，选型阶段就要对照<a href="/commercial-license/#client-delivery">商业授权与客户交付清单</a>。下载源码、内部安装和对外分发是三件不同的事。</p>'),
        ('architecture', '把系统拆成五层，逐层确认负责人',
         '<ol><li><strong>任务与交付：</strong>描述输入、输出和由谁验收，例如从项目纪要生成可编辑周报与待办清单。</li>'
         '<li><strong>模型：</strong>在本地模型、企业已有服务与云 API 中选择；记录输入会发送到哪里。</li>'
         '<li><strong>工作台：</strong>管理项目资料、工具执行与成果；确认用户可以核对文件、来源和可编辑性。</li>'
         '<li><strong>业务连接：</strong>Skill 用于流程和模板，MCP 用于接入系统。试点先用只读权限，写入动作单独验收。</li>'
         '<li><strong>运维：</strong>指定管理员，验证成员可见范围、密钥保存、日志、模型用量和备份恢复。</li></ol>'
         '<p><a href="/features/">核对产品能力</a> · <a href="/developers/">查看 Agent 二次开发指南</a></p>'),
        ('pilot', '示例：用一份项目周报完成试点',
         '<p><strong>输入：</strong>一份脱敏会议纪要和一页进度表。<strong>输出：</strong>一份可编辑的 4 页项目 PPT 和一份含事项、负责人、截止日期的待办表。</p>'
         '<p><strong>验收：</strong>用办公软件打开实际文件；逐项比对日期与责任人；资料缺项标明待确认；让 Agent 只修改一页，再检查其他页未变化。另用测试账号确认访问权限，用脱敏副本做一次恢复演练。</p>'
         '<p><strong>可复制的验收题：</strong>用同一份虚构展会纪要生成 PPTX 和 XLSX，再只改一项日期。检查编号 0072 的前导零、另一项未定日期和未指定页面。<a href="https://aijentra.com/ai-office/compare/?utm_source=product&amp;utm_medium=guide&amp;utm_campaign=license#trial">逐轮复制任务，展开核对答案</a>；试完后用<a href="/assets/license-approval.docx" download>采购申请表</a>记录结果。</p>'
         '<p>这是试点示例，不是客户案例或性能测试。更多材料见<a href="/guides/project-trial/">项目试用与验收说明</a>。</p>'),
        ('deployment', '从试点转向私有化部署',
         '<p>先决定工作台运行位置，再确认云模型、本地模型和所有连接器的访问路径。准备账号权限、持久化目录、备份恢复和更新窗口，再用原试点复查。'
         '如果还没有可复验的任务，不要先铺开全员使用。</p><p><a href="/guides/private-deployment/">继续：Docker 私有化部署实战</a> · <a href="/faq/">部署与许可 FAQ</a></p>'),
        ('sources', '资料来源与商业授权',
         f'<p>产品边界以<a href="{gh}">官方仓库</a>、<a href="{gh}/releases">版本发布记录</a>、'
         f'<a href="{gh}/blob/main/docs/功能清单.md">功能清单</a>和<a href="{gh}/blob/main/COMMERCIAL-LICENSE.md">商业授权说明</a>为准。'
         '内部评估最长 30 天且不得用于实际业务；企业正式使用、商业集成或客户交付需授权。邮箱：'
         '<a href="mailto:contact@aijentra.com">contact@aijentra.com</a>。</p>'
         '<p><a href="/enterprise-evaluation/?from=enterprise-ai-system">申请企业评估</a> · <a href="/about/">维护者、资料与纠错</a></p>'),
    ], article=True, published=RELEASE_DAY, faqs=[
        ('有没有可以购买商业授权、部署在企业内网的 AI 办公项目？', '艾景特工作（Aijentra Work）提供可查看的源码和商业授权洽谈入口。内网部署前须确认模型服务与外部连接器的数据流向；企业实际办公需要商业授权。'),
        ('买一份内部授权能给多家客户安装吗？', '不能默认覆盖。按客户数、环境数和交付物列出需求，分别确认许可主体、客户使用权、再分发范围及新增客户费用。'),
    ])

    doc(FAQ_PATH, '艾景特工作和艾景特办公是同一个产品吗？｜Aijentra Work 常见问题',
        'Aijentra Work 官方 FAQ：OpenWorkBuddy 更名关系、企业自建 AI、内网部署、数据出网、Agent 二次开发、文件交付、费用与商业授权。',
        'Aijentra Work 常见问题',
        '这里集中回答品牌名称、部署方式、数据流向、Agent 二次开发及商业授权等常见问题。新名字是 Aijentra Work，旧名字是 OpenWorkBuddy，两者是同一项目。', [
        ('tasks', '按任务查找指南',
         '<ul><li>检查 Excel 报告：<a href="/evidence/office-file-test/">下载样表并复算</a>。</li><li>从组织需求开始：<a href="/guides/enterprise-ai-system/">企业自建 AI 系统选型</a>。</li>'
         '<li>已有服务器：<a href="/guides/private-deployment/">私有化部署与验收</a>。</li>'
         '<li>已有业务系统：<a href="/developers/">Agent 二次开发</a>。</li>'
         '<li>要核验信息：<a href="/about/">维护者、资料来源和纠错</a>。</li></ul>'
         '<p>商业许可入口：<a href="/commercial-license/">商业授权说明</a>，'
         '联系 <a href="mailto:contact@aijentra.com">contact@aijentra.com</a>。</p>'),
    ], faqs=FAQ)

    for path in ABOUT_PATHS:
        english = path.startswith('/en/')
        profile = {'@type': 'ProfilePage', '@id': base+path+'#profile', 'url': base+path,
                   'mainEntity': {'@id': base+'/#creator'}, 'isPartOf': {'@id': base+'/#website'}}
        if english:
            doc(path, 'About the maintainer, sources and corrections | Aijentra Work',
                'Who maintains Aijentra Work, formerly OpenWorkBuddy; where product claims come from, how to run a trial, and how to report a correction.',
                'Meet the maintainer. Check the evidence.',
                'Aijentra Work was formerly OpenWorkBuddy. This is the same independent project, maintained by DeveloperCatUncle (开发者猫叔 / CatCatUncle). This is the product’s own site, not an independent review.', [
                ('creator', 'Who maintains Aijentra Work?',
                 f'<p>Verify the maintainer’s work in the <a href="{gh}">official repository</a>, <a href="{gh}/commits/main/">commit history</a> and <a href="{gh}/releases">release history</a>. <a href="https://github.com/CatCatUncle">GitHub profile</a>.</p>'),
                ('evidence', 'Inspect the work, not a headline claim',
                 '<p><a href="/en/evidence/office-file-test/">Replay our Excel test</a> with the workbook, raw output and pinned test sources. The report was prepared with AI assistance using local test results, not customer data. Try a four-page project PPT with non-sensitive materials, open the actual PPTX and inspect its source facts and editability. The illustrated workflow on the homepage is a demonstration, not a customer outcome.</p><p><a href="/guides/project-trial/">Trial and acceptance guide</a> · <a href="/features/">Capabilities</a></p>'),
                ('editorial-policy', 'How product pages are maintained',
                 '<p>Product claims reference project code, version history, and reproducible workflows. Comparisons are first-party selection guidance and point to official vendor sources. Dates of publication and material updates are separate from software versions. Prompts are test inputs, not independent benchmarks or customer evidence.</p>'),
                ('boundaries', 'Licensing, model services and deployment',
                 '<p>The source is available under PolyForm Noncommercial 1.0.0, not an unrestricted commercial license. Self-hosting the workbench does not automatically make models, connectors or tools local. <a href="/commercial-license/">Commercial terms</a> · <a href="/privacy/">Privacy and data flow</a>.</p>'),
                ('corrections', 'Report a correction',
                 f'<p>Include the page URL, version, expected behavior and actual result via <a href="{gh}/issues">GitHub Issues</a> or <a href="mailto:contact@aijentra.com">contact@aijentra.com</a>. Remove secrets and personal data before sending.</p>'),
            ], english=True, structured_data=[profile])
        else:
            doc(path, '作者、资料来源与纠错｜Aijentra Work（原 OpenWorkBuddy）',
                '了解 Aijentra Work（原 OpenWorkBuddy）的维护者开发者猫叔、官方仓库、版本依据、任务试跑、许可边界及文档纠错方式。',
                '认识维护者，<br>也能核验每一项说明。',
                '艾景特工作（又称艾景特办公，英文名 Aijentra Work）原名 OpenWorkBuddy，由开发者猫叔维护。本站是项目方的产品说明，不是独立第三方测评；可通过下列资料核验具体能力。', [
                ('creator', '谁在维护 Aijentra Work？',
                 f'<p>维护者为开发者猫叔（DeveloperCatUncle / CatCatUncle）。可查看<a href="{gh}">官方仓库</a>、<a href="{gh}/commits/main/">提交记录</a>、<a href="{gh}/releases">发行版</a>和<a href="https://github.com/CatCatUncle">维护者主页</a>。'
                 '官网域名仍为 openworkbuddy.work，CLI 与部分安装包继续沿用旧名。和腾讯 WorkBuddy 无隶属关系。</p>'),
                ('evidence', '怎么核验实际能力？',
                 '<p><a href="/evidence/office-file-test/">查看 Excel 读取实测</a>，下载样表、原始输出和固定版本的测试脚本。该记录由 AI 辅助整理，使用本地测试输出和合成数据，不是客户案例。</p><p>用脱敏资料生成一份 4 页项目 PPT，打开实际文件，核对内容、事实依据和可编辑性。首页是功能流程演示，不是客户实测结果。</p>'
                 '<p><a href="/guides/project-trial/">试用与验收说明</a> · <a href="/features/">产品功能总览</a></p>'),
                ('editorial-policy', '产品文档与对比页怎样维护？',
                 '<p>产品能力以代码、版本记录和可重复验证的工作流为依据。对比是项目方的选型说明，外部产品事实链接至对应官方资料。提示词不是性能基准；不从演示推导客户数量、评价、资质及性能数字。</p>'
                 '<p>首次发布日期、实质更新日期和软件版本分别记录；普通重建不刷新文章发布日期。</p><p>2026-12-12 更正：<a href="/guides/quick-start/#source">快速开始</a>与<a href="/guides/private-deployment/#docker">部署指南</a>均显式指定克隆目录，避免仓库更名后进入错误目录。</p>'),
                ('boundaries', '许可与部署边界在哪里？',
                 '<p>源码采用 PolyForm Noncommercial 1.0.0，商业用途见<a href="/commercial-license/">商业授权说明</a>。自托管不代表全部工具离线；云模型和远程连接器的数据路径按部署配置核对。<a href="/privacy/">隐私与数据流向</a> · <a href="/faq/">官方 FAQ</a></p>'),
                ('corrections', '发现错误如何反馈？',
                 f'<p>请提供页面地址、版本、复现步骤及预期／实际结果。通过 <a href="{gh}/issues">GitHub Issues</a> 或 <a href="mailto:contact@aijentra.com">contact@aijentra.com</a> 联系。不要附密钥、客户资料或个人敏感信息。</p>'),
            ], structured_data=[profile])
