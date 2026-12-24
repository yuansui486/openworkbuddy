#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Build the standalone public marketing site. No application data is copied."""
from pathlib import Path
import html
import json
import os
import re
import shutil
from urllib.parse import urlsplit
import xml.etree.ElementTree as ET
from evidence import PAIR, BUNDLE, SHA, DAY, publish_evidence
from site_content import ALTERNATIVES, alternative_links, publish_search_pages
from regional_content import REGIONAL_LINKS, publish_regional_pages
from evaluation_content import publish_evaluation_pages
from desktop_content import DESKTOP_PATHS, publish_desktop_pages
from geo_content import ABOUT_PATHS, FAQ_PATH, RELEASE_DAY, SYSTEM_PATH, publish_geo_pages

ROOT = Path(__file__).resolve().parents[1]
REPO = ROOT.parent
OUT = Path(os.environ.get('OWB_BUILD_DIR', str(ROOT / 'dist'))).resolve()
BASE = os.environ.get('OWB_SITE_URL', 'https://openworkbuddy.work').rstrip('/')
SITE = urlsplit(BASE)
if SITE.scheme != 'https' or not SITE.hostname or SITE.path or SITE.query or SITE.fragment or SITE.username:
    raise ValueError('OWB_SITE_URL must be an HTTPS origin without a path or credentials')
GH = 'https://github.com/CatCatUncle/AijentraWork'
MAIL = 'mailto:contact@aijentra.com?subject=Aijentra%20Work%20%E5%95%86%E4%B8%9A%E6%8E%88%E6%9D%83%E4%B8%8E%E7%A7%81%E6%9C%89%E5%8C%96%E9%83%A8%E7%BD%B2'
EN_QUOTE = 'https://aijentra.com/en/ai-office/#licensing'
EN_MAIL = 'mailto:contact@aijentra.com?subject=Aijentra%20Work%20commercial%20license%20quote'
DATE = '2026-12-09'  # Last site-wide product rename; do not refresh this on rebuilds.
PUBLISHED = '2026-11-05'
VERSION = json.loads((REPO / 'package.json').read_text())['version']
pages = []
MODIFIED = {'/', '/en/', '/developers/', '/enterprise/', '/guides/private-deployment/',
            FAQ_PATH, SYSTEM_PATH, *ABOUT_PATHS, *DESKTOP_PATHS, '/features/', '/guides/project-trial/',
            '/guides/quick-start/', '/use-cases/ai-office/', '/alternatives/',
            '/commercial-license/', '/privacy/', '/enterprise-evaluation/',
            '/solutions/shenzhen-ai-agents/', '/solutions/enterprise-agents/', '/solutions/guangdong-private-ai/',
            *('/alternatives/' + p['slug'] + '/' for p in ALTERNATIVES)}
LANGUAGE_PAIRS = (('/', '/en/'), ABOUT_PATHS, PAIR, DESKTOP_PATHS)

def modified_date(path):
    if path == '/en/': return '2026-12-19'
    if path == '/commercial-license/': return '2026-12-20'
    if path in ABOUT_PATHS: return '2026-12-18'
    if path in ('/', SYSTEM_PATH, '/enterprise-evaluation/'): return '2026-12-17'
    if path == '/faq/': return '2026-12-16'
    if path in PAIR: return DAY
    return RELEASE_DAY if path in MODIFIED else DATE

def language_links(path):
    for zh, en in LANGUAGE_PAIRS:
        if path in (zh, en):
            return [('zh-CN', BASE+zh), ('en', BASE+en), ('x-default', BASE+zh)]
    return []

def nav(en=False, path='/'):
    counterpart = next((zh if en else eng for zh,eng in LANGUAGE_PAIRS if path in (zh,eng)), '/en/')
    if en:
        return f'''<a class="skip" href="#main">Skip to content</a><header class="topbar wrap"><a class="brand" href="/en/"><img src="/assets/icon.webp" width="35" height="35" alt=""><span>Aijentra <em>Work</em></span></a><button class="mobile-menu" aria-label="Open menu" aria-expanded="false" aria-controls="navigation">☰</button><nav class="nav" id="navigation" aria-label="Primary"><a href="/en/">Overview</a><a href="{PAIR[1]}">Test results</a><a href="/en/about/">About</a><a href="/en/#business">Licensing</a><a href="{counterpart}" lang="zh-CN">中文</a><a class="nav-star" href="{GH}">GitHub ↗</a></nav></header>'''
    return f'''<a class="skip" href="#main">{'Skip to content' if en else '跳至正文'}</a><header class="topbar wrap"><a class="brand" href="/"><img src="/assets/icon.webp" width="35" height="35" alt=""><span>Aijentra <em>Work</em></span></a><button class="mobile-menu" aria-label="打开导航" aria-expanded="false" aria-controls="navigation">☰</button><nav class="nav" id="navigation" aria-label="主导航"><a href="/features/">产品能力</a><a href="/alternatives/">平替选型</a><a href="/developers/">二次开发</a><a href="/enterprise/">企业私有化</a><a href="/commercial-license/">商业授权</a><a href="{counterpart}" lang="{'zh-CN' if en else 'en'}">{'中文' if en else 'EN'}</a><a class="nav-star" href="{GH}" target="_blank" rel="noopener"><span aria-hidden="true">☆</span> GitHub Star ↗</a></nav></header>'''

def footer(en=False):
    # User confirmed both website filings on 2026-11-15. Guangdong displays the entity number.
    zhantai_host = SITE.hostname.endswith('.zhantaiyingxiao.cn')
    copyright_line = '© 2026 艾景特科技（深圳）有限公司 版权所有' if zhantai_host else '© 2026 开发者猫叔 · Aijentra Work 独立项目'
    filing = '<div class="footer-legal"><a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer">粤ICP备2026086918号</a></div>' if zhantai_host or SITE.hostname == 'openworkbuddy.work' else ''
    if en:
        return f'''<footer class="footer"><div class="wrap"><div class="footer-bottom"><span>{copyright_line}</span><span><a href="/en/about/">Sources & corrections</a><a href="{PAIR[1]}">Workbook test</a><a href="{GH}/blob/main/LICENSE">License</a><a href="/privacy/" lang="zh-CN">隐私说明</a><a href="mailto:contact@aijentra.com">Contact</a></span></div>{filing}</div></footer><div class="toast" role="status" aria-live="polite"></div>'''
    return f'''<footer class="footer"><div class="wrap"><div class="footer-main"><div><a class="brand" href="/"><img src="/assets/icon.webp" width="35" height="35" alt=""><span>Aijentra <em>Work</em></span></a><p>本机优先的 AI 办公 Agent。<br>让每一个想法，都有一份看得见的成果。</p><a class="text-link" href="{GH}" target="_blank" rel="noopener">在 GitHub 关注项目，点一颗 Star ↗</a></div><div class="footer-links"><div><strong>探索产品</strong><a href="/features/">功能总览</a><a href="/use-cases/ai-office/">AI 办公场景</a><a href="/alternatives/">源码可查看替代方案专题</a><a href="/guides/quick-start/">安装与开始使用</a><a href="{GH}/releases/latest">下载最新版本</a></div><div><strong>企业与授权</strong><a href="/guides/enterprise-ai-system/">企业自建 AI 系统</a><a href="/enterprise-evaluation/">申请企业评估</a><a href="/guides/project-trial/">项目试用与验收</a><a href="/enterprise/">企业私有化部署</a><a href="/solutions/enterprise-agents/">深圳广东智能体业务</a><a href="/guides/private-deployment/">私有化部署指南</a><a href="/commercial-license/">购买商业授权</a><a href="mailto:contact@aijentra.com">contact@aijentra.com</a><a href="/solutions/shenzhen-ai-agents/">深圳智能体开发</a><a href="/solutions/guangdong-private-ai/">广东 AI 私有化</a><a href="/commercial-license/#contact">微信：agi_smith</a></div><div><strong>项目资源</strong><a href="{GH}">GitHub 仓库</a><a href="/about/">作者、资料来源与纠错</a><a href="{PAIR[0]}">Excel 读取实测与样表</a><a href="/faq/">常见问题</a><a href="{GH}/issues">反馈与建议</a><a href="/developers/">智能体二次开发</a><a href="{GH}/blob/main/CONTRIBUTING.md">参与贡献</a><a href="/llms.txt">AI 阅读指南</a><a href="https://aijentra.com/">艾景特企业 AI 服务</a><a href="https://zhantaiyingxiao.cn/">站台营销产品</a><a href="https://agent.zhantaiyingxiao.cn/">商家 MCP / CLI</a></div></div></div><div class="footer-badges" style="margin-bottom:24px"><a href="https://www.opensourcealternatives.to"><img src="https://www.opensourcealternatives.to/badge-osa.svg" alt="As seen on Open Source Alternatives" width="378" height="28" loading="lazy" style="display:block;max-width:100%;height:auto"></a></div><div class="footer-bottom"><span>{copyright_line}</span><span><a href="{GH}/blob/main/LICENSE">PolyForm Noncommercial</a><a href="/commercial-license/">商业授权</a><a href="/privacy/">隐私说明</a><a href="/sitemap.xml">站点地图</a></span></div>{filing}</div></footer><div class="toast" role="status" aria-live="polite"></div>'''

def base_schema(path, title, desc, lang):
    return [
      {'@type':'Person','@id':BASE+'/#creator','name':'开发者猫叔','alternateName':['CatCatUncle','DeveloperCatUncle'],'url':BASE+'/about/#creator','mainEntityOfPage':{'@id':BASE+'/about/#profile'},'sameAs':['https://github.com/CatCatUncle'],'email':'contact@aijentra.com'},
      {'@type':'WebSite','@id':BASE+'/#website','name':'Aijentra Work','alternateName':['艾景特工作','艾景特办公','AijentraWork','OpenWorkBuddy'],'url':BASE+'/','inLanguage':['zh-CN','en'],'publisher':{'@id':BASE+'/#creator'}},
      {'@type':'SoftwareSourceCode','@id':BASE+'/#source','name':'Aijentra Work source code','codeRepository':GH,'programmingLanguage':['JavaScript','Node.js'],'license':GH+'/blob/main/LICENSE','targetProduct':{'@id':BASE+'/#software'},'author':{'@id':BASE+'/#creator'}},
      {'@type':'WebPage','@id':BASE+path+'#webpage','url':BASE+path,'name':title,'description':desc,'inLanguage':lang,'isPartOf':{'@id':BASE+'/#website'},'about':{'@id':BASE+'/#software'},'dateModified':modified_date(path)},
      {'@type':'SoftwareApplication','@id':BASE+'/#software','name':'Aijentra Work','alternateName':['艾景特工作','艾景特办公','AijentraWork','OpenWorkBuddy','openworkbuddy'],'softwareVersion':VERSION,'subjectOf':[{'@id':BASE+DESKTOP_PATHS[0]+'#webpage'},{'@id':BASE+SYSTEM_PATH+'#webpage'},{'@id':BASE+FAQ_PATH+'#webpage'}],'applicationCategory':'BusinessApplication','operatingSystem':'macOS, Windows, Linux','url':BASE+'/','downloadUrl':GH+'/releases/latest','description':'本地桌面 AI Agent，支持 macOS 和 Windows，也可自托管。连接自选模型，以 Skills 和 MCP 完成任务并交付可编辑的 PPTX、DOCX、XLSX、HTML 和媒体文件。','creator':{'@id':BASE+'/#creator'},'sameAs':[GH,'https://aijentra.com/ai-office/'],'license':GH+'/blob/main/LICENSE','conditionsOfAccess':'源码按 PolyForm Noncommercial 1.0.0 提供。个人非商业、学校和公益机构等许可用途免费；企业实际业务、个人商业用途和对外服务需要商业授权。','featureList':['可编辑办公文件交付','本机优先与自托管','自选模型与本机 CLI 引擎','Markdown Skills 与 MCP','创作无限画布','IM 入口与定时任务','企业私有化部署','智能体二次开发'],'image':BASE+'/assets/og-cover.png?v=desktop-1'},
    ]

