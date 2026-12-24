// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 开发者猫叔 (DeveloperCatUncle) · 商业使用需授权：COMMERCIAL-LICENSE.md
"use strict";
/**
 * 开机前的两道闸门：Node 够不够新、依赖装没装。
 *
 * 这两样是 issue 里「下载之后打不开」最常见的两种死法，而它们默认的报错都不像人话：
 *   - Node 16 起得来、界面也能开，一直要到第一次调模型才炸 `fetch is not defined`。
 *     用户会往网络和 Key 上查，查一整晚也查不到「换个 Node」上面去。
 *   - 从 GitHub 下 ZIP 解压完直接 `node server.js`，报 `Cannot find module 'express'`。
 *     对不写 Node 的人来说这句话等于没说。
 *
 * 所以这个文件是 server.js 和 cli.js 的**第一句 require**，排在 express 那一批前面——
 * 排在后面的话，缺依赖那条永远轮不到它说话。electron-main.js 不自己挂：它是 require 了
 * server.js 才把服务端拉起来的，那一句就带着闸门；而且它会先把 global.__wbBootFail 挂好，
 * 于是闸门走 throwInstead 那条路，原因被画进窗口里，而不是 process.exit(1) 让主进程当场消失
 * ——那样用户看到的是「任务管理器里有进程、屏幕上什么都没有」，正是 issue #1 的样子。
 *
 * 它自己用最老的语法写（var + 字符串拼接，不用 ?. 和 ??）：闸门自己解析不了，等于没装闸门。
 * 有条边界得说清楚：Node 老到连 `?.` 都不认（v13 及以下）时，server.js 这个文件本身
 * 在**解析**阶段就 SyntaxError 了，闸门根本没机会执行。那一段靠 package.json 的 engines
 * 字段（npm 会给出版本提示）和 install.sh 的版本检查处理，不归这里管。
 */

var fs = require("fs");
var path = require("path");
// 仓库根只认 root.js 这一处锚点（它也是零依赖、老写法，挂在闸门前面不添风险）
var ROOT = require("./root").ROOT;

// 保持可在旧 Node 上运行，不从 node_modules 加载 semver。doctor 测试会与 engines 核对。
var NODE_REQUIREMENT = "Node.js 22.13.0 或更高的 22.x，或 Node.js 24+";
var NODE_FIX = "去 nodejs.org 安装受支持的 LTS 版。用 nvm：nvm install 22 && nvm use 22。";

/**
 * @param {string} version
 * @returns {boolean|null} null 表示版本号无法识别；启动放行，doctor 提醒。
 */
function nodeSupported(version) {
  var match = /^v?(\d+)\.(\d+)\.\d+$/.exec(String(version || ""));
  if (!match) return null;
  var major = Number(match[1]);
  return (major === 22 && Number(match[2]) >= 13) || major >= 24;
}

/**
 * 缺的包名，最多报三个，后面跟上总数。
 *
 * 只印前三个的时候，整体装失败和只缺几个包看起来一样，附上总数才好区分。
 */
function nameList(missing) {
  var head = "找不到 " + missing.slice(0, 3).join("、");
  return missing.length > 3 ? head + " 等 " + missing.length + " 个" : head;
}

/** @param {{nodeVersion?:string, missingDeps?:string[], packaged?:boolean}} facts */
function bootProblem(facts) {
  facts = facts || {};
  var raw = String(facts.nodeVersion || "").replace(/^v/, "");
  // 认不出版本号就放行。把一个能跑的装机拦在门外，比漏掉一个老 Node 更糟：
  // 前者是「本来好好的，升级之后打不开了」，后者至少还能跑到真出错的那一步。
  if (nodeSupported(raw) === false) {
    return {
      code: "node-too-old",
      title: "当前 Node.js v" + raw + " 不受支持，需要 " + NODE_REQUIREMENT + "。",
      fix: NODE_FIX,
    };
  }
  var missing = facts.missingDeps || [];
  if (missing.length) {
    // 装机版缺文件跟源码版缺依赖是两码事：那边没有 npm install 这一说，只能重下
    if (facts.packaged) {
      return {
        code: "deps-missing-packaged",
        title: "安装包里少了文件（" + nameList(missing) + "）。",
        fix: "到 GitHub Releases 重新下载最新版覆盖安装。最新版还是这样的话，把这行贴到 issue 里。",
      };
    }
    return {
      code: "deps-missing",
      title: "依赖还没装（" + nameList(missing) + "）。",
      fix: "在项目目录里跑一次 `npm ci`，跑完再启动。"
        + "国内网络慢的话：`npm ci --registry=https://registry.npmmirror.com`。",
    };
  }
  return null;
}

