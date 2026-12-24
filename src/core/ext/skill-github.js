// @ts-check
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 开发者猫叔 (DeveloperCatUncle) · 商业使用需授权：COMMERCIAL-LICENSE.md
"use strict";
// 这里只拿 GitHub 源文件；不写技能库。git 和压缩包都要走 skills.js 同一套扫描、审批和安装。
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Transform } = require("node:stream");
const { pipeline } = require("node:stream/promises");
const exec = require("node:util").promisify(require("node:child_process").execFile);
const bridge = require("../../platform/electron-bridge");

const BAD_LINK = "暂不支持该链接格式；请粘贴 GitHub 仓库、tree 目录、blob 或 raw Markdown 链接";
const MAX_ZIP = 64 * 1024 * 1024;

/** @param {string} part */
function checkPart(part) {
  if (!part || part === "." || part === ".." || /[\\/:\x00-\x1f]/.test(part) || /^\.git$/i.test(part)) {
    throw new Error("GitHub 路径不合法");
  }
  return part;
}

/** @param {string} url */
function parseGitHub(url) {
  const source = url.trim().split(/[?#]/, 1)[0].replace(/\/+$/, "");
  const match = /^https:\/\/(github\.com|raw\.githubusercontent\.com)\/(.+)$/i.exec(source);
  if (!match) throw new Error(BAD_LINK);
  const raw = match[1].toLowerCase() !== "github.com";
  const [owner, slug, ...parts] = match[2].split("/").map((s) => checkPart(decodeURIComponent(s)));
  const repo = (slug || "").replace(/\.git$/i, "");
  if (!/^[\w-]+$/.test(owner) || !/^[\w.-]+$/.test(repo) || /^\.+$/.test(repo)) throw new Error(BAD_LINK);
  const kind = raw ? "blob" : (parts.shift() || "").toLowerCase();
  if (kind && kind !== "blob" && kind !== "tree") throw new Error(BAD_LINK);
  if (parts[0] === "refs" && ["heads", "tags"].includes(parts[1])) parts.splice(0, 2);
  const branch = parts.shift() || "";
  if (kind && (!branch || branch.startsWith("-"))) throw new Error(BAD_LINK);
  const file = kind === "blob" ? parts.pop() || "" : "";
  if (kind === "blob" && !/\.md$/i.test(file)) throw new Error(BAD_LINK);
  const manifest = /^skill\.md$/i.test(file);
  // SKILL.md 是目录的入口，不是只有这一份文件。其他 .md 保留原来的单文件语义。
  const rawUrl = file && !manifest ? "https://raw.githubusercontent.com/" +
    [owner, repo, branch, ...parts, file].map(encodeURIComponent).join("/") : "";
  return { source, owner, repo, branch, subpath: parts.join("/"), rawUrl, manifest };
}

/** 系统代理只给本次 git 用，不能改用户全局 git 配置或其他并发请求的环境。 */
async function gitEnv() {
  const env = { ...process.env, GIT_TERMINAL_PROMPT: "0" };
  if (process.env.https_proxy || process.env.HTTPS_PROXY || process.env.all_proxy || process.env.ALL_PROXY) return env;
  const http = process.env.http_proxy || process.env.HTTP_PROXY;
  if (http) return { ...env, HTTPS_PROXY: http };
  if (bridge.mode() === "none") return env;
  const pac = bridge.isRemote() ? await bridge.call("session.githubProxy")
    : await require("electron").session.defaultSession.resolveProxy("https://github.com/");
  const m = /^(PROXY|HTTPS|SOCKS5?|SOCKS4)\s+([\w.\[\]:-]+:\d+)$/i.exec(String(pac).split(";")[0].trim());
  if (!m) return env;
  const scheme = ({ PROXY: "http", HTTPS: "https", SOCKS: "socks4a", SOCKS4: "socks4a", SOCKS5: "socks5h" })[m[1].toUpperCase()];
  return { ...env, HTTPS_PROXY: scheme + "://" + m[2] };
}

/** @param {string} url @param {boolean} [archive] */
async function download(url, archive = false) {
  const options = { signal: AbortSignal.timeout(archive ? 90000 : 30000), credentials: /** @type {const} */ ("omit"), redirect: /** @type {const} */ ("error") };
  const host = new URL(url).hostname;
  const env = process.env;
  const proxy = env.https_proxy || env.HTTPS_PROXY || env.all_proxy || env.ALL_PROXY || env.http_proxy || env.HTTP_PROXY;
  let dispatcher;
  try {
    // 桌面用 Chromium（含系统代理、PAC），显式环境变量优先；纯 Node 不改全局 dispatcher。
    if (proxy) dispatcher = new (require("undici").EnvHttpProxyAgent)({ httpsProxy: proxy });
    const init = /** @type {RequestInit} */ (dispatcher ? { ...options, dispatcher } : options);
    const resp = !dispatcher && bridge.mode() !== "none" ? await require("electron").net.fetch(url, options)
      : await fetch(url, init);
    if (!resp.ok) throw new Error("HTTP " + resp.status + "（请确认仓库公开、分支和路径正确）");
    if (!archive) return Buffer.from(await resp.text());
    if (!resp.body) throw new Error("压缩包没有内容");
    const chunks = [];
    let size = 0;
    const reader = resp.body.getReader();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if ((size += value.byteLength) > MAX_ZIP) throw new Error("仓库压缩包超过 64 MB，请安装 Git 后重试");
        chunks.push(value);
      }
    } finally { await reader.cancel().catch(() => {}); }
    return Buffer.concat(chunks);
  } catch (err) {
    const e = /** @type {any} */ (err);
    const tunnel = /Proxy response [(](\d{3})[)]/.exec(e.cause?.cause?.message || e.cause?.message || "");
    const code = e.cause?.cause?.code || e.cause?.code || e.code || e.message?.match(/net::ERR_\w+/)?.[0];
    const reason = e.name === "TimeoutError" ? "连接超时" : tunnel ? "代理拒绝连接 HTTP " + tunnel[1]
      : code || (e.message === "fetch failed" ? "网络连接失败" : e.message);
    throw new Error(host + " 下载失败：" + reason + (/^HTTP /.test(reason) ? "" : "。请检查 DNS、证书和系统代理；VPN 分流需覆盖该域名。"));
  } finally { await dispatcher?.close(); }
}