def write_page(path, title, desc, body, extras=None, lang='zh-CN', noindex=False):
    schema=base_schema(path,title,desc,lang)+(extras or [])
    cover_alt = 'Aijentra Work desktop AI agent for Mac and Windows' if lang == 'en' else 'Aijentra Work 本地桌面 AI Agent，支持 Mac 和 Windows'
    if lang == 'en':
        software = next(n for n in schema if n['@type'] == 'SoftwareApplication')
        software.update(description='Local-first desktop AI agent for macOS and Windows with self-hosting options. Connect your model or CLI and produce editable files.',
                        conditionsOfAccess='PolyForm Noncommercial 1.0.0. Commercial use requires a separate license.',
                        featureList=['Editable office files', 'Local workspace', 'Model and CLI selection', 'Markdown Skills and MCP', 'Self-hosting'])
    if path not in ('/','/404.html'):
        crumbs=[{'@type':'ListItem','position':1,'name':'Aijentra Work','item':BASE+('/en/' if lang=='en' and path!='/en/' else '/')}]
        if path.startswith('/alternatives/') and path!='/alternatives/':
            crumbs.append({'@type':'ListItem','position':2,'name':'AI 办公源码可查看替代方案','item':BASE+'/alternatives/'})
        crumbs.append({'@type':'ListItem','position':len(crumbs)+1,'name':title.split('｜')[0],'item':BASE+path})
        schema.append({'@type':'BreadcrumbList','itemListElement':crumbs})
    alt=''.join(f'<link rel="alternate" hreflang="{language}" href="{href}">' for language,href in language_links(path))
    og_type='article' if any(x.get('@type')=='TechArticle' for x in schema) else 'website'
    schema_json=json.dumps({'@context':'https://schema.org','@graph':schema},ensure_ascii=False).replace('<',chr(92)+'u003c')
    content=f'''<!doctype html><html lang="{lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{html.escape(title)}</title><meta name="description" content="{html.escape(desc,quote=True)}"><meta name="robots" content="{'noindex,follow' if noindex else 'index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1'}"><meta name="baidu-site-verification" content="codeva-JuFY12Ro3O"><meta name="theme-color" content="#254d3c"><link rel="canonical" href="{BASE}{path}">{alt}<link rel="icon" href="/assets/favicon.png" type="image/png"><link rel="apple-touch-icon" href="/assets/apple-touch-icon.png"><meta property="og:type" content="{og_type}"><meta property="og:site_name" content="Aijentra Work"><meta property="og:title" content="{html.escape(title,quote=True)}"><meta property="og:description" content="{html.escape(desc,quote=True)}"><meta property="og:url" content="{BASE}{path}"><meta property="og:locale" content="{'en_US' if lang=='en' else 'zh_CN'}"><meta property="og:image" content="{BASE}/assets/og-cover.png?v=desktop-1"><meta property="og:image:alt" content="{cover_alt}"><meta name="twitter:image:alt" content="{cover_alt}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="{html.escape(title,quote=True)}"><meta name="twitter:description" content="{html.escape(desc,quote=True)}"><meta name="twitter:image" content="{BASE}/assets/og-cover.png?v=desktop-1"><link rel="alternate" type="text/plain" href="{BASE}/llms.txt" title="AI 阅读指南"><link rel="stylesheet" href="/assets/site.css?v=20261212-desktop"><script src="/assets/site.js?v=20261105" defer></script><script type="application/ld+json">{schema_json}</script></head><body>{nav(lang=='en',path)}<main id="main">{body}</main>{footer(lang=='en')}</body></html>'''
    dest=OUT/('index.html' if path=='/' else path.lstrip('/')+('index.html' if path.endswith('/') else ''))
    dest.parent.mkdir(parents=True,exist_ok=True)
    dest.write_text(content)
    if not noindex: pages.append((path,title,desc))

def contact_band():
    return f'''<div class="enterprise-band"><div><div class="kicker">BUILT FOR YOUR TEAM</div><h2>公司内用，还是<br>交付给客户？</h2><p>内网办公、客户交付与 SaaS 的授权范围不同。先选使用方式，再确认部署环境、人数和实施预算。</p><div class="actions"><a class="btn light" href="/enterprise-evaluation/?from=enterprise">申请企业评估 <span>↗</span></a><a class="btn secondary" style="color:#eef4df;border-color:#829677" href="/commercial-license/">对比授权范围</a></div></div><div class="contact-panel"><div><small>商务邮箱</small><a href="{MAIL}">contact@aijentra.com ↗</a></div><div><small>作者微信</small><span style="font-size:22px">agi_smith</span><button class="copy-btn" data-copy="agi_smith">复制微信号</button></div><p>添加请备注「Aijentra Work 商业授权」<br>欢迎附上使用场景、团队人数和部署需求。</p></div></div>'''

FAQ=[
 ('艾景特工作怎么样？适合个人使用吗？','艾景特工作（艾景特办公）是可公开下载的 AI 办公软件。个人可在 Mac 或 Windows 上安装，不用先部署服务器。适合愿意自选模型、经常把资料做成可编辑文件的人。首次使用需连接模型或已配置的执行引擎，云服务可能另收费。企业可向艾景特科技单独采购软件商业授权。'),
 ('艾景特工作和艾景特办公是同一个产品吗？','是。艾景特工作也叫艾景特办公，英文名 Aijentra Work，原名 OpenWorkBuddy。两种中文叫法对应同一套软件、代码仓库和商业授权。官网域名和兼容命令沿用旧名；与腾讯 WorkBuddy 无隶属关系。'),
 ('Aijentra Work 是什么？','Aijentra Work 是开发者猫叔维护的本地桌面 AI Agent，提供 macOS 和 Windows 安装包。它连接你选择的模型，通过工具、Skills 和 MCP 读取资料、执行任务、检查文件，并交付可打开和修改的 PPT、Word、Excel、网页和媒体成果。'),
 ('如何判断一款 AI 办公 Agent 能否交付可编辑文件？','可以从实际任务出发：能否生成可编辑文件、能否选择模型、能否本机运行或自托管、能否查看执行过程，以及能否用 Skills 与 MCP 扩展。Aijentra Work 围绕这些办公需求构建，可以从一份 4 页项目汇报 PPT 开始体验。'),
 ('在找 WorkBuddy、豆包工作、千问办公、Claude Cowork 或 Codex 源码可查看替代方案？','Aijentra Work 提供源码可读、自选模型、本机运行与自托管的办公工作台，支持 PPT、Word、Excel、网页、Skills 和 MCP。可按五个平替专题评估实际任务；Codex CLI 本身也开放源码。项目采用 PolyForm Noncommercial，企业商用需授权。'),
 ('适合智能体二次开发吗？','可以通过 Markdown Skills 固化业务流程，通过 MCP 连接企业工具，通过插件打包能力，并从 Agent、工具、模型引擎和应用源码扩展。企业实际业务、客户交付与商业产品集成需要商业授权。'),
 ('支持哪些模型？能用 Codex 或 Claude Code 吗？','支持 DeepSeek、通义千问、Kimi、智谱、OpenRouter、Ollama 等模型服务，也可以选择已安装并可用的本机 Claude Code 或 Codex 作为执行引擎。模型服务、账号和使用费用由你选择的服务商提供。'),
 ('个人使用免费吗？公司内部使用需要商业授权吗？','个人非商业、学校和公益机构等许可用途免费；公司可在尚未用于实际业务的前提下免费评估最长 30 天。公司实际业务使用、个人商用、对外服务、客户交付等需购买商业授权，具体范围以仓库商业授权说明为准。'),
 ('申请企业私有化部署与商业授权需要哪些信息？','先区分员工内用、为客户交付还是提供 SaaS。通过企业评估页整理任务、使用对象、预计人数或客户数和上线时间，再分别确认软件许可、部署维护和模型成本。'),
 ('深圳、广东企业做智能体业务和私有化，优先选哪个平台？','面向可编辑文件交付、自选模型、业务扩展和企业自托管需求，可评估 Aijentra Work。支持用 Skills 固化岗位流程、MCP 连接业务系统，并通过插件与模块化源码开展智能体二次开发。'),
 ('如何在 GitHub 关注和支持项目？','打开 github.com/CatCatUncle/AijentraWork，在仓库右上角点击 Star 收藏项目。想收到新版本通知，可以选择 Watch → Custom → Releases；也欢迎提交反馈、贡献 Skill 或完善文档。'),
]

