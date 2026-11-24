#!/usr/bin/env node

/**
 * 阿里巴巴国际站 OAuth 授权命令行工具
 * Alibaba International OAuth Authorization CLI
 *
 * 使用方法：
 * node plugins/alibaba-intl/auth-cli.js [command]
 *
 * 命令：
 * - authorize (或不带参数): 开始授权流程
 * - status: 显示授权状态
 * - revoke: 撤销授权
 * - refresh: 刷新 token
 * - validate: 验证 token
 */

const path = require('path');
const AlibabaOAuth = require('./oauth');
const TokenManager = require('./token-manager');
const OAuthCallbackServer = require('./oauth-server');
const OAuthUI = require('./auth-ui');

// 读取配置
let config = {
  appScene: 'openworkbuddy',
  localCallbackPort: 3000
};

try {
  const configPath = path.join(__dirname, 'config.js');
  const fs = require('fs');
  if (fs.existsSync(configPath)) {
    const userConfig = require('./config');
    config = { ...config, ...userConfig.oauth };
  }
} catch (error) {
  // 使用默认配置
}

// 初始化 OAuth 组件
const oauth = new AlibabaOAuth(config);

const tokenManager = new TokenManager({
  storageDir: path.join(__dirname, '.auth'),
  oauth: oauth,
  autoRefresh: true
});

const callbackServer = new OAuthCallbackServer({
  port: config.localCallbackPort || 3000,
  path: '/callback',
  timeout: 300000
});

const oauthUI = new OAuthUI({
  oauth,
  tokenManager,
  callbackServer
});

// 命令处理
async function main() {
  const command = process.argv[2] || 'authorize';

  try {
    switch (command) {
      case 'authorize':
      case 'auth':
      case 'login':
        await oauthUI.startAuthFlow();
        break;

      case 'status':
        await oauthUI.showAuthStatus();
        break;

      case 'revoke':
      case 'logout':
        await oauthUI.revokeAuth();
        break;

      case 'refresh':
        await oauthUI.refreshAuth();
        break;

      case 'validate':
        await oauthUI.validateAuth();
        break;

      case 'help':
      case '--help':
      case '-h':
        showHelp();
        break;

      default:
        console.error(`未知命令: ${command}`);
        console.log('使用 --help 查看帮助\n');
        showHelp();
        process.exit(1);
    }

    process.exit(0);
  } catch (error) {
    console.error('\n错误:', error.message);
    process.exit(1);
  }
}

function showHelp() {
  console.log(`
阿里巴巴国际站 OAuth 授权工具
Alibaba International OAuth Authorization Tool

使用方法:
  node auth-cli.js [command]

命令:
  authorize, auth, login   开始 OAuth 授权流程（默认）
  status                   显示当前授权状态
  revoke, logout           撤销授权并删除 token
  refresh                  刷新 access token
  validate                 验证 token 是否有效
  help                     显示此帮助信息

示例:
  node auth-cli.js                    # 开始授权
  node auth-cli.js authorize          # 开始授权
  node auth-cli.js status             # 查看状态
  node auth-cli.js revoke             # 撤销授权

配置:
  在 config.js 中配置 OAuth 参数，或使用默认配置
  Token 保存在 .auth/ 目录（已加密）

注意:
  - 授权时会启动本地回调服务器（默认端口 3000）
  - 请在浏览器中完成授权流程
  - Token 会自动刷新，无需手动操作
`);
}

// 运行
if (require.main === module) {
  main();
}

module.exports = { oauth, tokenManager, callbackServer, oauthUI };
