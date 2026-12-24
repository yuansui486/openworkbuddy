#!/usr/bin/env bash
# OpenWorkBuddy 一键安装（macOS / Linux）
#
#   curl -fsSL https://raw.githubusercontent.com/CatCatUncle/AijentraWork/main/install.sh | bash
# 或者克隆下来后：
#   bash install.sh
#
# 这个脚本只干四件事：查环境 → 装依赖 → 备好 config.json → 起服务。
# API Key 不在这里填，第一次打开界面会有引导页，在那儿填并且当场验活。

set -euo pipefail

REPO_URL="${OPENWORKBUDDY_REPO:-https://github.com/CatCatUncle/AijentraWork.git}"
DIR="${OPENWORKBUDDY_DIR:-$HOME/openworkbuddy}"
PORT="${PORT:-3800}"

say()  { printf "\033[1;34m▸\033[0m %s\n" "$*"; }
ok()   { printf "\033[1;32m✓\033[0m %s\n" "$*"; }
die()  { printf "\033[1;31m✗ %s\033[0m\n" "$*" >&2; exit 1; }

# ---------- 1. 环境 ----------
NODE_REQUIREMENT="Node.js 22.13.0 或更高的 22.x，或 Node.js 24+"
command -v node >/dev/null 2>&1 || die "没装 Node.js。需要 $NODE_REQUIREMENT：https://nodejs.org
  macOS 有 Homebrew 的话：brew install node"

NODE_VERSION="$(node -p 'process.versions.node')" || die "无法读取 Node 版本，请运行 node -v 检查安装。"
# 脚本也支持 curl | bash，取代码前没有 package.json；test/deploy.js 检查这里没有漂移。
[[ "$NODE_VERSION" =~ ^([0-9]+)\.([0-9]+)\.[0-9]+$ ]] || die "无法识别 Node 版本：$NODE_VERSION"
NODE_MAJOR="${BASH_REMATCH[1]}" NODE_MINOR="${BASH_REMATCH[2]}"
(( NODE_MAJOR >= 24 || (NODE_MAJOR == 22 && NODE_MINOR >= 13) )) \
  || die "当前 v$NODE_VERSION 不受支持，需要 ${NODE_REQUIREMENT}。"
command -v npm >/dev/null 2>&1 || die "没找到 npm，请重新安装带 npm 的 Node.js。"
ok "Node v$NODE_VERSION"

# ---------- 2. 取代码 ----------
if [ -f "package.json" ] && grep -q '"name": "openworkbuddy"' package.json 2>/dev/null; then
  DIR="$(pwd)"                      # 已经在项目目录里跑，就地安装
  say "就在当前目录安装：$DIR"
elif [ -d "$DIR/.git" ]; then
  say "已存在 $DIR，拉取更新"
  git -C "$DIR" pull --ff-only || say "拉取失败（本地有改动？），继续用现有代码"
else
  command -v git >/dev/null 2>&1 || die "没装 git"
  say "克隆到 $DIR"
  git clone --depth 1 "$REPO_URL" "$DIR"
fi
cd "$DIR"

# ---------- 3. 依赖 ----------
say "按 package-lock.json 安装依赖"
npm ci --include=dev || die "依赖安装失败。请先看上方 npm 报错，再在项目目录重试 npm ci。"
ok "依赖装好了"

# ---------- 4. 配置 ----------
if [ ! -f config.json ]; then
  cp config.example.json config.json
  ok "已生成 config.json（模型 Key 待会儿在界面里填）"
else
  ok "config.json 已存在，不覆盖"
fi

mkdir -p workspace data

# ---------- 5. 起服务 ----------
printf -v SHELL_DIR '%q' "$DIR"
cat <<EOF

$(ok "装完了")

  桌面版（推荐，带窗口和全局快捷键）：
      cd $SHELL_DIR && npm run app

  纯服务端（浏览器访问 http://localhost:${PORT}）：
      cd $SHELL_DIR && npm start

  命令行：
      cd $SHELL_DIR && npm run cli -- "帮我写一份本周周报"

第一次打开会让你填模型 API Key，填完当场验活，通过才保存。
默认只监听 127.0.0.1；要放到局域网/公网请看 deploy/README.md，别裸奔——
这个进程手里有 run_shell。

EOF

# 必须连 stdin 一起判：curl ... | bash 时 stdout 还是 tty、stdin 已经被脚本自己占了，
# read 撞 EOF 返回非零，配合开头的 set -euo pipefail 会让脚本装完之后以非零码退出——
# 装其实已经成了，用户看到的却是「失败」
if [ "${OPENWORKBUDDY_AUTOSTART:-1}" = "1" ] && [ -t 0 ] && [ -t 1 ] \
  && read -r -p "现在就起服务吗？[Y/n] " ans; then
  case "${ans:-Y}" in
    [Yy]*|"") exec npm start ;;
  esac
fi