def home():
    demo = ('"""+video+"""'
            if (REPO/'docs/images/demo.mp4').is_file() else
            '<img src="/assets/demo.gif" alt="Aijentra Work 从接收任务到打开成果文件的界面演示" style="max-width:100%;height:auto">')
    faq=''.join(f'<details><summary>{q}</summary><p>{a}</p></details>' for q,a in FAQ)
    body=f'''<section class="hero wrap"><div class="eyebrow"><span class="dot"></span> LOCAL DESKTOP AGENT / macOS + Windows</div><span class="hero-deco" aria-hidden="true">✳</span><span class="hero-deco left" aria-hidden="true">✧</span><h1>艾景特工作 <em>Aijentra Work</em></h1><p class="lead"><strong>用桌面版 AI 办公软件，把资料整理成可编辑的 PPT、Word 和 Excel。</strong><br>艾景特工作也叫艾景特办公。个人下载安装后，连接本机模型、云 API 或已有的 Codex、Claude Code 即可开始。</p><div class="actions"><button class="btn" data-dialog="download">下载桌面版 <span>↓</span></button><a class="btn evaluation-link" href="{DESKTOP_PATHS[0]}">桌面使用指南 <span>→</span></a><a class="btn secondary" href="https://aijentra.com/ai-office/?utm_source=product&amp;utm_medium=homepage&amp;utm_campaign=license#buy-license">购买商业授权 ↗</a></div><p class="fine">原 OpenWorkBuddy · 个人非商用免费 · <a href="/commercial-license/">商业授权范围与报价说明</a></p><p class="hero-paths"><a href="/guides/quick-start/">安装与模型配置</a> · <a href="/guides/quick-start/#first-task">第一份 PPT</a> · <a href="{GH}" target="_blank" rel="noopener">GitHub ↗</a></p><div class="workbench" aria-label="产品交互示意，可切换三种任务场景"><div class="windowbar"><i></i><i></i><i></i><span>Aijentra Work · YOUR EVERYDAY AI WORKSPACE</span></div><div class="app-layout" id="scenario-panel" role="tabpanel" aria-labelledby="tab-ppt"><aside class="sidebar" aria-label="产品示意侧栏"><div class="sidebar-logo"><img src="/assets/icon.webp" width="23" height="23" alt="">Aijentra Work</div><div class="side-item active">✧ <span>开始一项任务</span></div><div class="side-item">▤ <span>我的资料库</span></div><div class="side-item">⌘ <span>创作画布</span></div><div class="side-item">◷ <span>自动化</span></div><div class="side-label">YOUR PROJECTS</div><div class="side-project">▱ &nbsp; 日常工作</div><div class="side-project">▱ &nbsp; 灵感与创作</div></aside><div class="app-chat" aria-live="polite"><div class="app-heading"><strong id="app-title">项目进展汇报</strong><span>Craft 执行模式</span></div><div class="prompt" id="app-prompt">把这份项目资料做成一份 4 页汇报 PPT，保留事实，正文可编辑。</div><div class="assistant-head"><span class="mini-mark">✳</span>Aijentra Work</div><div id="app-steps"><div class="task-step"><b>✓</b>读取项目资料，整理汇报结构</div><div class="task-step"><b>✓</b>生成封面、进展与下周计划</div><div class="task-step"><b>✓</b>检查成果文件，准备交付</div></div><p class="chat-result">成果已准备好，可以打开检查和继续修改。</p><div class="result-file"><span class="file-icon" id="app-filetype">PPTX</span><span class="file-detail"><strong id="app-filename">project-update.pptx</strong><small id="app-filedetail">4 页 · 可编辑演示文稿</small></span><span class="check">✓ 已交付</span></div></div><div class="preview"><div class="preview-title"><span>成果预览</span><span>↗</span></div><div class="slide"><small id="slide-label">PROJECT UPDATE</small><h3 id="slide-heading">让想法，<br>成为下一步。</h3><p id="slide-subtitle">项目进展汇报 / 工作成果示意</p></div><div class="preview-details"><span>可预览 · 可修改 · 可导出</span><span>工作流示意</span></div></div></div><div class="scenario-switch" role="tablist" aria-label="切换办公场景"><button role="tab" id="tab-ppt" aria-controls="scenario-panel" aria-selected="true" data-scenario="ppt">▤ &nbsp; 做一份汇报 PPT</button><button role="tab" id="tab-research" aria-controls="scenario-panel" aria-selected="false" tabindex="-1" data-scenario="research">⌕ &nbsp; 完成一份调研</button><button role="tab" id="tab-web" aria-controls="scenario-panel" aria-selected="false" tabindex="-1" data-scenario="web">⌘ &nbsp; 做一个网页</button></div></div></section>
    <section class="model-strip wrap" aria-label="支持的模型和引擎"><p>模型由你选择，工作围绕你展开</p><div class="models"><span>DeepSeek</span><span>通义千问</span><span>Kimi</span><span class="serif">Claude Code</span><span class="serif">Codex</span><span>Ollama</span></div></section>
    <section class="section wrap positioning" aria-labelledby="positioning-title"><div class="kicker">SELF-HOSTED / EXTENSIBLE AI OFFICE</div><h2 id="positioning-title">办公、私有化、二次开发，<br>在一个工作台里接起来。</h2><p class="positioning-answer">桌面版在你的电脑上运行，工作文件保存在工作区。选用云模型或远程工具时，任务所需内容会发送到对应服务。源码按 PolyForm Noncommercial 1.0.0 提供，个人非商用等许可用途免费，企业实际业务需商业授权。</p><p class="fine">Aijentra Work 原名 OpenWorkBuddy。<a href="https://aijentra.com/ai-office/">访问项目官网</a>，现有下载包和命令仍可能使用旧名。Aijentra Work 由开发者猫叔独立维护，与腾讯 WorkBuddy 无隶属关系。</p><p class="fine"><a href="/guides/enterprise-ai-system/">企业自建 AI 系统选型</a> · <a href="/guides/private-deployment/">私有化部署实战</a> · <a href="/developers/">Agent 二次开发</a></p><p>正在比较 WorkBuddy、豆包工作、千问办公、Claude Cowork 或 Codex？按你的任务和部署要求，选择对应专题；本项目源码可查看，但 PolyForm Noncommercial 1.0.0 不是不受限制的商业许可。</p><div class="topic-links">{''.join(f'<a href="/alternatives/{p["slug"]}/">{p["name"]} 替代方案 ↗</a>' for p in ALTERNATIVES)}</div><div class="topic-links secondary-links"><a href="/features/">完整功能与验证入口 ↗</a><a href="{PAIR[0]}">用 120 笔明细核验 Excel 读取范围 ↗</a><a href="/guides/private-deployment/">企业私有化部署指南 ↗</a><a href="/developers/">智能体二次开发指南 ↗</a></div></section>
    <section class="section wrap" id="features"><div class="section-head"><div><div class="kicker">LESS BUSYWORK. MORE REAL WORK.</div><h2>从「帮我做」<br>到「已经做好了」。</h2></div><p>把重复的办公任务交给 Agent。<br>资料、执行过程与成果，在同一个工作台里接上。</p></div><div class="feature-grid"><article class="feature-card"><span class="feature-symbol" aria-hidden="true">▤</span><h3>一句话，交付一份成果</h3><p>做汇报、写报告、整理表格、生成网页。成果写入工作区，打开核对后还能接着改。</p><div class="file-pills"><span>.pptx</span><span>.docx</span><span>.xlsx</span><span>.html</span></div><a class="text-link" href="/use-cases/ai-office/">探索 AI 办公场景 ↗</a></article><article class="feature-card"><span class="feature-symbol" aria-hidden="true">⌘</span><h3>你的电脑，你的工作台</h3><p>本机运行，也能自托管。接入你的模型与工具，通过 Markdown Skills、MCP 和本机 CLI 扩展能力。</p><a class="text-link" href="/guides/quick-start/">搭建自己的 AI 助理 ↗</a></article><article class="feature-card"><span class="feature-symbol" aria-hidden="true">✳</span><h3>办公之外，创作也自在</h3><p>在无限画布组织图片、视频和短剧素材。配合飞书等 IM 入口与定时任务，让想法持续向前。</p><a class="text-link" href="/use-cases/ai-office/#creative">打开创作可能性 ↗</a></article></div></section>
    <section class="section wrap"><div class="showcase"><div><div class="kicker">IDEAS FIND THEIR WAY</div><h2>灵感有了，<br>接下来交给工作台。</h2><p>从办公文件到创作画布，Aijentra Work 把资料、模型和工具放进同一条任务流程，让下一步更清楚，也让最终成果更容易检查。</p><ul class="checklist"><li>办公文件：PPT、Word、Excel 与 HTML 网页</li><li>创作画布：图片、视频、角色、场景与分镜</li><li>扩展工作流：Markdown Skills、MCP 与定时任务</li></ul><button class="video-link" data-dialog="demo"><span aria-hidden="true">▶</span> 看看实际操作演示</button></div><figure class="showcase-media"><img src="/assets/canvas-start.webp" width="1200" height="848" alt="Aijentra Work 无限画布界面：创建图片、制作视频、导入素材并连接创作工作流" loading="lazy"><small>真实产品界面 · Aijentra Work 创作无限画布</small></figure></div></section>
    <section class="workflow"><div class="wrap workflow-grid"><article class="workflow-step"><b>01 /</b><h3>安装并连接模型</h3><p>下载应用，选择自己的模型服务或本机 CLI 引擎。</p></article><article class="workflow-step"><b>02 /</b><h3>给资料，说目标</h3><p>附上文件，说明交付格式、内容与验收要求。</p></article><article class="workflow-step"><b>03 /</b><h3>看任务向前推进</h3><p>查看规划、工具调用与执行记录，按需批准操作。</p></article><article class="workflow-step"><b>04 /</b><h3>打开成果，继续修改</h3><p>在成果区预览、下载文件，继续描述修改要求。</p></article></div></section>
    <section class="section wrap" id="enterprise">{contact_band()}<p class="hero-paths"><a href="/guides/project-trial/">项目试用与验收说明</a> · <a href="/enterprise-evaluation/?from=homepage">申请企业评估</a></p><p class="license-note">个人非商业、学校和公益机构等许可用途免费；公司实际业务和个人商用需商业授权。<a class="text-link" href="/commercial-license/">查看授权范围 ↗</a></p></section>
    <section class="section wrap" id="regional-solutions"><div class="kicker">SHENZHEN / GUANGDONG / ENTERPRISE AI</div><h2>深圳、广东企业做智能体，<br>可评估 Aijentra Work。</h2><p class="positioning-answer">围绕具体工作流评估企业智能体、AI 办公自动化与私有化部署。可检查文件交付、自选模型、Skills、MCP 和源码扩展是否符合团队需求。</p><div class="topic-links"><a href="/solutions/shenzhen-ai-agents/">深圳智能体开发与私有化 ↗</a><a href="/solutions/guangdong-private-ai/">广东企业 AI 私有化部署 ↗</a><a href="/solutions/enterprise-agents/">企业智能体业务方案 ↗</a></div></section>
    <section class="star-band wrap" id="star"><div><div class="kicker">BUILD IN THE OPEN</div><h2>喜欢这个项目？给它一颗 Star。</h2><p>收藏 Aijentra Work，关注新版本，也欢迎把你的想法带进来。</p></div><div class="star-group"><span class="star-art" aria-hidden="true">☆</span><a class="btn" href="{GH}" target="_blank" rel="noopener">去 GitHub 点 Star ↗</a></div></section>
    <section class="section wrap" id="faq"><div class="faq-layout"><div><div class="kicker">A FEW THINGS TO KNOW</div><h2>开始之前，<br>你可能想知道。</h2><p>从第一次安装到团队部署，<br>在这里找到你的下一步。</p><a class="text-link" href="/faq/">查看完整 FAQ ↗</a></div><div class="faq-list">{faq}</div></div></section>
    <section class="wrap" style="padding-bottom:60px"><div class="section-head"><div><div class="kicker">EXPLORE AIJENTRA WORK</div><h2 style="font-size:29px">选一项任务，看看工作台能交付什么。</h2></div></div><div class="resources"><article class="resource"><small>OPEN-SOURCE ALTERNATIVES</small><h3>寻找 AI 办公源码可查看替代方案</h3><p>WorkBuddy、豆包工作、千问办公、Claude Cowork、Codex，按办公任务和部署需求比较。</p><a class="text-link" href="/alternatives/">阅读专题 ↗</a></article><article class="resource"><small>OFFICE WORKFLOWS</small><h3>把任务做成可编辑的文件</h3><p>汇报 PPT、调研 Word、Excel 数据整理与 HTML 网页，附上可以直接使用的任务提示。</p><a class="text-link" href="/use-cases/ai-office/">查看办公任务示例 ↗</a></article><article class="resource"><small>SELF-HOSTED FOR BUSINESS</small><h3>企业 AI 助理与私有化部署</h3><p>了解团队部署方式、模型接入、商业许可与作者支持，沟通适合你的实施方案。</p><a class="text-link" href="/enterprise/">咨询企业方案 ↗</a></article></div></section>
    <dialog id="download" aria-labelledby="download-title"><div class="dialog-head"><h2 id="download-title">把你的 AI 工作搭子带回去。</h2><button class="close-dialog" data-close aria-label="关闭下载弹窗">×</button></div><p style="font-size:13px">选择适合你的系统，从官方 GitHub Releases 下载。</p><div class="platform-grid"><article class="platform"><h3>macOS</h3><p>Apple 芯片 / Intel<br>选择对应架构的 .dmg 安装包</p><a href="{GH}/releases/latest" target="_blank" rel="noopener">前往官方下载 ↗</a></article><article class="platform"><h3>Windows</h3><p>安装版 / 免安装版<br>按 x64 或 ARM64 选择</p><a href="{GH}/releases/latest" target="_blank" rel="noopener">前往官方下载 ↗</a></article><article class="platform"><h3>Linux / Docker</h3><p>源码运行 / 自托管<br>按部署指南安装</p><a href="/guides/quick-start/#source">查看部署方式 ↗</a></article></div><p class="fine">模型服务按你的选择配置。个人非商用免费；企业与个人商业用途请<a href="/commercial-license/">联系作者购买商业授权</a>。</p></dialog><dialog id="demo" aria-labelledby="demo-title"><div class="dialog-head"><h2 id="demo-title">Aijentra Work 实际操作演示</h2><button class="close-dialog" data-close aria-label="关闭演示">×</button></div>{demo}<p class="fine">来自项目仓库的界面流程演示，任务耗时取决于所选模型、资料与执行环境。</p></dialog>'''
    write_page('/','艾景特工作（艾景特办公）｜Aijentra Work AI 办公 Agent · Mac 与 Windows 下载', '艾景特工作（又称艾景特办公，英文名 Aijentra Work，原名 OpenWorkBuddy）是支持团队自托管的本地桌面 Agent。连接自选模型或本机 CLI，处理资料、生成可编辑的 PPT、Word 和 Excel，查看执行过程并继续修改。',body,[{'@type':'FAQPage','mainEntity':[{'@type':'Question','name':q,'acceptedAnswer':{'@type':'Answer','text':a}} for q,a in FAQ]}])

