#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 开发者猫叔 (DeveloperCatUncle)
/**
 * 「XX 替代 / XX alternative」落地页生成器 —— 给 GitHub Pages（docs/）出静态页。
 *
 *   node scripts/build-alternatives.js
 *
 * 产出：docs/alternatives/<slug>/index.html（英文）、docs/zh/alternatives/<slug>/index.html（中文）、
 *       两边各一个汇总页、docs/sitemap.xml、docs/robots.txt；同步首页和指南的标记区。
 *
 * 写法的规矩：
 * - 只说我们自己的事实（仓库里查得到的），不给别家下判断、不编别家的价格和功能；
 *   每页都有一段「这种情况还是用它」，老实讲它更合适的时候。
 * - 数字（技能/工具/连接器个数）读 docs/stats.json，不手写。
 * - 页面里不放任何本机路径、账号、Key。
 */
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const DOCS = path.join(ROOT, "docs");
const repo = require("../package.json").repository.url;
const REPO = repo.replace(/\.git$/, "");
const PRODUCT_URL = "https://aijentra.com/ai-office/";
const SITE = "https://catcatuncle.github.io/" + REPO.split("/").pop() + "/";
const stats = JSON.parse(fs.readFileSync(path.join(DOCS, "stats.json"), "utf8"));

// ── 共有的事实（两种语言）─────────────────────────────────────────────
const FACTS = {
  en: [
    ["Real files on your disk", "PPTX, DOCX, XLSX and HTML are written to your own folder. If the agent claims a file it didn't write, the run is stopped and redone."],
    ["Bring your own model", "DeepSeek, Qwen (DashScope), Doubao (Volcengine Ark), GLM, Kimi, OpenAI, Claude, OpenRouter or a local Ollama model — switch in the settings, per task."],
    ["Runs on your machine", "The workspace runs locally or on your server. Cloud models and remote tools receive the data needed for a task."],
    ["Uses Claude Code or Codex as an engine", "Already have the Claude Code or Codex CLI installed? Pick it as the engine and check the provider’s usage limits."],
    ["Skills are Markdown files", `${stats.skills} built-in skills, ${stats.tools} tools, ${stats.connectors} connectors, MCP. Adding a skill means dropping a skill.md into a folder — no rebuild.`],
    ["Desktop, web and command line", "An Electron app, a browser UI and an `openworkbuddy` CLI share the same sessions. Scheduled tasks and chat bots (Feishu, QQ, WeChat; DingTalk, Telegram and Slack through a webhook) can drive it too."],
  ],
  zh: [
    ["文件是真落盘的", "PPT、Word、Excel、网页直接写进你自己的文件夹。说写了文件却不在盘上，当场拦下重做。"],
    ["模型自己选", "DeepSeek、通义千问（百炼）、豆包（火山方舟）、智谱、Kimi、OpenAI、Claude、OpenRouter、本机 Ollama，设置里点一下就换，每个任务都能单独选。"],
    ["跑在你自己电脑上", "工作区可以放在本机或自己的服务器。使用云模型或远程工具时，任务需要的数据会发送给相应服务。"],
    ["能拿 Claude Code / Codex 当发动机", "本机装了 Claude Code 或 Codex 命令行的，可将它选为引擎，额度和费用以服务商为准。"],
    ["技能就是 Markdown 文件", `自带 ${stats.skills} 个技能、${stats.tools} 个工具、${stats.connectors} 个连接器，支持 MCP。加能力 = 丢一个 skill.md，不改代码不重启。`],
    ["桌面、网页、命令行都能用", "Electron 桌面端、浏览器界面、`openworkbuddy` 命令行共用同一批会话；定时任务和飞书、QQ、微信机器人（钉钉、Telegram、Slack 走通用 Webhook）也能指挥它。"],
  ],
};

