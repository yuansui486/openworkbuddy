"""Desktop-specific, source-backed answers; no dependency on an installed app or user data."""

DESKTOP_PATHS = ('/guides/local-desktop-agent/', '/en/guides/local-desktop-agent/')


def publish_desktop_pages(doc, gh, day):
    zh, en = DESKTOP_PATHS
    docs = gh + '/blob/main/docs/'
    paths = '<pre>openworkbuddy paths home\nopenworkbuddy paths sessions\nopenworkbuddy paths config</pre>'
    history = '<pre>openworkbuddy sessions 5\nopenworkbuddy sessions 5 --search "xlsx"</pre>'
    doc(zh, '本地桌面 Agent 怎么用？Mac、Windows 安装与数据位置｜Aijentra Work',
        'Aijentra Work 桌面版选包指南：区分 Mac 芯片和 Windows 安装版，连接本机 CLI 或模型，查找会话与配置，判断哪些步骤会联网。',
        '本地桌面 Agent：文件存在哪，什么时候联网？',
        'Aijentra Work（原 OpenWorkBuddy）在你的电脑上运行工作台。安装版默认把数据放在用户主目录的 OpenWorkBuddy 文件夹。模型在哪里运行、工具会访问哪些服务，取决于你的配置。',
        [
            ('install', '我的电脑该下载哪个文件？',
             f'<p>从<a href="{gh}/releases/latest">官方发布页</a>按文件名末尾选择。包名可能仍显示 OpenWorkBuddy。以该版本实际提供的文件为准。</p>'
             '<ul><li>Mac：从“关于本机”看芯片。Apple 芯片选 <code>mac-arm64.dmg</code>，Intel 选 <code>mac-x64.dmg</code>。</li>'
             '<li>Windows：优先选 <code>win-setup.exe</code>。不能安装时才按架构选 x64 或 ARM64 免安装版；它每次打开都要解压。</li>'
             '<li>Linux：使用源码或 <a href="/guides/private-deployment/">Docker 部署</a>，不是上述桌面安装包。</li></ul>'
             '<p>已有安装？在「设置 → 关于」检查更新。源码运行和安装版可能使用不同的数据目录，切换前先核对下方路径。</p>'),
            ('models', '接本机模型、云 API 还是已有的 CLI？',
             '<dl><dt><strong>本机模型</strong></dt><dd>在「设置 → 模型」接入已启动的本机服务，例如 Ollama，核对服务地址和型号后测试连接。</dd>'
             '<dt><strong>云 API</strong></dt><dd>填写服务商的 API 地址、型号与自己的 Key。任务所需内容会发送给该服务商，费用由服务商决定。</dd>'
             '<dt><strong>已有 Codex 或 Claude Code</strong></dt><dd>先在终端确认可用，再到「设置 → 智能体」选择引擎。CLI 装在本机不代表模型也在本机。</dd></dl>'),
            ('data', '怎么找到会话和配置？',
             '<p>安装版第一次打开后重新打开终端。以下命令只显示当前 CLI 使用的路径，不会打印配置内容。若设置了 <code>OPENWORKBUDDY_HOME</code>，先确认桌面版与终端使用的是同一目录。</p>'
             + paths + '<p>第一行查看数据根目录，第二行定位会话，第三行定位配置文件。成果文件请从桌面工作区查看；CLI 默认在运行命令时所在目录工作。</p>'),
            ('history', '模型暂时不可用，如何找上次的工作？',
             '<p>第一条列最近五个会话。第二条查找 ID、标题或摘要中含 xlsx 的记录，包括摘要里的产出文件名。搜索到记录不意味着文件仍在磁盘上。</p>'
             + history + '<p>如果没有看到预期的记录，先核对数据根目录，不要直接覆盖原目录。<a href="/guides/quick-start/">继续完成首次配置</a>。</p>'),
            ('sources', '依据与适用范围',
             f'<p><a href="{docs}安装与启动.md">安装与启动</a> · <a href="{docs}数据同步与搬家.md">数据同步与搬家</a> · '
             f'<a href="{docs}命令行用法.md">CLI 参数</a> · <a href="{gh}/blob/main/src/platform/paths.js">路径解析源码</a>。</p>'
             '<p>个人非商用、学校和公益机构按许可免费；公司业务和个人商用需<a href="/commercial-license/">商业授权</a>。</p>'),
        ], article=True, published=day, faqs=[
            ('本地桌面 Agent 能完全离线吗？', '不能只看安装位置。查询本机会话不用调用模型；执行任务还要看模型、联网搜索、远程 MCP 和其他工具是否依赖外部服务。'),
            ('换一台电脑登录会自动搬走文件吗？', '两份独立安装不会仅凭相同的登录名同步数据。将设备连接到同一工作台与迁移本机数据是两种不同操作。'),
        ])
    doc(en, 'Local desktop AI agent for Mac and Windows | Aijentra Work',
        'Choose a desktop installer, connect a model or CLI, find local data and search past work without running a model. Understand which tasks use remote services.',
        'Where does a desktop agent store your work?',
        'Aijentra Work (formerly OpenWorkBuddy) runs the workspace on your computer. The installed app defaults to an OpenWorkBuddy folder in your home directory. Your choice of model and tools determines what leaves the machine.',
        [
            ('install', 'Choose your installer',
             f'<p>Check the file suffixes on the <a href="{gh}/releases/latest">official release page</a>. The package name may still say OpenWorkBuddy. Availability varies by release.</p>'
             '<ul><li>Mac: check About This Mac. Use <code>mac-arm64.dmg</code> for Apple silicon or <code>mac-x64.dmg</code> for Intel.</li>'
             '<li>Windows: prefer <code>win-setup.exe</code>. The x64 and ARM64 portable builds unpack at every launch.</li>'
             f'<li>Linux: use <a href="{gh}/blob/main/README.en.md#quick-start">source or Docker</a> instead of these desktop installers.</li></ul>'
             '<p>Already installed? Check for updates in Settings → About. Check the data folder before switching between a source checkout and a packaged app.</p>'),
            ('models', 'Choose where inference happens',
             '<ul><li>Local model: start your model server, such as Ollama. Enter its address and model ID in Settings → Models and test the connection.</li>'
             '<li>Cloud API: supply the endpoint, model ID and key. The provider receives the required task content and sets usage fees.</li>'
             '<li>Codex or Claude Code: confirm it works in your terminal, then select it under Settings → Agent. A local CLI can still call a remote model.</li></ul>'),
            ('data', 'Locate sessions and configuration',
             '<p>Reopen your terminal after first launching the installed app. These commands show paths, not configuration contents. If you set <code>OPENWORKBUDDY_HOME</code>, check that both the app and CLI use the same location.</p>'
             + paths + '<p>These show the data root, session directory and configuration file, respectively. For desktop results check the workspace. The CLI works in the current directory by default.</p>'),
            ('history', 'Find past work when the model is unavailable',
             '<p>List the five most recent sessions or search IDs, titles and summaries for xlsx, including output names. A match does not guarantee that the file still exists.</p>'
             + history + '<p>If the list looks wrong, check the data root before overwriting anything.</p>'),
            ('sources', 'Sources and licensing',
             f'<p><a href="{gh}/blob/main/README.en.md">Setup guide</a> · <a href="{gh}/blob/main/src/platform/paths.js">Path resolution</a> · '
             f'<a href="{gh}/blob/main/src/cli/cli-sessions.js">Session listing</a>. Personal noncommercial and eligible educational or nonprofit uses are free. '
             f'Commercial use requires a <a href="{gh}/blob/main/COMMERCIAL-LICENSE.md">commercial license</a>.</p>'),
        ], article=True, english=True, published=day, faqs=[
            ('Does local-first mean fully offline?', 'No. Listing local sessions does not call a model. Executing a task may use a remote model, web search, MCP server or other network tool.'),
            ('Does signing in on a second computer copy my files?', 'Independent installations do not sync just because they use the same login name. Connecting devices to one workspace is different from migrating local data.'),
        ])