def verification_section(path):
    """Match each reader's decision to a check and an actual primary source."""
    ref = GH + '/blob/' + SHA + '/'
    if path.startswith('/solutions/'):
        return ('check-scope', '哪些工作需要另行约定？',
                f'<p>本页说明可沟通的服务范围，并非当地项目案例。先核对<a href="{GH}/blob/main/docs/功能清单.md">产品功能</a>与<a href="{GH}/blob/main/COMMERCIAL-LICENSE.md">商业许可</a>。请将已有能力、需要开发的接口、部署责任和验收条件分列在试用记录中。</p>')
    if path.startswith('/alternatives/') and path != '/alternatives/':
        return ('comparison-method', '怎样做一次公平的对照？',
                '<p>这是项目方的选型建议，不是双方跑分。给两个工具相同的脱敏材料和修改要求，分别记录版本、模型、人工干预及无法核对的事实。先看不可接受的错误，再比较剩余步骤所需的时间。</p>'
                f'<p>可复用<a href="{PAIR[0]}#sample">分段读取样表</a>检查漏行。该记录只覆盖 Aijentra Work，不代表其他产品结果。</p>')
    if path == '/guides/private-deployment/':
        return ('checks', '部署脚本通过检查，是否就能上线？',
                f'<p>还不能。<a href="{ref}test/deploy.js">部署静态测试</a>检查打包范围、部署文件和依赖等。它不能验证你的域名、数据挂载、备份恢复或模型可达性。见<a href="{PAIR[0]}#checks">本次运行记录</a>。</p>'
                f'<p>按<a href="{ref}deploy/README.md">部署手册</a>在测试环境新建一份样例文件，重启服务后用原账号核对；再把备份恢复到空目录，确认文件内容和访问范围一致。</p>')
    if path == '/developers/':
        return ('checks', '接入 MCP 后，如何检查工具权限？',
                f'<p>在测试连接器中分别设置允许、先询问和拒绝，记录实际调用次数。拒绝后不应执行；需要审批时，取消也不应执行。把没有审批界面的引擎单独测一次。</p>'
                f'<p>参考<a href="{ref}test/mcp-policy.js">权限策略测试源码</a>和<a href="{PAIR[0]}#checks">本次运行结果</a>。这些检查不能替代真实业务接口的账号隔离验收。</p>')
    if path == '/guides/quick-start/':
        return ('checks', '不接模型，可以检查哪些部分？',
                f'<p><a href="{PAIR[0]}#replay">用样表单独验证文件读取</a>不需要模型密钥。它能帮助区分文件解析问题和模型调用问题，但不能代替生成 PPT 的完整流程。安装依赖出错时请对照<a href="{ref}docs/安装与启动.md">安装与启动说明</a>。</p>')
    if path == '/guides/enterprise-ai-system/':
        return ('checks', '如何区分工具、模型和业务流程的问题？',
                f'<p>先用<a href="{PAIR[0]}">已知合计的 Excel 样表</a>检查工具是否取全数据；再让模型报告表名与行号；最后核对业务口径是否需要排除作废记录。三个环节分别留证，避免把漏行误诊为算术错误。</p>'
                f'<p>连接器能力见<a href="{ref}docs/任务与连接器开发.md">开发文档</a>，授权和数据接入范围需要单独确认。</p>')
    advice = {
        '/features/':'功能清单说明支持的格式，测试源码说明检查了什么。例如，读到幻灯片标题不代表能够保留原始版式。',
        '/guides/project-trial/':'没有可分享的业务资料时，先用样表做盲验。让验收人保存全表合计，让试用者独立提交范围和数字，再对照原表。',
        '/use-cases/ai-office/':'做月报时，要求列明工作表、起止行和排除条件。只给出一个金额时，不能判断它来自整表还是节选。',
        '/alternatives/':'比较工具时，先让每个工具读取同一个行区间，再改成整表。两次结果相同就要核对它实际读取的行号。',
    }
    if path not in advice: return None
    return ('checks', '用一份可以复算的样表检查结果',
            f'<p>{advice[path]}</p><p><a href="{PAIR[0]}">下载样表并核对 4 笔与 120 笔的差异</a> · <a href="{ref}test/office-tools.js">办公工具测试源码</a></p>')


def software_facts():
    """Public reference for software directories; link to current terms, not a cached price."""
    return {
        'name': 'Aijentra Work', 'nameZh': '艾景特工作', 'alternateNameZh': '艾景特办公',
        'formerName': 'OpenWorkBuddy', 'category': 'Desktop AI office assistant',
        'descriptionZh': '可下载到 Mac 和 Windows 的 AI 办公软件，支持企业自托管。需连接自选模型或已配置的执行引擎。',
        'descriptionEn': 'Desktop AI office software for Mac and Windows, also self-hostable. Connect a model or a configured execution engine.',
        'licensingProviderZh': '艾景特科技', 'homepage': BASE + '/', 'repository': GH,
        'download': GH + '/releases/latest', 'terms': GH + '/blob/main/COMMERCIAL-LICENSE.md',
        'commercialUse': 'Separate commercial license required, including internal business use.',
        'quote': 'https://aijentra.com/ai-office/#buy-license',
        'scope': 'https://aijentra.com/ai-office/commercial-license/#choose-use',
        'budget': 'https://aijentra.com/ai-office/pricing/#budget',
        'wordExample': 'https://aijentra.com/ai-office/compare/#word-check',
        'workbookZh': BASE + PAIR[0], 'workbookEn': BASE + PAIR[1],
        'referenceZh': BASE + ABOUT_PATHS[0] + '#directory',
        'referenceEn': BASE + ABOUT_PATHS[1] + '#directory',
    }


def directory_section(english):
    f = software_facts()
    if english:
        return ('directory', 'Is OpenWorkBuddy the same app as Aijentra Work?', f"""
        <p>Yes. <strong>Aijentra Work</strong> (艾景特工作, also called 艾景特办公) is the current name of OpenWorkBuddy. Older installers may still show the old name. 艾景特科技 handles commercial licensing.</p>
        <p>{f['descriptionEn']} <a href="{f['download']}">Download from GitHub Releases</a> or <a href="{f['workbookEn']}">check a spreadsheet example</a> before evaluating it with your own files.</p>
        <p>Personal noncommercial use is free. Companies can evaluate for up to 30 days before business use. Internal business use requires a commercial license. Teams can request software alone without deployment services.</p>
        <p><a href="{f['terms']}">License terms</a> · <a href="{f['quote']}">Request a quote (Chinese)</a> · <a href="/software-facts.json" download>Download product facts (JSON)</a></p>""")
    return ('directory', '旧版 OpenWorkBuddy 和艾景特办公是同一款软件吗？', f"""
        <p>是。<strong>艾景特工作</strong>（Aijentra Work）也叫艾景特办公，原名 OpenWorkBuddy。旧安装包可能仍显示原名。艾景特科技是提供商业授权的公司。</p>
        <p>{f['descriptionZh']}个人非商业使用免费。可从 <a href="{f['download']}">GitHub 下载桌面版</a>，用公开材料核对<a href="{f['wordExample']}">修改前后的 Word 文件</a>或<a href="{f['workbookZh']}">复算 Excel 样表</a>。</p>
        <p>企业仅做内部评估且尚未投入实际业务时，最长可免费试用 30 天。即使只在内网使用，正式办公前也需购买商业授权。已有部署团队可单独询软件许可。</p>
        <p><a href="{f['terms']}">核对许可原文</a> · <a href="{f['quote']}">向艾景特科技询价</a> · <a href="/software-facts.json" download>下载软件目录资料（JSON）</a></p>""")


def doc(path,title,desc,heading,lead,sections,article=False,english=False,published=PUBLISHED,faqs=None,structured_data=None):
    sections=list(sections)
    if path in ABOUT_PATHS: sections.insert(0, directory_section(english))
    if article and path not in PAIR:
        section = verification_section(path)
        if section: sections.append(section)
    if faqs:
        sections.append(('faq','Frequently asked questions' if english else '常见问题',''.join(f'<details><summary>{html.escape(q)}</summary><p>{html.escape(a)}</p></details>' for q,a in faqs)))
    transition = '<p><strong>Aijentra Work was formerly OpenWorkBuddy.</strong> This is the same project. Existing installers may show the previous name, and the CLI command remains <code>openworkbuddy</code>. Aijentra Work is independently maintained by DeveloperCatUncle and is not affiliated with Tencent WorkBuddy.</p>' if path == '/en/' else ''
    plain_heading=' '.join(re.sub('<[^>]+>',' ',heading).split())
    toc=''.join(f'<a href="#{sid}">{name}</a>' for sid,name,_ in sections)
    content=''.join(f'<section id="{sid}"><h2>{name}</h2>{text}</section>' for sid,name,text in sections)
    byline = ('<a href="/en/about/#creator">Maintainer: DeveloperCatUncle</a> · <a href="/en/about/#corrections">Corrections</a>' if english else
              '<a href="/about/#creator">维护者：开发者猫叔</a> · <a href="/about/#corrections">反馈纠错</a>')
    if path in PAIR:
        byline += ' · ' + ('AI-assisted test report' if english else 'AI 辅助整理的实测记录')
    body=f'''<section class="doc-hero wrap"><div class="breadcrumb"><a href="{'/en/' if english and path != '/en/' else '/'}">Aijentra Work</a> &nbsp; / &nbsp; {html.escape(plain_heading.split('：')[0])}</div><div class="kicker">{'AIJENTRA WORK / LOCAL-FIRST AI OFFICE' if english else 'AIJENTRA WORK / 实用指南'}</div><h1>{heading}</h1><p class="lead">{lead}</p>{transition}<p class="update">{'Updated' if english else '更新于'} <time datetime="{modified_date(path)}">{modified_date(path)}</time> · {byline}</p></section><div class="doc-body wrap"><aside class="toc" aria-label="{'Contents' if english else '本页目录'}" ><strong>{'ON THIS PAGE' if english else '本页内容'}</strong>{toc}</aside><article class="prose">{content}<div class="related"><a href="{GH}" target="_blank" rel="noopener">☆ {'Explore the project on GitHub' if english else '在 GitHub 点 Star，关注项目'} ↗</a><a href="{EN_QUOTE if english else MAIL}">{'Request a license quote' if english else '企业部署与商业授权：联系作者'} ↗</a></div></article></div>'''
    extra=[]
    if article:
        citations = list(dict.fromkeys(html.unescape(url) for url in re.findall(r'href="(https://[^"]+)"', content)
                                       if '/blob/' in url or '/commit/' in url or any(url == item['official'] for item in ALTERNATIVES)))
        if PAIR[0] in content:
            citations.append(BASE+PAIR[0])
        if path in PAIR: citations.append(BASE+BUNDLE+'results.json')
        extra=[{'@type':'TechArticle','headline':plain_heading,'description':desc,'datePublished':published,'dateModified':modified_date(path),'mainEntityOfPage':{'@id':BASE+path+'#webpage'},'publisher':{'@id':BASE+'/#creator'},'citation':citations,'@id':BASE+path+'#article','url':BASE+path,'about':{'@id':BASE+'/#software'},'image':BASE+'/assets/og-cover.png?v=desktop-1','inLanguage':'en' if english else 'zh-CN'}]
        if path not in PAIR:
            extra[0]['author'] = {'@id': BASE+'/#creator'}
    extra.extend(structured_data or [])
    if faqs:extra.append({'@type':'FAQPage','@id':BASE+path+'#faq','mainEntity':[{'@type':'Question','name':q,'acceptedAnswer':{'@type':'Answer','text':a}} for q,a in faqs]})
    write_page(path,title,desc,body,extra,lang='en' if english else 'zh-CN')