// ── 每一页 ─────────────────────────────────────────────────────────
// who: 对方是什么（只写公开的、中性的定位）；why: 为什么有人会找替代；stay: 什么时候还是用它；fit: 我们这边对应的做法
const PAGES = [
  {
    slug: "claude-cowork",
    en: {
      name: "Claude Cowork",
      title: "Claude Cowork alternative for local files | Aijentra Work",
      desc: "Aijentra Work is a source-available, local-first alternative to Claude Cowork: a desktop AI agent that turns a request into real PPTX, DOCX, XLSX and HTML files, with DeepSeek, Qwen, Claude or a local model.",
      who: "Claude Cowork is Anthropic's agent for knowledge work inside the Claude desktop app.",
      why: "People look for an alternative when they want to choose the model themselves, keep everything on their own machine or server, read the source, or pay per token instead of per seat.",
      fit: "Aijentra Work covers the same loop — plan, act on files, check the result — and can even run Claude Code as its engine if you already use Claude.",
      stay: "You want Anthropic's hosted product, their integrations and support, and you're happy with Claude as the only model.",
    },
    zh: {
      name: "Claude Cowork",
      title: "Claude Cowork 替代方案：本地文件和模型选择｜Aijentra Work",
      desc: "Aijentra Work 是 Claude Cowork 的替代方案：本机优先的 AI 办公助理，一句话交出能打开的 PPT、Word、Excel、网页，DeepSeek、通义、Claude、本地模型都能用。",
      who: "Claude Cowork 是 Anthropic 在 Claude 桌面端里做的办公 agent。",
      why: "想自己挑模型、东西都留在自己电脑或服务器上、能看源码、按 token 付费而不是按席位付费的人，会来找替代。",
      fit: "Aijentra Work 走的是同一套流程：规划、动手改文件、自己验收；本来就用 Claude 的，还能直接拿 Claude Code 当发动机。",
      stay: "你要的是 Anthropic 官方托管的产品、官方的集成和支持，而且只用 Claude 一个模型就够了。",
    },
  },
  {
    slug: "codex",
    en: {
      name: "Codex",
      title: "Codex CLI for office documents | Aijentra Work",
      desc: "Like Codex, but for documents: Aijentra Work is a source-available agent that plans and verifies real PPTX, DOCX, XLSX and HTML files on your machine — and can drive the Codex CLI as its engine.",
      who: "Codex is OpenAI's coding agent, available as a CLI, an IDE extension and a cloud service.",
      why: "Codex is built for code. People who want the same agent loop for reports, slides, spreadsheets and research — with any model — look for something shaped like Codex but for office work.",
      fit: "Aijentra Work brings the agent loop (plan, tools, approvals, resume, AGENTS.md) to office files, and can hand the heavy lifting to your installed Codex CLI.",
      stay: "Your work is mainly writing and reviewing code in a repository — Codex is made for that.",
    },
    zh: {
      name: "Codex",
      title: "用 Codex CLI 处理办公文件｜Aijentra Work",
      desc: "像 Codex，但干的是办公的活：Aijentra Work 是本地桌面 AI 助理，在你电脑上规划、生成并验收 PPT、Word、Excel、网页，还能直接拿本机的 Codex 命令行当发动机。",
      who: "Codex 是 OpenAI 的写代码 agent，有命令行、IDE 插件和云端三种用法。",
      why: "Codex 是为写代码做的。想把同一套 agent 流程用在报告、PPT、表格、调研上，而且模型自己挑的人，会找一个「办公版 Codex」。",
      fit: "Aijentra Work 把规划、工具、审批、续接、AGENTS.md 这套搬到了办公文件上，重活还能交给你本机装好的 Codex 命令行。",
      stay: "你主要是在仓库里写代码、审代码——那正是 Codex 的本行。",
    },
  },
  {
    slug: "doubao",
    en: {
      name: "Doubao",
      title: "Use Doubao models for editable documents | Aijentra Work",
      desc: "Aijentra Work is a source-available alternative to Doubao's AI office features: a local agent that writes real PPT, Word and Excel files — and can use Doubao models through Volcengine Ark.",
      who: "Doubao is ByteDance's AI assistant, with writing, slides and document features in its apps.",
      why: "People look for an alternative when they want files written straight into their own folders, one tool that works with several models, or something they can run on their own server.",
      fit: "Aijentra Work can still use Doubao models: add your Volcengine Ark key and pick Doubao, or switch to DeepSeek or Qwen for a given task.",
      stay: "You mainly chat and write inside the Doubao app and don't need an agent working on local files.",
    },
    zh: {
      name: "豆包",
      title: "用豆包模型生成可编辑文档｜Aijentra Work",
      desc: "Aijentra Work 是豆包 AI 办公的替代方案：本机运行的办公 agent，直接生成 PPT、Word、Excel 文件，通过火山方舟照样能用豆包模型。",
      who: "豆包是字节跳动的 AI 助手，App 里有写作、PPT、文档这些办公功能。",
      why: "想让文件直接落进自己的文件夹、一个工具里换着用几家模型、或者放到自己服务器上跑的人，会找替代。",
      fit: "在 Aijentra Work 里照样能用豆包：填上火山方舟的 Key 选豆包模型就行；某个任务想换 DeepSeek、通义也是点一下。",
      stay: "你主要是在豆包 App 里聊天、写东西，用不着一个在本机动文件的 agent。",
    },
  },
  {
    slug: "qwen",
    en: {
      name: "Qwen",
      title: "Qwen for office work: DashScope or Ollama | Aijentra Work",
      desc: "Aijentra Work is a source-available alternative to the Qwen app's office features: a local-first agent that writes real files and can run Qwen models through DashScope or Ollama.",
      who: "Qwen (Tongyi Qianwen) is Alibaba's model family and AI assistant app, which includes office features such as slides and documents.",
      why: "People look for an alternative when they want an agent that works on their own files, mixes Qwen with other models, or runs fully offline.",
      fit: "Aijentra Work runs Qwen through Alibaba Cloud DashScope (Bailian), or a local Qwen model through Ollama, next to DeepSeek, Doubao and the rest.",
      stay: "You want Alibaba's hosted app experience and don't need local files or other models.",
    },
    zh: {
      name: "千问",
      title: "千问办公：百炼 API 与本机 Ollama 怎么选｜Aijentra Work",
      desc: "Aijentra Work 是千问 AI 办公的替代方案：本机优先的办公 agent，直接生成文件，通义千问可以走百炼接口，也可以用 Ollama 在本机跑。",
      who: "千问是阿里的通义大模型和 AI 助手 App，里面有 PPT、文档这些办公功能。",
      why: "想要一个直接动自己文件的 agent、把通义和别家模型混着用、或者完全断网跑的人，会找替代。",
      fit: "Aijentra Work 里通义千问走阿里云百炼接口，或者用 Ollama 在本机跑 Qwen，跟 DeepSeek、豆包这些并排可选。",
      stay: "你要的是阿里官方的 App 体验，用不着本机文件，也不需要别家模型。",
    },
  },
  {
    slug: "deepseek-agent",
    en: {
      name: "DeepSeek",
      title: "DeepSeek desktop agent for office files | Aijentra Work",
      desc: "Looking for a harness to run DeepSeek as an agent? Aijentra Work is a source-available, local-first agent with tools, skills, approvals and file checks — paste a DeepSeek API key and it works.",
      who: "DeepSeek makes the DeepSeek models and offers them through an OpenAI-compatible API.",
      why: "A model alone doesn't open files, run commands or check its own work. People look for a harness — the agent loop, tools and safety around the model — that works well with DeepSeek.",
      fit: "Aijentra Work is that harness: DeepSeek is a one-click preset, prompts are laid out so DeepSeek's context cache hits, and every tool call goes through the same approvals and file checks.",
      stay: "You only need chat, or you're building your own agent from scratch on the raw API.",
    },
    zh: {
      name: "DeepSeek",
      title: "DeepSeek 桌面 Agent：文件交付与工具审批｜Aijentra Work",
      desc: "想让 DeepSeek 当 agent 干活？Aijentra Work 是本机优先的 agent 外壳：工具、技能、审批、文件验收都有，填上 DeepSeek 的 Key 就能用。",
      who: "DeepSeek 做的是 DeepSeek 系列模型，通过 OpenAI 兼容接口对外提供。",
      why: "光有模型不会自己开文件、跑命令、检查自己干得对不对。大家要找的是一套 harness：模型外面那层 agent 循环、工具和安全。",
      fit: "Aijentra Work 就是这层：DeepSeek 是一键预设，提示词的排法让 DeepSeek 的上下文缓存能命中，每一次工具调用都走同一套审批和文件验收。",
      stay: "你只需要聊天，或者打算直接对着接口从头搭自己的 agent。",
    },
  },
];