/**
 * 没装 git 或 git 线路不可用：只解选中的子树，不能把下载失败降级成只装说明书。
 * @param {ReturnType<typeof parseGitHub>} target @param {string} tmp
 */
async function fromZip({ owner, repo, branch, subpath }, tmp) {
  const url = "https://codeload.github.com/" + owner + "/" + repo + "/zip/" + encodeURIComponent(branch || "HEAD");
  const zip = await require("jszip").loadAsync(await download(url, true));
  let total = 0, count = 0;
  for (const entry of Object.values(zip.files)) {
    if (entry.dir) continue;
    if (entry.unsafeOriginalName && entry.unsafeOriginalName !== entry.name) throw new Error("压缩包路径不合法");
    const [, ...parts] = entry.name.split("/");
    if (subpath && !parts.join("/").startsWith(subpath + "/")) continue;
    if (!parts.length || parts.includes("node_modules")) continue;
    const dest = path.join(tmp, ...parts.map(checkPart));
    const mode = Number(entry.unixPermissions);
    if ((mode & 0o170000) === 0o120000) throw new Error("压缩包包含符号链接，请用 Git 安装");
    if (++count > 10000) throw new Error("技能文件过多，请用 Git 安装");
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    // JSZip 返回的是旧版 readable-stream，不一定支持异步迭代；边解压边限量写入。
    const quota = new Transform({
      transform(chunk, _encoding, cb) {
        total += chunk.length;
        if (total > 256 * 1024 * 1024) cb(new Error("解压超过 256 MB，请用 Git 安装"));
        else cb(null, chunk);
      },
    });
    await pipeline(entry.nodeStream(), quota,
      fs.createWriteStream(dest, { flags: "wx", mode: mode & 0o111 ? 0o755 : 0o644 }));
  }
  // GitHub 在 ZIP 注释里写入 commit；没有就留空，不拿分支名冒充。
  const comment = String(/** @type {any} */ (zip).comment || "");
  return /^[0-9a-f]{40}$/i.test(comment) ? comment : "";
}

/** @param {ReturnType<typeof parseGitHub>} target */
async function checkout(target) {
  const { owner, repo, branch, subpath } = target;
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "owb-skill-"));
  const tmp = path.join(base, "repo");
  const cleanup = () => fs.rmSync(base, { recursive: true, force: true });
  try {
    const env = await gitEnv();
    const run = (/** @type {string[]} */ args) => exec("git", args, { env, timeout: 180000, windowsHide: true });
    const url = "https://github.com/" + owner + "/" + repo + ".git";
    const br = branch ? ["--branch", branch] : [];
    if (subpath) {
      try {
        await run(["clone", "--depth", "1", "--filter=blob:none", "--sparse", ...br, url, tmp]);
        await run(["-C", tmp, "sparse-checkout", "set", "--", subpath]);
      } catch (err) {
        // 老版 git 不认识稀疏检出；只有这种情况才值得用同一条线路再拉一次。
        if (err.code !== 129 && !/unknown option|not a git command/.test(err.stderr || "")) throw err;
        fs.rmSync(tmp, { recursive: true, force: true });
        await run(["clone", "--depth", "1", ...br, url, tmp]);
      }
    } else await run(["clone", "--depth", "1", ...br, url, tmp]);
    const commit = (await run(["-C", tmp, "rev-parse", "HEAD"])).stdout.trim();
    return { tmp, cleanup, commit };
  } catch (err) {
    const e = /** @type {any} */ (err);
    const why = e.code === "ENOENT" ? "未找到 Git" : e.killed ? "超时" :
      String(e.stderr || e.message).trim().split("\n").pop().replace(/https?:\/\/[^\s/]+@/gi, "").slice(0, 200);
    try {
      fs.rmSync(tmp, { recursive: true, force: true });
      fs.mkdirSync(tmp, { mode: 0o700 });
      const commit = await fromZip(target, tmp);
      return { tmp, cleanup, commit };
    } catch (zipErr) {
      cleanup();
      throw new Error("github.com 的 Git 下载失败：" + why + "；压缩包也没装上：" + zipErr.message);
    }
  }
}

module.exports = { parseGitHub, checkout, download };