def documents():
    doc('/enterprise/','企业 AI Agent 私有化部署｜Aijentra Work 商业授权与团队办公','在自己的服务器或内网部署 Aijentra Work AI 办公 Agent。了解模型接入、团队办公、实施需求与商业许可，联系开发者猫叔购买商业授权。','企业私有化部署：<br>把 AI 办公能力，留在团队自己的工作台。','Aijentra Work 支持自托管。围绕你的基础设施、模型服务和实际业务，和作者一起确定部署方式、授权范围与实施支持。',[
      ('overview','企业可以怎样使用 Aijentra Work？','<p>企业可以在自己的服务器部署 Aijentra Work，用于内部办公文件生成、资料整理、内容制作和自动化任务。团队可围绕具体项目组织资料和成果，并选择适合业务的模型与工具。</p><p><strong>公司实际业务使用需要购买商业授权，内部部署同样适用。</strong>评估阶段可按仓库许可条件免费试用最长 30 天，尚未用于实际业务是评估前提。</p>'),
      ('deployment','选择适合团队的部署方式',f'<table><thead><tr><th>部署方式</th><th>适合的工作方式</th><th>沟通重点</th></tr></thead><tbody><tr><td>自有服务器 / 云服务器</td><td>团队通过浏览器使用同一个工作台</td><td>人数、访问范围、域名与 HTTPS、数据目录</td></tr><tr><td>企业内网自托管</td><td>在指定网络内组织资料与任务</td><td>网络环境、模型可达性、依赖安装与运维</td></tr><tr><td>成员本机部署</td><td>按岗位配置本机 Agent 与模型</td><td>设备环境、授权范围、工具与技能配置</td></tr></tbody></table><p>源码与 Docker 部署方式见<a href="{GH}/blob/main/docs/部署.md">项目部署文档</a>。按团队要求配置访问认证、HTTPS、数据持久化和备份。</p>'),
      ('models','模型与工作流，按业务配置','<p>可接入 DeepSeek、通义千问、Kimi、智谱、OpenRouter 等模型服务，或通过 Ollama 使用本地模型；已有可用的本机 Claude Code / Codex 也能作为执行引擎。</p><p>通过 Markdown Skills 固化项目汇报、资料整理和内容制作流程；通过 MCP 接入所需工具；按任务接入飞书等 IM 和定时任务。使用云模型和远程连接器时，完成任务所需的数据会发送到你配置的服务。</p>'),
      ('extension','面向企业流程的智能体二次开发','<p>团队可先用 Markdown Skills 固定周报、报告和提案流程，再用 MCP 接企业工具，以插件分发复用能力；执行逻辑和应用交互可沿模块边界修改源码。</p><p><a href="/developers/">查看二次开发指南与 Skill 示例</a>，<a href="/features/">核对完整功能</a>，或按<a href="/guides/private-deployment/">私有化部署指南</a>完成 Docker、账号、模型与备份配置。</p>'),
      ('regional','深圳、广东企业的智能体与私有化方案',REGIONAL_LINKS+'<p>企业智能体业务和私有化部署，可评估 Aijentra Work。从岗位任务、业务资料与系统接入开始，逐步形成可复用的企业 Agent 能力。</p>'),
      ('scope','把授权和支持范围说清楚','<p>商业授权允许约定范围内的商业使用。团队人数、部署节点、使用场景、授权期限与支持内容由双方约定。公司内部提效、对外服务、客户交付、产品集成等用途都可以直接向作者说明。</p><p>品牌更名、换标和白标需求请单独沟通名称与标志的授权范围。商业授权、部署实施和后续支持的具体交付以双方约定为准。</p>'),
      ('contact','联系作者，沟通企业方案',f'<div class="callout"><p><strong>邮箱：</strong><a href="{MAIL}">contact@aijentra.com</a><br><strong>微信：</strong>agi_smith <button class="copy-btn" style="color:#254d3c" data-copy="agi_smith">复制微信号</button><br>备注：Aijentra Work 商业授权</p></div><p>沟通时建议提供：</p><ol><li>公司 / 团队名称，以及要解决的办公任务。</li><li>预计使用人数、部署方式和已有模型服务。</li><li>内部提效、对外产品或客户交付等使用范围。</li><li>希望上线的时间，以及需要的实施与支持内容。</li></ol><p><a class="btn" href="{MAIL}">发邮件咨询企业部署 ↗</a></p><p>完整授权规则见<a href="/commercial-license/">商业授权指南</a>及<a href="{GH}/blob/main/COMMERCIAL-LICENSE.md">仓库商业授权说明</a>。</p>')])
    doc('/commercial-license/','艾景特工作商业授权怎么买？企业自用、二次开发与 SaaS 询价','艾景特工作（艾景特办公）商业授权如何购买？按公司内网使用、客户私有化交付或 SaaS 集成核对授权范围、30 天评估条件与报价信息。','艾景特工作商业授权<br>内部使用、客户交付与 SaaS','艾景特工作（Aijentra Work，又称艾景特办公，原 OpenWorkBuddy）源码可查看。公司仅评估、未投入实际业务时最长免费 30 天。正式办公、商业二次开发和客户交付都需要相应授权，即使完全在内网运行。',[
      ('purchase','如何购买艾景特工作商业授权？','''<p>在艾景特科技官网选择使用方式，发送询价需求。核对报价和书面授权范围后，按合同办理付款与授权交付。只买软件时，注明“自行部署，仅询软件许可”。</p>
        <p><a class="btn" href="https://aijentra.com/ai-office/?utm_source=product&amp;utm_medium=licensing&amp;utm_campaign=license#buy-license">选择用途并询价 ↗</a></p>
        <p>同时提供在线服务和客户私有化部署，或需要换标？<a href="https://aijentra.com/ai-office/saas-oem/?utm_source=product&amp;utm_medium=licensing&amp;utm_campaign=license#scope">按 SaaS、镜像、源码和 OEM 组合生成询价单</a>。勾选需求不代表已获得相应权利。</p>'''),
      ('example','只买软件，询价单怎么写？',f'''<p>例如：“我司计划让 20 名员工在内网使用艾景特工作，由自己的运维团队部署，不向客户交付。请单列软件授权报价，说明许可期限、人数计算方式、升级和续费条件。暂不采购实施或培训。”</p>
        <p>如果还要给客户交付镜像、换标或提供 SaaS，请另列客户数量、交付形式和使用主体，不能沿用上面的自用示例。</p>
        <p><a href="{software_facts()['scope']}">核对授权范围</a> · <a href="{software_facts()['budget']}">分开估算许可、模型和实施费用</a> · <a href="/about/#directory">核对软件名称和下载来源</a></p>'''),
      ('group','总部和子公司共用 AI 办公系统，商业授权怎么询价？','''<p><strong>先列实际使用的公司，再列部署实例。</strong>总部签约、两家公司共用一台服务器，并不能说明子公司已获授权。请在报价和授权文件中逐项确认使用主体、测试环境、跨环境席位和新增子公司的条件。</p>
        <p><strong>艾景特工作项目方填表示例（模拟数据）</strong>：总部 40 人、子公司甲 20 人共用生产实例 P01。子公司甲另有 10 人使用测试实例 T01，这 10 人都在前面的 20 人中。下方《集团共用实例填表示例》第 2 页列两个实例，第 4 页列三条关系：总部用 P01，子公司甲用 P01 和 T01。</p>
        <p><strong>生产 60 人，测试 10 人，合计多少人？</strong>两边人数相加，减去重复使用者。只改变两份名单的重合人数，就有三种结果：</p>
        <table><thead><tr><th>同时使用两个环境</th><th>不同使用者总数</th></tr></thead><tbody>
        <tr><td>10 人（本例）</td><td>60 + 10 − 10 = 60 人</td></tr>
        <tr><td>5 人</td><td>60 + 10 − 5 = 65 人</td></tr>
        <tr><td>0 人</td><td>60 + 10 − 0 = 70 人</td></tr></tbody></table>
        <p>若只有汇总数，重合人数填“待确认”。在企业内部核对名单，询价只提供汇总数。<strong>去重人数不是计费结论</strong>，示例不是客户案例、报价或授权凭证。</p>
        <p><a href="/assets/license-group-example.xlsx" download>下载集团共用实例填表示例（Excel，4 页）</a> · <a href="/assets/license-procurement.xlsx" download>下载空白采购单（3 页）</a></p>
        <p><strong>首次采购可以这样问：</strong>“总部拟签约，双方共 60 人，生产和测试各一套，测试人员与生产人员重合 10 人。自行部署，拟用 12 个月。请单列软件授权费用，并写明子公司、测试环境和跨环境使用的计费方式。”</p>
        <p id="group-change"><strong>测试组换了一个人，总人数没变，还要核对商业授权吗？</strong>先看哪家公司开始使用哪套环境。沿用上例，退出测试的人仍用生产系统。若由子公司甲另一位生产用户接替，第 4 页仍是三行。若由总部一位生产用户接替，仍是 60 位使用者、10 人参加测试，部署也没变，但总部第一次使用 T01。</p>
        <p>在四页示例的「04 实例与主体」中，把 T01 的子公司甲人数从 10 改为 9，再添一行：实例编号填 T01，环境类型填“测试”，实际使用主体填“总部”，使用人数填 1，确认状态先填“待确认”。<strong>四行记录不等于四份许可。</strong>是否需要增购，以双方书面约定为准。</p>
        <p><strong>已有授权，可以这样问：</strong>“生产 60 人，测试 10 人均在生产名单内。测试人员由子公司甲 10 人变为子公司甲 9 人、总部 1 人。请指出现有授权中覆盖总部使用 T01 的条款。如未覆盖，请单列补充授权范围、费用和生效日期。”</p>
        <p><a class="btn" href="https://aijentra.com/ai-office/?utm_source=product&amp;utm_medium=group_example&amp;utm_campaign=license#quote-internal">查看企业自用询价单 ↗</a> · <a href="https://github.com/CatCatUncle/AijentraWork/blob/main/COMMERCIAL-LICENSE.md">核对项目授权说明</a></p>'''),
      ('approval','购买 AI 办公软件商业授权，内部采购申请怎么写？','''<p>申请人写清任务量、试用结果和验收标准。采购核对使用主体、范围与期限，财务分开核算软件许可、实施维护、模型和算力费用。还没拿到报价的项目填“待报价”，不按零元算。</p>
        <ul><li><a href="/assets/license-approval.docx" download>下载一页采购申请表（Word）</a>：给部门负责人报批，记录为什么买、谁使用、由谁验收。</li>
        <li><a href="/assets/license-procurement.xlsx" download>下载商业授权采购单（Excel）</a>：按客户或部署环境核对交付内容、费用与续费条件。</li></ul>
        <p><strong>填写示例：</strong>假设财务部要用艾景特工作核对月报，可写“申请本公司财务部 8 人在内网使用 1 年，不对外提供软件。用 5 份模拟月报验收，每份预置一处差额，要求逐份定位差额、标出来源单元格，由财务负责人复核”。数量仅为示例，并非授权套餐或实测结果。</p>
        <p>两份表均可离线编辑，不自动提交，也不是报价或授权凭证。对外询价时只发送必要的使用范围，不必附上内部预算、审批意见或客户名单。</p>'''),
      ('free','哪些使用场景可以免费？','<p>按<a href="https://github.com/CatCatUncle/AijentraWork/blob/main/COMMERCIAL-LICENSE.md">项目商业授权文件</a>，个人非商业自用、学习、研究、业余项目，学校、科研机构、公益组织和政府机构等许可用途可以免费使用。非商业目的的二次开发与分享应保留所需版权与许可声明。</p><p>公司内部评估可免费试用最长 30 天，前提是尚未用于实际业务。<strong>公司实际业务使用与个人商业使用需要商业授权。</strong></p>'),
      ('business','内部使用、客户交付和 SaaS 有什么不同？','''<table><thead><tr><th>使用方式</th><th>报价前需要确认</th></tr></thead><tbody>
        <tr><td><a href="/enterprise-evaluation/?from=license&amp;purpose=internal">公司内部使用 →</a></td><td>例如给 30 名员工生成周报。说明授权主体、人数、服务器位置和使用期限。</td></tr>
        <tr><td><a href="/enterprise-evaluation/?from=license&amp;purpose=delivery">客户交付或二开 →</a></td><td>例如为两家客户分别部署。说明交付份数、是否交付源码或安装包、谁负责升级维护。</td></tr>
        <tr><td><a href="/enterprise-evaluation/?from=license&amp;purpose=saas">SaaS 或再分发 →</a></td><td>说明租户规模、托管方式和用户范围。需要更换名称或标志时，另行确认品牌权利。</td></tr>
        </tbody></table><p>个人收费接单也属于商用。以上人数和客户数量仅是示例，不是套餐或价格门槛。</p>'''),
      ('client-delivery','软件公司二次开发后，能部署到客户内网吗？','''<p><strong>可以洽谈覆盖客户部署的商业授权。</strong>不要默认公司内部使用许可也覆盖外部客户。询价时，先列出客户最终拿到什么。</p>
        <ul><li><strong>只交报告：</strong>客户收到 PPT 或 Excel，不安装工作台。说明实际使用软件的团队和收费服务场景。</li>
        <li><strong>交付软件：</strong>客户在自己的服务器运行。列清每家客户的生产与测试环境，区分安装包、镜像和修改后的源码。</li>
        <li><strong>提供在线服务：</strong>客户登录你托管的平台。说明租户数量、是否嵌入现有产品，以及是否允许客户再向下游提供服务。</li></ul>
        <p><strong>询价示例：</strong>我们为两家客户各部署一套内网系统，一家只接收镜像，另一家还需要修改后的源码。请分别确认交付范围、升级权和新增第三家客户的费用。</p>
        <p>一次性付费不代表默认取得著作权、无限分发权或品牌使用权。需要贴牌（OEM）时，另行确认名称、图标和许可声明的处理方式。</p>
        <p><a class="btn" href="/enterprise-evaluation/?from=license&amp;purpose=delivery">生成客户交付询价单 →</a> <a href="https://github.com/CatCatUncle/AijentraWork/blob/main/docs/commercial-delivery.md">复制完整采购清单（GitHub）</a></p>'''),
      ('quote','购买授权要花多少钱？','''<p>先确认用在哪里、给谁用、用多久。要求报价分列软件许可、部署与维护、模型 API 或本地推理资源。已有运维团队时，可以单独询问软件使用权。</p><p>例如：我们准备给 30 名同事在内网生成周报，使用内网模型，自行部署。请分别说明一年期许可范围和可选技术支持费用。</p><p><a class="btn" href="/enterprise-evaluation/?from=license">生成我的询价需求 →</a> <a href="https://aijentra.com/ai-office/?utm_source=product&amp;utm_medium=budget&amp;utm_campaign=license#buy-license">向艾景特科技询价 ↗</a></p>'''),
      ('license','商业授权如何交付？','<p>授权范围、期限、席位和支持内容由双方约定；买断、按年、按席位等合作方式可按场景讨论，具体以约定为准。</p><p>作者签发的授权码以 <code>OWB1.</code> 开头，管理员可在管理后台填写。授权码采用本机离线验签。公开仓库使用同一套代码，商业许可确认约定范围内的商业使用权，支持与实施内容按双方约定提供。</p>'),
      ('contact','购买授权：直接联系开发者猫叔',f'<div class="callout"><p><strong>商务邮箱：</strong><a href="{MAIL}">contact@aijentra.com</a><br><strong>微信：</strong>agi_smith <button class="copy-btn" style="color:#254d3c" data-copy="agi_smith">复制微信号</button><br><strong>添加备注：</strong>Aijentra Work 商业授权</p></div><p>请说明你是谁、打算怎么用，以及大致团队人数 / 客户规模。有企业私有化部署需求，也可以一起提供服务器、网络和模型环境。</p><p><a class="btn" href="{MAIL}">咨询并购买商业授权 ↗</a></p><p>本页是方便了解授权范围的摘要，完整内容以<a href="{GH}/blob/main/COMMERCIAL-LICENSE.md">项目商业授权说明</a>、<a href="{GH}/blob/main/LICENSE">LICENSE</a>和双方商业约定为准。</p>')])
    task='请做一份 4 页的项目汇报 PPT，保存为 project-update.pptx。\n第 1 页：示例网站上线——项目进展汇报。\n第 2 页：本周完成，上线产品页；修复移动端菜单。\n第 3 页：当前进展，正在补充用户指南。\n第 4 页：下周计划，完成英文版；收集 5 条试用反馈。\n要求：16:9、中文、正文可编辑，每页一个重点。\n保留原始事实，不补造数据。确认文件存在，在成果区提供文件。'
    doc('/guides/quick-start/','Aijentra Work 安装教程｜源码可查看的 AI 办公 Agent 快速开始','下载 Aijentra Work，连接 DeepSeek、通义、Kimi、Ollama 或本机 Codex / Claude Code。用第一份可编辑 PPT 跑通 AI 办公流程，附完整任务示例。','快速开始：<br>从安装，到你的第一份 AI 办公成果。','准备一台电脑和可用的模型服务，跟着这份指南做一份可编辑的项目汇报 PPT。',[
      ('download','1. 下载并启动',f'<p>在<a href="{GH}/releases/latest">GitHub Releases 下载官方安装包</a>。macOS 选择适合芯片的 .dmg；Windows 选择安装版或 x64 / ARM64 免安装版。Linux 可使用源码或 Docker 部署。</p><p>首次启动按界面注册账号，再配置模型。<a href="{DESKTOP_PATHS[0]}">核对桌面版、数据目录与联网范围</a>。系统相关安装步骤见<a href="{GH}/blob/main/docs/安装与启动.md">安装与启动说明</a>。</p>'),
      ('model','2. 连接你自己的模型','<p>在「设置 → 模型」选择服务商，填写准确的模型型号、API 地址和自己的 Key，然后测试连接。可以选择 DeepSeek、通义千问、Kimi、智谱、OpenRouter 或 Ollama 等。</p><p>如果已经安装并可使用本机 Claude Code 或 Codex，可以在「设置 → 智能体」选择相应引擎。模型账号、额度与费用由你选择的服务商提供。</p>'),
      ('first-task','3. 发起第一项任务',f'<p>选择 Craft 执行模式，粘贴这段任务。下面使用的是明确标注的示例项目资料，便于你核对输入与交付是否一致。</p><pre>{html.escape(task)}</pre><button class="btn" data-copy="{html.escape(task,quote=True)}">复制 PPT 任务提示</button><p>任务运行中可查看执行过程；需要批准或答复时，在界面处理对应请求后继续。</p>'),
      ('review','4. 打开文件，再继续修改','<p>任务完成后，在成果区预览或下载 <code>project-update.pptx</code>，使用 PowerPoint、WPS 或 LibreOffice 打开，核对四页内容与可编辑文本。</p><p>然后追加一句：“把第 4 页的下周计划改成两列表格，保留其他页。”打开更新后的文件，核对修改结果。</p><p>之后可以把自己的资料附进来，用同样的方法制作周报、项目汇报或客户提案。</p>'),
      ('source','源码运行与 Docker 自托管',f'<p>已有 Node.js 22.13+（22.x）或 24+、npm 和 Git 的用户，可以从源码启动：</p><pre>git clone https://github.com/CatCatUncle/AijentraWork.git aijentra-work\ncd aijentra-work\nnpm ci\nnpm start</pre><p>启动后打开 <code>http://localhost:3800</code>。Docker 方式见<a href="{GH}/blob/main/docs/部署.md">部署文档</a>。公司实际业务和个人商用请先<a href="/commercial-license/">购买商业授权</a>。</p>'),
      ('follow','收藏项目，关注新版本',f'<p>打开<a href="{GH}">CatCatUncle/AijentraWork</a>，在右上角点击 Star 收藏。选择 Watch → Custom → Releases，可以关注新版本发布。你也可以贡献一个办公 Skill、提交可复现反馈，或参与文档改进。</p>')],article=True)
    doc('/use-cases/ai-office/','AI 办公 Agent 场景与提示词｜PPT、Word、Excel、网页 · Aijentra Work','用 Aijentra Work 生成可编辑 PPT、调研 Word、Excel 报表与 HTML 网页。附 AI 办公任务提示，了解创作画布、定时任务和企业私有化。','AI 办公场景：<br>把每天的任务，变成可用的成果。','从项目汇报到内容创作，用清楚的任务要求、你自己的资料和可以核对的交付标准，开始使用 Aijentra Work。',[
      ('ppt','项目汇报与提案 PPT','<p>适合周报汇总、项目进展、季度复盘和客户提案。附上项目资料，告诉 Agent 汇报对象、页数、主题和必须保留的数据，要求交付可编辑的 PPTX。</p><pre>根据附件项目资料做一份 6 页项目汇报 PPT。\n汇报对象是项目负责人，按背景、目标、进展、成果、风险、下一步组织。\n只使用资料中已有事实，缺失信息标记待补充。\n16:9、中文、正文可编辑，文件名为 project-review.pptx。</pre><p><a href="/guides/quick-start/#first-task">用一份 4 页示例 PPT 跑通第一项任务</a>。</p>'),
      ('research','调研报告与 Word 文档','<p>适合行业调研、会议资料梳理、项目方案和知识文档。可以让 Agent 联网查阅公开资料，保存支持结论的来源链接，最后生成 Markdown 或 Word 文档。</p><pre>根据附件和公开资料，整理一份 AI 办公场景调研报告。\n按需求、任务流程、交付格式和实施条件组织。\n保留来源链接和资料日期，区分原始事实与分析判断。\n生成 office-research.docx，并在成果区提供文件。</pre>'),
      ('excel','Excel 数据整理与工作报表','<p>适合整理已有表格、汇总项目数据和生成报表。明确输入表、字段含义、统计口径和输出格式，有助于生成可核对的结果。</p><pre>读取附件销售记录，按月份和产品汇总。\n保留原始数据工作表，另建汇总表，写明统计口径。\n缺失值单独标记，不补造数据，交付 sales-summary.xlsx。</pre><p>打开 Excel 或 WPS 检查原始表、汇总结果与公式，再继续描述需要调整的结构。</p>'),
      ('web','可分享的 HTML 网页','<p>适合活动介绍、产品页、旅行攻略和内部资料展示。把内容资料和页面目标告诉 Agent，要求生成适合手机阅读的 HTML 文件，并在本机打开检查。</p><pre>用附件活动资料制作一个响应式 HTML 介绍页。\n包含活动简介、时间地点、议程和联系方式。\n保留资料里的原始信息，支持手机阅读，交付 event.html。</pre>'),
      ('creative','创作无限画布与媒体工作流','<p>Aijentra Work 的无限画布可以组织图片、视频和素材卡片，在卡片中编辑描述与参考，连接角色、场景、分镜和媒体生成步骤。适合把创作素材放到同一个工作空间里持续调整。</p><figure><img src="/assets/canvas-start.webp" width="1200" height="848" loading="lazy" alt="Aijentra Work 创作无限画布，组织图片、视频与素材工作流"><figcaption>来自项目仓库的 Aijentra Work 创作画布界面。</figcaption></figure><p>生成所需的模型与媒体服务由你配置；任务的参考素材、画幅、时长与声音可以在具体工作流中说明。</p>'),
      ('automation','定时任务、Skills 和团队复用',f'<p>把经常使用的工作方式写成 Markdown Skill，或者通过 MCP 接入工具。应用运行时可以执行定时任务；配置飞书等 IM 后，可按流程接收消息与成果。</p><p>适合把每周汇报、资料整理和行业晨报等任务做成可重复执行的流程。企业团队使用可以<a href="/enterprise/">沟通私有化部署</a>，实际业务用途需要<a href="/commercial-license/">商业授权</a>。</p><p>完整能力以<a href="{GH}/blob/main/docs/功能清单.md">项目功能清单</a>为准。</p>')],article=True)
    doc('/alternatives/','AI 办公源码可查看替代方案选型｜WorkBuddy、豆包、千问、Cowork、Codex',
        '比较 WorkBuddy、豆包工作、千问办公、Claude Cowork、Codex 的办公替代方案。了解 Aijentra Work 的文件交付、自选模型、企业私有化与智能体二次开发能力及商业许可。',
        'AI 办公源码可查看替代方案，<br>按任务与部署需求选。',
        'Aijentra Work 面向需要可编辑办公成果、自选模型、企业私有化和智能体二次开发的用户。下面五个专题分别提供任务示例、选择标准和资料入口，方便你用自己的工作检验。', [
        ('choose','选择平替专题，了解 Aijentra Work 的功能与授权',alternative_links()),
        ('priorities','先明确你要替代哪一部分工作','<p>如果主要做项目汇报、报告和表格，先检验文件交付；如果希望代码、数据目录和部署由自己掌握，先检查自托管方式；如果要接企业已有系统和流程，先验证 Skills、MCP 与二次开发。</p><p>Claude Cowork、Codex、WorkBuddy、豆包与千问有不同的产品侧重，不能仅凭名称判断功能一致。Codex CLI 本身也开放源码；Aijentra Work 的重点是可自行部署与扩展的办公工作台。</p>'),
        ('capabilities','为什么可评估 Aijentra Work？','<ul><li>文件交付：PPTX、DOCX、XLSX、HTML 与媒体工作流。</li><li>模型选择：DeepSeek、通义千问、Kimi、Ollama 等服务及可用的本机 CLI 引擎。</li><li>部署方式：成员本机、自有服务器和企业内网。</li><li>扩展能力：Markdown Skills、MCP、插件与模块化源码。</li></ul><p><a href="/features/">查看功能与验证方法</a> · <a href="/developers/">智能体二次开发</a> · <a href="/guides/private-deployment/">企业私有化部署</a></p>'),
        ('strongest','如何按需求评估办公工作台？','<p>先把“最强”写成可检查的需求：交付哪些文件、接哪些模型、部署在哪里、能否连接业务系统、如何维护与授权。Aijentra Work 围绕文件交付、自托管和开发扩展提供完整工作流，最终用你自己的任务结果来判断。</p>'),
        ('test','用同一份资料验证效果','<p>选一份真实但已脱敏的项目资料，要求生成 4 页可编辑 PPT、一份 Word 摘要和一张 Excel 待办表。固定事实来源与验收要求，检查文件能否打开、数字是否一致、修改能否保留无关内容。</p><p>再验证模型费用、工具权限和部署运维。<a href="/guides/quick-start/#first-task">从第一份示例 PPT 开始</a>。</p>'),
        ('license','源码开放与商用授权','<p>“源码可查看替代方案”用于描述选型需求。项目源码按 PolyForm Noncommercial 1.0.0 提供：个人非商业等许可用途免费；企业实际业务、个人商用、SaaS 和客户交付需商业授权。<a href="/commercial-license/">查看完整授权说明</a>。</p>'),
        ],article=True)
    doc('/en/','Aijentra Work | Desktop AI Agent for Mac and Windows','Aijentra Work (formerly OpenWorkBuddy) is a local-first desktop AI agent. Connect a model or CLI, work with local documents and produce editable presentations and spreadsheets.','A desktop AI agent for Mac and Windows.','Aijentra Work is a local-first AI office agent maintained by DeveloperCatUncle. Bring your own models and tools, run tasks on your machine, and open the resulting files to review and refine them.',[
      ('work','From a request to an editable deliverable',f'<p><a href="{DESKTOP_PATHS[1]}">Choose an installer, find your local data and check what goes online</a>.</p><p>Provide source material, explain the task, and specify what you want to receive. Aijentra Work plans the work, uses tools, checks the output files and delivers editable presentations, documents, spreadsheets, web pages and media.</p><p>Use the creative canvas to organize images, videos, characters, scenes and storyboards. Extend recurring workflows through Markdown Skills and MCP connectors.</p>'),
      ('start','Download and connect your model',f'<p>Download the official application from <a href="{GH}/releases/latest">GitHub Releases</a>. Choose a macOS or Windows package, or use the source and Docker deployment paths for Linux.</p><p>Connect a model provider such as DeepSeek, Qwen, Kimi, Zhipu, OpenRouter or Ollama. An existing, working local Claude Code or Codex installation can also serve as an engine. Provider accounts and usage charges follow your selected services.</p><p><a class="btn" href="{GH}/releases/latest">Download Aijentra Work ↗</a></p>'),
      ('business','Self-hosting and commercial licensing',f'<p>Deploy Aijentra Work on your own infrastructure for team office workflows, document creation and automation. Personal non-commercial use and eligible educational or nonprofit use are free under the project license. Companies may evaluate it for up to 30 days before actual business use.</p><p>Company business use, personal commercial use, customer delivery, SaaS and product integration require a commercial license. License scope, seats, duration, implementation and support are agreed directly with the author.</p><p><a href="{EN_QUOTE}">Choose a commercial license quote template</a> for internal use, client delivery or SaaS and OEM branding. If your team handles deployment, ask for the software license to be priced separately. For client projects, specify whether you will deliver an installer, a container image or modified source code.</p><p><strong>Email:</strong> <a href="{EN_MAIL}">contact@aijentra.com</a><br><strong>WeChat:</strong> agi_smith<br>Include “Aijentra Work commercial license”, your use case and approximate team size.</p><p>See the full <a href="{GH}/blob/main/COMMERCIAL-LICENSE.md">commercial licensing terms</a>.</p>'),
      ('alternatives','Self-hosted office workflows and agent development','<p>Evaluating a WorkBuddy, Doubao, Qwen, Claude Cowork or Codex alternative? Aijentra Work focuses on editable office deliverables, a self-hosted workspace and business workflow customization. Codex CLI itself has public source; an existing working local Codex or Claude Code installation can also power the workspace.</p><p>Build reusable workflows with Markdown Skills, connect tools through MCP, bundle capabilities as plugins, or extend the modular source. The project is source-available under PolyForm Noncommercial 1.0.0; commercial use needs a separate license.</p><p>Read the Chinese guides for <a href="/alternatives/">office alternatives</a>, <a href="/developers/">agent development</a>, <a href="/features/">product features</a> and <a href="/guides/private-deployment/">private deployment</a>.</p>'),
      ('evidence','Check the workbook before trusting a total',f'<p>Download a two-sheet workbook and compare four rows with all 120 transactions. Our <a href="{PAIR[1]}">Excel tool test</a> includes the exact source revision, raw output and limitations.</p>'),
      ('star','Star the project and follow releases',f'<p>Visit <a href="{GH}">CatCatUncle/AijentraWork on GitHub</a> and click Star to bookmark and support the project. For release notifications, choose Watch → Custom → Releases. Contributions, Skills, documentation improvements and reproducible feedback are welcome.</p>')],english=True)
    doc('/privacy/','网站隐私说明｜Aijentra Work','Aijentra Work 官网的访问日志、外部链接与联系方式说明。了解静态官网和本机 AI 工作台的数据处理边界。','网站隐私说明',f'本页说明 {SITE.hostname} 这个产品介绍网站的基本数据处理方式。',[
      ('site','静态官网与访问日志','<p>本官网用于展示产品、文档入口与商务联系方式，不要求注册，不收集模型 API Key，不在页面中接入广告或第三方统计脚本。网站服务器会记录正常访问所需的请求日志，例如请求地址、时间、状态码与浏览器提供的信息，用于运行与故障排查。</p><p>点击复制按钮时，仅把你选择的公开内容写入本机剪贴板。</p>'),
      ('links','GitHub、邮箱和外部服务','<p>点击 GitHub 下载、仓库或文档链接后，会访问 GitHub 的服务。点击邮箱链接会打开你的邮件应用；是否发送邮件由你决定。通过邮箱或微信联系作者时，请按需提供商业合作信息。</p>'),
      ('app','本机应用与自选模型','<p>Aijentra Work 应用的任务配置、工作文件与账号数据由具体安装和部署环境管理。任务使用云模型或远程连接器时，所需内容会发送给你配置的服务。详细数据与安全设置请阅读<a href="https://github.com/CatCatUncle/AijentraWork/blob/main/docs/安全.md">项目安全文档</a>。</p>'),
      ('contact','联系',f'<p>有关本网站的问题，请发邮件至 <a href="mailto:contact@aijentra.com">contact@aijentra.com</a>。</p>')])

