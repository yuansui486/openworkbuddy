// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 开发者猫叔 (DeveloperCatUncle) · 商业使用需授权：COMMERCIAL-LICENSE.md
"use strict";

// 离线校验 GitHub Pages 的公开入口；不需要访问 GitHub，也不写回源码。
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { SITE, render } = require("../scripts/build-alternatives");
function checkDocs() {
  const docs = path.join(__dirname, "..", "docs");
  const read = (rel) => fs.readFileSync(path.join(docs, rel), "utf8");
  const pages = new Map();
  const generated = render();
  assert.equal(SITE, "https://catcatuncle.github.io/AijentraWork/");
  for (const [rel, expected] of generated) {
    const html = read(rel).replace(/\r\n/g, "\n");
    assert.equal(html, expected.replace(/\r\n/g, "\n"), rel + ": 请运行 npm run docs:build");
    if (rel.endsWith(".html")) pages.set(SITE + rel.replace(/index\.html$/, ""), html);
  }
  const paths = ["", "guides/user.html", "guides/developer.html", "alternatives/",
    ...["claude-cowork", "codex", "doubao", "qwen", "deepseek-agent"].map((s) => "alternatives/" + s + "/")];
  const expectedUrls = paths.flatMap((p) => [SITE + p, SITE + "zh/" + p]);
  const xml = read("sitemap.xml");
  const entries = [...xml.matchAll(/<url>([\s\S]+?)<\/url>/g)].map((m) => m[1]);
  assert.deepEqual(entries.map((e) => e.match(/<loc>([^<]+)<\/loc>/)[1]).sort(), expectedUrls.sort());
  assert.deepEqual([...pages.keys()].sort(), expectedUrls);
  assert.ok(read("robots.txt").includes("Sitemap: " + SITE + "sitemap.xml"));
  // 防止把文档链接改成首页跳转，或在 README 里重新出现旧 Pages 前缀。
  for (const [file, prefix] of [["README.md", "zh/"], ["README.en.md", ""]]) {
    const md = read("../" + file);
    for (const guide of ["user", "developer"]) assert.ok(md.includes(SITE + prefix + "guides/" + guide + ".html"), file);
    assert.doesNotMatch(md, /catcatuncle\.github\.io\/openworkbuddy/i);
  }
  const titles = new Set(), descriptions = new Set();
  let refs = 0;
  for (const [url, html] of pages) {
    assert.doesNotMatch(html, /catcatuncle\.github\.io\/openworkbuddy|github\.com\/CatCatUncle\/openworkbuddy|cd openworkbuddy|an open-source|独立开源项目/i, url);
    const one = (re) => {
      const hits = [...html.matchAll(re)];
      assert.equal(hits.length, 1, url + ": " + re);
      return hits[0][1];
    };
    one(/<h1\b[^>]*>/g);
    assert.equal(one(/<link rel="canonical" href="([^"]+)"/g), url);
    const title = one(/<title>([^<]+)<\/title>/g);
    const desc = one(/<meta name="description" content="([^"]+)"/g);
    assert.ok(title.includes("Aijentra Work") && !titles.has(title) && !descriptions.has(desc), url);
    titles.add(title);
    descriptions.add(desc);
    assert.equal(one(/property="og:url" content="([^"]+)"/g), url);
    assert.equal(one(/property="og:title" content="([^"]+)"/g), title);
    assert.equal(one(/name="twitter:description" content="([^"]+)"/g), desc);
    const ld = JSON.parse(one(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/g));
    assert.equal(ld.url, url);
    assert.equal(ld.inLanguage, one(/<html lang="([^"]+)"/g));
    assert.equal(ld.about.name, "Aijentra Work");
    assert.equal(ld.about.license, "https://github.com/CatCatUncle/AijentraWork/blob/main/LICENSE");
    assert.equal(ld.about.url, "https://aijentra.com/ai-office/");
    assert.equal(ld.about["@id"], ld.about.url + "#software");
    assert.ok(ld.about.alternateName.includes("OpenWorkBuddy") && html.includes("PolyForm Noncommercial"));
    const rel = url.slice(SITE.length).replace(/^zh\//, "");
    const entry = entries.find((e) => e.includes("<loc>" + url + "</loc>"));
    const langs = { en: SITE + rel, "zh-CN": SITE + "zh/" + rel, "x-default": SITE + rel };
    for (const part of [html, entry]) {
      const tags = [...part.matchAll(/hreflang="([^"]+)" href="([^"]+)"/g)];
      assert.equal(tags.length, 3, url);
      assert.deepEqual(Object.fromEntries(tags.map((m) => [m[1], m[2]])), langs, url);
    }
    if (rel === "guides/developer.html") assert.match(html, /AijentraWork\.git\ncd AijentraWork\nnpm ci\nnpm start/);
    for (const [, raw] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      const u = new URL(raw, url);
      if (u.origin !== new URL(SITE).origin) continue;
      assert.ok(u.href.startsWith(SITE), url + ": " + raw);
      const dest = u.origin + u.pathname;
      const file = decodeURIComponent(dest.slice(SITE.length)) + (dest.endsWith("/") ? "index.html" : "");
      assert.ok(fs.existsSync(path.join(docs, file)), url + ": " + raw);
      if (u.hash) assert.ok(pages.get(dest)?.includes('id="' + decodeURIComponent(u.hash.slice(1)) + '"'), url + ": " + raw);
      refs++;
    }
    const image = one(/property="og:image" content="([^"]+)"/g);
    assert.equal(one(/name="twitter:image" content="([^"]+)"/g), image);
    assert.ok(image.startsWith(SITE) && fs.existsSync(path.join(docs, image.slice(SITE.length))));
  }
  console.log("✓ GitHub Pages: " + pages.size + " pages, " + refs + " local references, canonical, hreflang, structured data and clone commands");
}

try {
  checkDocs();
} catch (error) {
  console.error(error);
  process.exitCode = 1;
}