/**
 * 要查的依赖清单，直接问 package.json 要，不再手写。
 *
 * 手写那份是三个名字（express / @anthropic-ai/sdk / exceljs），实测只有 express 真拦得住启动——
 * 另外两个是懒加载，缺了照样起得来，要到第一次调模型、第一次导表格才炸。这是好事：宁可在门口
 * 说清楚，也别让人用到一半撞一句 Cannot find module。可反过来说，剩下那十个同样是 dependencies、
 * 同样缺了就有功能是坏的，凭什么不查？手写清单的真正毛病是会**漂**：加第 14 个依赖的人不会记得
 * 回来改这儿，而这个文件存在的全部意义就是别让用户拿到一句 Cannot find module。
 *
 * package.json 读不出来（打包路径不对、文件坏了）就退回手写那三个——闸门自己不能因为读不到
 * 清单就把人拦在门外，也不能因此一条都不查。
 */
var FALLBACK_DEPS = ["express", "@anthropic-ai/sdk", "exceljs"];

function readDeps(rootDir) {
  try {
    var pkg = JSON.parse(fs.readFileSync(path.join(rootDir, "package.json"), "utf8"));
    var names = Object.keys(pkg.dependencies || {});
    return names.length ? names : FALLBACK_DEPS;
  } catch (e) {
    return FALLBACK_DEPS;
  }
}

var REQUIRED_DEPS = readDeps(ROOT);

function findMissing(rootDir, names) {
  var missing = [];
  for (var i = 0; i < names.length; i++) {
    // 只看目录在不在，不去 require：require 一个坏包会抛，而这儿是负责报错的地方，自己不能炸
    try {
      if (!fs.existsSync(path.join(rootDir, "node_modules", names[i]))) missing.push(names[i]);
    } catch (e) {}
  }
  return missing;
}

/**
 * 真去查，查出毛病就把话说完再退出 1。
 * 有壳的时候（Electron）不自己 exit：壳那边会把原因画在窗口里，这儿 exit 等于让窗口没机会出现。
 */
function enforce(opt) {
  opt = opt || {};
  var rootDir = opt.rootDir || ROOT;
  var packaged = !!opt.packaged;
  var problem = bootProblem({
    nodeVersion: process.versions.node,
    missingDeps: findMissing(rootDir, readDeps(rootDir)),
    packaged: packaged,
  });
  if (!problem) return null;
  var text = "\nOpenWorkBuddy 起不来：" + problem.title + "\n怎么修：" + problem.fix + "\n\n";
  try { process.stderr.write(text); } catch (e) { console.error(text); }
  if (opt.throwInstead) {
    // 判据原样挂在错误上。壳那边接住之后不必再拿正则去猜这句话是什么意思——
    // 猜的结果是：Node 太老、依赖没装这三种我们**已经查出来**的死法，启动失败页上一律写着
    // 「服务端启动时崩了，把这行贴到 issue 里」，而真正该做的（升 Node / npm install / 重下）
    // 只躺在下面那个红框里。最知道该怎么修的时候，反倒让人去提 issue。
    var err = new Error(problem.title + " " + problem.fix);
    err.bootProblem = problem;
    throw err;
  }
  process.exit(1);
}

module.exports = { bootProblem, nodeSupported, NODE_REQUIREMENT, NODE_FIX, nameList, findMissing, readDeps, enforce, REQUIRED_DEPS, FALLBACK_DEPS };