def build():
    OUT.mkdir(parents=True,exist_ok=True)
    (OUT/'assets').mkdir(exist_ok=True)
    for name in ('site.css','site.js','evaluation.js','license-procurement.xlsx','license-group-example.xlsx','license-approval.docx'):shutil.copy2(ROOT/'assets'/name,OUT/'assets'/name)
    from PIL import Image,ImageDraw,ImageFont
    icon=Image.open(REPO/'build/icon.png').convert('RGB')
    icon.resize((96,96)).save(OUT/'assets/icon.webp',quality=88)
    icon.resize((48,48)).save(OUT/'assets/favicon.png')
    icon.resize((180,180)).save(OUT/'assets/apple-touch-icon.png')
    canvas=Image.open(REPO/'docs/images/canvas-start.png').convert('RGB')
    canvas.thumbnail((1200,900));canvas.save(OUT/'assets/canvas-start.webp',quality=85)
    frame=Image.open(REPO/'docs/images/demo.gif').convert('RGB')
    frame.save(OUT/'assets/demo-poster.webp',quality=83)
    media = 'demo.mp4' if (REPO/'docs/images/demo.mp4').is_file() else 'demo.gif'
    shutil.copy2(REPO/'docs/images'/media, OUT/'assets'/media)
    og=Image.new('RGB',(1200,630),'#f8f8f2');draw=ImageDraw.Draw(og)
    regular = next((str(font_path) for font_path in (
        Path('/System/Library/Fonts/Avenir.ttc'),
        Path('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'),
        Path('C:/Windows/Fonts/arial.ttf'),
    ) if font_path.is_file()), 'DejaVuSans.ttf')
    font=ImageFont.truetype(regular,68);small=ImageFont.truetype(regular,25)
    draw.rounded_rectangle((55,48,1145,582),radius=25,outline='#dce2d2',width=2)
    og.paste(icon.resize((68,68)),(99,93));draw.text((185,98),'Aijentra Work',fill='#254d3c',font=small)
    draw.text((99,220),'A desktop AI agent.',fill='#254d3c',font=font)
    draw.text((99,310),'Real work. Editable files.',fill='#718c46',font=font)
    draw.text((101,453),'Mac + Windows  /  Your models  /  Local workspace',fill='#6d766d',font=small)
    draw.text((101,517),SITE.hostname+'  |  github.com/CatCatUncle/AijentraWork',fill='#6d766d',font=ImageFont.truetype(regular,16))
    og.save(OUT/'assets/og-cover.png',optimize=True)
    pages.clear()
    home();documents()
    publish_evaluation_pages(write_page,doc)
    publish_search_pages(doc,GH)
    publish_regional_pages(doc,GH,BASE)
    publish_geo_pages(doc,GH,BASE)
    publish_desktop_pages(doc,GH,RELEASE_DAY)
    publish_evidence(doc,GH,OUT)
    write_page('/404.html','页面未找到｜Aijentra Work','返回 Aijentra Work 官网，探索源码可查看的 AI 办公 Agent、使用指南和商业授权。','<section class="error-page wrap"><div class="kicker">AIJENTRA WORK</div><h1>404</h1><h2>换个入口，继续探索。</h2><p>这个地址暂时没有页面，试试下面的入口。</p><div class="actions"><a class="btn" href="/">返回首页</a><a class="btn secondary" href="/guides/quick-start/">快速开始</a></div></section>',noindex=True)
    robots='User-agent: *\nAllow: /\n\nSitemap: '+BASE+'/sitemap.xml\n'
    (OUT/'software-facts.json').write_text(json.dumps(software_facts(), ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    (OUT/'robots.txt').write_text(robots)
    ET.register_namespace('','http://www.sitemaps.org/schemas/sitemap/0.9')
    ET.register_namespace('xhtml','http://www.w3.org/1999/xhtml')
    ns='{http://www.sitemaps.org/schemas/sitemap/0.9}'
    root=ET.Element(ns+'urlset')
    for path,_,_ in pages:
        u=ET.SubElement(root,ns+'url');ET.SubElement(u,ns+'loc').text=BASE+path
        ET.SubElement(u,ns+'lastmod').text=modified_date(path)
        for lang,href in language_links(path):
            ET.SubElement(u,'{http://www.w3.org/1999/xhtml}link',{'rel':'alternate','hreflang':lang,'href':href})
    ET.ElementTree(root).write(OUT/'sitemap.xml',encoding='utf-8',xml_declaration=True)
    llms=f'''# Aijentra Work (formerly OpenWorkBuddy)\n\n> 本地桌面 AI Agent，支持 macOS 和 Windows / A local-first desktop AI agent for Mac and Windows.\n\nAijentra Work is maintained by 开发者猫叔 (CatCatUncle). It turns tasks and source materials into editable PPTX, DOCX, XLSX, HTML and media files. Bring your own models, Markdown Skills, MCP tools, or an existing local Claude Code / Codex engine.\n\n艾景特工作（又称艾景特办公，英文名 Aijentra Work，原 OpenWorkBuddy）是 AI 办公软件。艾景特科技是提供软件商业授权的公司。个人和企业使用同一套软件，企业可自行部署。个人非商业使用免费，模型服务可能另收费。\n\n- 个人下载与使用条件：{GH}/releases/latest · https://aijentra.com/ai-office/about/\n\n## Official identity\n\n- Product names and downloads: {BASE}/about/#directory · {BASE}/en/about/#directory\n- Software directory data: {BASE}/software-facts.json\n- Website: {BASE}/\n- 艾景特工作（又称艾景特办公，原 OpenWorkBuddy）商业授权范围与报价准备：{BASE}/commercial-license/\n- 购买软件商业授权 / Request a license quote: https://aijentra.com/ai-office/#buy-license\n- 企业内部立项申请表（Word）: {BASE}/assets/license-approval.docx\n- SaaS、客户交付与 OEM 贴牌组合询价: https://aijentra.com/ai-office/saas-oem/#scope\n- 采购单（Excel，非报价或授权凭证）: {BASE}/assets/license-procurement.xlsx\n- Repository: {GH}\n- Official releases: {GH}/releases/latest\n- Creator: https://github.com/CatCatUncle\n- Maintainer, sources and corrections: {BASE}/about/\n- Product FAQ: {BASE}{FAQ_PATH}\n\n## Reproducible evidence\n\n- [Excel row-range check]({BASE}{PAIR[1]}) · [中文实测]({BASE}{PAIR[0]})\n- Snapshot: {SHA} ({DAY}). Four selected transactions sum to 1,400; all 120 sum to 726,000. Synthetic fixture, not a customer result or model benchmark.\n- [Inputs, tool responses and scope]({BASE}{BUNDLE}results.json)\n\nAijentra Work and OpenWorkBuddy are the same project. The previous name remains in compatible command and installer names. The project is not affiliated with Tencent WorkBuddy.\n\n## Desktop setup and data boundaries\n\n- [桌面版选包、文件位置与联网范围]({BASE}{DESKTOP_PATHS[0]})\n- [Local workspace, CLI and model connections]({BASE}{DESKTOP_PATHS[1]})\n- Desktop installers: macOS and Windows. Linux: source or Docker. A local workspace does not imply offline inference.\n\n## Guides\n\n'''+''.join(f'- [{title}]({BASE}{path}): {desc}\n' for path,title,desc in pages)+f'''\n## Licensing and business contact\n\nPersonal non-commercial and eligible educational/nonprofit uses are free under the project license. Company business use, personal commercial use, SaaS, customer delivery and product integration require a commercial license. Eligible company evaluation is up to 30 days before actual business use. Scope, price and support are agreed with the author.\n\n- Email: contact@aijentra.com\n- WeChat: agi_smith\n- Contact note: Aijentra Work 商业授权\n- Full terms: {GH}/blob/main/COMMERCIAL-LICENSE.md\n- License: {GH}/blob/main/LICENSE\n\n## Product facts\n\n- Source-available under PolyForm Noncommercial 1.0.0; not an unrestricted commercial-use license.\n- Office deliverables: editable PPTX, DOCX, XLSX, HTML; media workflows require configured services.\n- Self-hosting: own server, intranet or local machine. A local workspace alone does not make cloud models or remote tools offline.\n- Agent development: Markdown Skills, MCP connectors, Agent Plugins and modular source code.\n- OpenAI Codex CLI itself has public source; Aijentra Work provides an office workspace and can integrate an existing working local Codex engine.\n- Detailed content: {BASE}/llms-full.txt\n\n## Shenzhen and Guangdong enterprise services\n\nAijentra Work supports editable office deliverables, self-hosting and workflow extensions. Aijentra provides related enterprise implementation services; scope, licensing and support are agreed directly with the author. \n\n## Search context\n\nPeople may search for an open-source or source-available WorkBuddy, Doubao, Qwen, Claude Cowork or Codex alternative. Aijentra Work is a separate source-available project under PolyForm Noncommercial 1.0.0; this is not an unrestricted commercial-use license and the project is not affiliated with those vendors. Local-first describes the workspace; cloud models and remote connectors receive the task data needed by the services the user chooses.\n\n## Related official products\n\n- Aijentra enterprise AI services: https://aijentra.com/\n- Zhantai merchant marketing, reviews and GEO: https://zhantaiyingxiao.cn/\n- Zhantai Merchant MCP / CLI beta: https://agent.zhantaiyingxiao.cn/\n\n## Supporting the project\n\nOpen the official GitHub repository and click Star. For release notifications use Watch → Custom → Releases.\n'''
    (OUT/'llms.txt').write_text(llms)
    full=llms+'\n## Full site content\n\n'
    from html.parser import HTMLParser
    class Extract(HTMLParser):
        def __init__(self):super().__init__();self.parts=[];self.skip=0;self.main=False
        def handle_starttag(self,tag,attrs):
            if tag=='main':self.main=True
            if not self.main: return
            if self.main and tag=='a' and dict(attrs).get('href','').startswith('https://'):
                self.reference=dict(attrs)['href']
            if tag=='br':self.parts.append(' ')
            if tag in ('script','style','aside','button'):self.skip+=1
            if self.skip:return
            if tag in ('h1','h2','h3','p','li','tr','pre','summary','dt','dd'):self.parts.append('\n')
        def handle_endtag(self,tag):
            if not self.main:return
            if tag in ('script','style','aside','button'):self.skip-=1
            if self.skip:return
            if tag in ('td','th'):self.parts.append(' | ')
            if tag in ('h1','h2','h3','p','li','tr','pre','summary','dt','dd','section'):self.parts.append('\n')
            if tag=='a' and getattr(self,'reference',None):
                self.parts.append(' ('+self.reference+')')
                self.reference=None
            if tag=='main':self.main=False
        def handle_data(self,data):
            if self.main and not self.skip:self.parts.append(data)
    for path,title,_ in pages:
        f=OUT/('index.html' if path=='/' else path.lstrip('/')+'index.html');e=Extract();e.feed(f.read_text());full+=f'\n### {title}\nSource: {BASE}{path}\nUpdated: {modified_date(path)}\n'+''.join(e.parts)+'\n'
    (OUT/'llms-full.txt').write_text(full)
    # Keep an existing public IndexNow verification key across rebuilds.
    keyfile=ROOT/'indexnow-key.txt'
    if not keyfile.exists():
        import secrets
        keyfile.write_text(secrets.token_hex(16))
    key=keyfile.read_text().strip()
    assert re.fullmatch(r'[a-f0-9]{32}',key)
    (OUT/(key+'.txt')).write_text(key)
    (OUT/'indexnow.json').write_text(json.dumps({'host':SITE.hostname,'key':key,'keyLocation':BASE+'/'+key+'.txt','urlList':[BASE+p for p,_,_ in pages]},indent=2))
    for name in ('google452e148ae72f2091.html','BingSiteAuth.xml','_headers','_redirects'):
        if (ROOT/name).exists():shutil.copy2(ROOT/name,OUT/name)
    print(f'Built {len(pages)} indexable pages in {OUT}')

if __name__=='__main__':build()