// ── 模板 ─────────────────────────────────────────────────────────
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const code = (s) => esc(s).replace(/`([^`]+)`/g, "<code>$1</code>");
const urlOf = (lang, slug) => SITE + (lang === "zh" ? "zh/" : "") + "alternatives/" + (slug ? slug + "/" : "");

const UI = {
  en: {
    kicker: "Desktop agent guide", facts: "What you get with Aijentra Work", who: "The short version", stay: "When to stay with",
    start: "Set up your first task", startText: "Download the installer, or clone the repo and run `npm ci && npm start`. Add one model key in the setup wizard and ask for your first file.",
    download: "Download", star: "⭐ Star on GitHub", others: "Other comparisons", hub: "Aijentra Work alternatives",
    hubTitle: "Aijentra Work vs Claude Cowork, Codex, Doubao, Qwen and DeepSeek",
    hubDesc: "How Aijentra Work, a source-available local-first AI office agent, compares with Claude Cowork, Codex, Doubao, Qwen and DeepSeek — and when each one is the better fit.",
    hubLead: "Honest comparisons: what Aijentra Work does, and when the other product is the better choice.",
    note: "Aijentra Work is an independent source-available project. It is not affiliated with or endorsed by Anthropic, OpenAI, ByteDance, Alibaba or DeepSeek; product names belong to their owners.",
    other: "中文", home: "Home",
  },
  zh: {
    kicker: "替代方案", facts: "用 Aijentra Work 能拿到什么", who: "一句话说清", stay: "这种情况还是用",
    start: "安装与首次任务", startText: "下载安装包，或者克隆仓库跑 `npm ci && npm start`。在首页向导里填一个模型 Key，就能要第一份文件了。",
    download: "下载安装包", star: "去 GitHub 点 Star", others: "其他对比", hub: "Aijentra Work 替代对比",
    hubTitle: "Aijentra Work 对比 Claude Cowork、Codex、豆包、千问、DeepSeek",
    hubDesc: "本机优先的 AI 办公助理 Aijentra Work，跟 Claude Cowork、Codex、豆包、千问、DeepSeek 比有什么不同，各自什么时候更合适。",
    hubLead: "老实的对比：Aijentra Work 做什么，以及什么时候别家更合适。",
    note: "Aijentra Work 是独立的源码可查看项目，跟 Anthropic、OpenAI、字节跳动、阿里、DeepSeek 都没有关联，也没有得到它们的认可；各产品名称归各自所有者。",
    other: "English", home: "首页",
  },
};

const STYLE = `:root{color-scheme:dark;--bg:#0b0e13;--panel:#11161e;--text:#f4f0e7;--muted:#9ba5b5;--line:rgba(216,226,239,.14);--lime:#d8f36a;--cyan:#8de4dc;--orange:#ffad68;--body:"Avenir Next","PingFang SC","Microsoft YaHei",ui-sans-serif,system-ui,sans-serif}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%;text-size-adjust:100%}body{margin:0;background:var(--bg);color:var(--text);font:16px/1.7 var(--body)}a{color:var(--lime)}.shell{width:calc(100% - 32px);max-width:920px;margin:auto}
header{display:flex;flex-wrap:wrap;gap:10px 20px;justify-content:space-between;align-items:center;min-height:64px;padding:12px 0;border-bottom:1px solid var(--line);font-size:14px}header a{color:var(--muted);text-decoration:none;margin-left:20px}header .brand{flex:none;color:var(--text);font-weight:800;margin:0}
.kicker{color:var(--orange);font-size:12px;letter-spacing:.14em;font-weight:800;text-transform:uppercase;margin-top:56px}h1{font-size:2rem;font-size:clamp(1.9rem,4.4vw,2.8rem);line-height:1.15;margin:12px 0 16px}.lead{color:var(--muted);font-size:18px}
h2{font-size:1.35rem;margin:48px 0 16px}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.card{padding:20px;border:1px solid var(--line);background:var(--panel)}.card h3{margin:0 0 6px;font-size:16px}.card p{margin:0;color:var(--muted);font-size:15px}
.who p{margin:0 0 12px}.stay{border-left:3px solid var(--cyan);padding:4px 0 4px 16px;color:var(--muted)}.cta{display:flex;gap:12px;flex-wrap:wrap;margin-top:16px}.btn{padding:10px 18px;border:1px solid var(--lime);text-decoration:none;font-weight:700}.btn.primary{background:var(--lime);color:#11140a}
code{background:rgba(255,255,255,.08);padding:1px 6px;border-radius:4px}ul.links{padding-left:18px}footer{margin:64px auto 40px;padding-top:20px;border-top:1px solid var(--line);color:var(--muted);font-size:13px}
header nav{display:flex;flex-wrap:wrap;gap:8px 16px}header nav a{display:inline-flex;align-items:center;min-height:40px;margin:0;white-space:nowrap}h1,h2,h3,p,li,footer,code{overflow-wrap:break-word;word-wrap:break-word}.btn{max-width:100%;text-align:center}img,video{max-width:100%;height:auto}@media(max-width:640px){.grid{grid-template-columns:1fr}header nav a:first-child{display:none}}@media(max-width:400px){header nav{flex-basis:100%}.kicker{margin-top:36px}.cta .btn{flex:1 1 160px}}`;

// 主站负责产品介绍，Pages 负责使用、开发与选型。两边用同一产品 ID，不把比较文章标成免费商品。
const GUIDE = [
  ["", "Aijentra Work docs | Desktop AI agent for Mac and Windows", "Aijentra Work 文档｜Mac 与 Windows 本地桌面 AI Agent",
    "Install Aijentra Work (formerly OpenWorkBuddy), connect a local model or cloud API and inspect editable files. Find user and developer guides.",
    "Aijentra Work（原 OpenWorkBuddy）桌面版文档。安装客户端、连接模型、检查可编辑的 PPT、Word 和 Excel，或从源码运行工作台。"],
  ["guides/user.html", "Aijentra Work user guide | Models, projects and files", "Aijentra Work 用户指南｜模型配置、项目管理与文件验收",
    "Set up a model, start a task, review results and troubleshoot your local workspace. Learn when external services receive task data.",
    "安装桌面版、配置模型、拆解任务、核对交付文件，了解连接器、定时任务与数据流向，排查常见的连接问题。"],
  ["guides/developer.html", "Aijentra Work developer guide | Setup, tools and tests", "Aijentra Work 开发者指南｜源码启动、工具扩展与测试",
    "Clone the AijentraWork repository, start the local server and trace the agent loop. Learn where to add tools, connectors and tests.",
    "克隆 AijentraWork 仓库，按锁文件安装依赖并启动本地服务。从 Agent 执行循环定位源码，了解工具扩展、连接器和测试入口。"],
];
const languages = (en, zh) => [["en", en], ["zh-CN", zh], ["x-default", en]];
const pairs = [...GUIDE.map(([p]) => [SITE + p, SITE + "zh/" + p]),
  ...[null, ...PAGES.map(p => p.slug)].map(slug => [urlOf("en", slug), urlOf("zh", slug)])];

function metadata(lang, { title, desc, url, alt, ld, home }) {
  const zh = lang === "zh";
  const image = SITE + "images/canvas-start.png";
  const imageAlt = zh ? "Aijentra Work 创作画布界面" : "Aijentra Work canvas interface";
  const page = {
    "@context": "https://schema.org", "@type": home || ld ? "WebPage" : "TechArticle",
    "@id": url + "#page", url, name: title, headline: title, description: desc, inLanguage: zh ? "zh-CN" : "en",
    about: { "@id": PRODUCT_URL + "#software", "@type": "SoftwareApplication", name: "Aijentra Work",
      alternateName: ["OpenWorkBuddy", "艾景特工作"], url: PRODUCT_URL, license: REPO + "/blob/main/LICENSE" },
    ...(ld ? { mainEntity: ld } : {}),
  };
  return `<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="canonical" href="${url}">
${languages(zh ? alt : url, zh ? url : alt).map(([l, u]) => `<link rel="alternate" hreflang="${l}" href="${u}">`).join("\n")}
<meta property="og:type" content="${home || ld ? "website" : "article"}">
<meta property="og:locale" content="${zh ? "zh_CN" : "en_US"}">
<meta property="og:locale:alternate" content="${zh ? "en_US" : "zh_CN"}">
<meta property="og:site_name" content="Aijentra Work">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${image}">
<meta property="og:image:alt" content="${imageAlt}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${image}">
<meta name="twitter:image:alt" content="${imageAlt}">
<script type="application/ld+json">${JSON.stringify(page).replace(/</g, "\\u003c")}</script>`;
}

function head(lang, data) {
  return `<!doctype html>
<html lang="${lang === "zh" ? "zh-CN" : "en"}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${metadata(lang, data)}
<style>${STYLE}</style>
</head>
<body>
<header class="shell"><a class="brand" href="${SITE}${lang === "zh" ? "zh/" : ""}">Aijentra Work</a><nav><a href="${urlOf(lang)}">${UI[lang].hub}</a><a href="${data.alt}">${UI[lang].other}</a><a href="${REPO}">GitHub</a></nav></header>
<main class="shell">`;
}

const foot = (lang) => `</main>
<footer class="shell"><p>${esc(UI[lang].note)}</p>
<p>Aijentra Work (OpenWorkBuddy) · PolyForm Noncommercial 1.0.0 · <a href="${REPO}/blob/main/COMMERCIAL-LICENSE.md">${lang === "zh" ? "商用需授权" : "Commercial use requires a license"}</a></p>
<a href="${SITE}${lang === "zh" ? "zh/" : ""}guides/user.html">${lang === "zh" ? "安装与模型配置" : "Installation and model setup"}</a></footer>
</body>
</html>
`;

function page(lang, p) {
  const t = p[lang], ui = UI[lang], url = urlOf(lang, p.slug), alt = urlOf(lang === "zh" ? "en" : "zh", p.slug);
  const others = PAGES.filter((o) => o.slug !== p.slug).map((o) => `<li><a href="${urlOf(lang, o.slug)}">${esc(o[lang].title)}</a></li>`).join("");
  return head(lang, { title: t.title, desc: t.desc, url, alt }) + `
<div class="kicker">${ui.kicker} · ${esc(t.name)}</div>
<h1>${esc(t.title)}</h1>
<p class="lead">${esc(t.desc)}</p>
<div class="cta"><a class="btn primary" href="${REPO}/releases">${ui.download}</a><a class="btn" href="${REPO}">${ui.star}</a></div>
<h2>${ui.who}</h2>
<div class="who"><p>${esc(t.who)}</p><p>${esc(t.why)}</p><p>${esc(t.fit)}</p></div>
<h2>${ui.facts}</h2>
<div class="grid">${FACTS[lang].map(([h, b]) => `<div class="card"><h3>${esc(h)}</h3><p>${code(b)}</p></div>`).join("")}</div>
<h2>${ui.stay}${lang === "zh" ? "" : " "}${esc(t.name)}</h2>
<p class="stay">${esc(t.stay)}</p>
<h2>${ui.start}</h2>
<p>${code(ui.startText)}</p>
<div class="cta"><a class="btn primary" href="${REPO}/releases">${ui.download}</a><a class="btn" href="${REPO}">${ui.star}</a></div>
<h2>${ui.others}</h2>
<ul class="links">${others}</ul>
` + foot(lang);
}

function hub(lang) {
  const ui = UI[lang], url = urlOf(lang), alt = urlOf(lang === "zh" ? "en" : "zh");
  const ld = {
    "@context": "https://schema.org", "@type": "ItemList", name: ui.hubTitle,
    itemListElement: PAGES.map((p, i) => ({ "@type": "ListItem", position: i + 1, url: urlOf(lang, p.slug), name: p[lang].title })),
  };
  const cards = PAGES.map((p) => `<div class="card"><h3><a href="${urlOf(lang, p.slug)}">${esc(p[lang].title)}</a></h3><p>${esc(p[lang].who)}</p></div>`).join("");
  return head(lang, { title: ui.hubTitle, desc: ui.hubDesc, url, alt, ld }) + `
<div class="kicker">${ui.kicker}</div>
<h1>${esc(ui.hubTitle)}</h1>
<p class="lead">${esc(ui.hubLead)}</p>
<div class="grid">${cards}</div>
<h2>${ui.start}</h2>
<p>${code(ui.startText)}</p>
<div class="cta"><a class="btn primary" href="${REPO}/releases">${ui.download}</a><a class="btn" href="${REPO}">${ui.star}</a></div>
` + foot(lang);
}

// 构建与检查走同一条生成路径；测试 require 时绝不改工作树。
function render() {
  const out = new Map();
  for (const lang of ["en", "zh"]) {
    const zh = lang === "zh", prefix = zh ? "zh/" : "";
    for (const [file, enTitle, zhTitle, enDesc, zhDesc] of GUIDE) {
      const rel = prefix + (file || "index.html");
      const html = fs.readFileSync(path.join(DOCS, rel), "utf8");
      const block = /<!-- docs-meta:start -->[\s\S]*?<!-- docs-meta:end -->/g;
      if (html.match(block)?.length !== 1) throw new Error("缺少或重复的文档元数据标记：" + rel);
      const tags = metadata(lang, { title: zh ? zhTitle : enTitle, desc: zh ? zhDesc : enDesc,
        url: SITE + prefix + file, alt: SITE + (zh ? "" : "zh/") + file, home: !file });
      out.set(rel, html.replace(block, () => `<!-- docs-meta:start -->\n${tags}\n<!-- docs-meta:end -->`));
    }
    out.set(prefix + "alternatives/index.html", hub(lang));
    for (const p of PAGES) out.set(prefix + "alternatives/" + p.slug + "/index.html", page(lang, p));
  }
  // 不把统计文件的更新日期冒充每页的内容修改日期。
  const entries = pairs.flatMap(([en, zh]) => [en, zh].map(url => `  <url>
    <loc>${url}</loc>
${languages(en, zh).map(([l, u]) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${u}" />`).join("\n")}
  </url>`));
  out.set("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entries.join("\n")}
</urlset>
`);
  out.set("robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${SITE}sitemap.xml\n`);
  return out;
}

module.exports = { PAGES, urls: pairs.flat(), render, SITE };
if (require.main === module) {
  let written = 0;
  for (const [rel, body] of render()) {
    const f = path.join(DOCS, rel);
    if (fs.existsSync(f) && fs.readFileSync(f, "utf8") === body) continue;
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, body);
    written++;
  }
  console.log(`更新 ${written} 个文件，sitemap ${pairs.length * 2} 条`);
}
