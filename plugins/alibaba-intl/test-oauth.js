/**
 * 阿里巴巴国际站 OAuth 功能测试脚本
 * Alibaba International OAuth Test Script
 */

const path = require('path');
const AlibabaOAuth = require('./oauth');
const TokenManager = require('./token-manager');
const OAuthCallbackServer = require('./oauth-server');
const OAuthUI = require('./auth-ui');

// 颜色输出
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m'
};

function log(color, message) {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function testResult(name, success, details = '') {
  if (success) {
    log('green', `✓ ${name}`);
    if (details) console.log(`  ${details}`);
  } else {
    log('red', `✗ ${name}`);
    if (details) console.log(`  ${details}`);
  }
}

// 测试配置
const testConfig = {
  appScene: 'openworkbuddy',
  localCallbackPort: 3001, // 使用不同端口避免冲突
  usePKCE: true
};

// 初始化组件
const oauth = new AlibabaOAuth(testConfig);
const tokenManager = new TokenManager({
  storageDir: path.join(__dirname, '.auth-test'),
  oauth: oauth,
  autoRefresh: false // 测试时禁用自动刷新
});
const callbackServer = new OAuthCallbackServer({
  port: testConfig.localCallbackPort,
  path: '/callback',
  timeout: 60000 // 1 分钟测试超时
});
const oauthUI = new OAuthUI({
  oauth,
  tokenManager,
  callbackServer
});

// 测试套件
async function runTests() {
  console.log('\n' + '='.repeat(60));
  log('cyan', '阿里巴巴国际站 OAuth 功能测试');
  log('cyan', 'Alibaba International OAuth Function Tests');
  console.log('='.repeat(60) + '\n');

  let passedTests = 0;
  let failedTests = 0;

  // 测试 1: OAuth 实例创建
  try {
    testResult('OAuth 实例创建', oauth !== null);
    passedTests++;
  } catch (error) {
    testResult('OAuth 实例创建', false, error.message);
    failedTests++;
  }

  // 测试 2: 生成 State
  try {
    const state1 = oauth.generateState();
    const state2 = oauth.generateState();
    const success = state1.length === 32 && state2.length === 32 && state1 !== state2;
    testResult('生成 State 参数', success, `State 长度: ${state1.length}`);
    if (success) passedTests++; else failedTests++;
  } catch (error) {
    testResult('生成 State 参数', false, error.message);
    failedTests++;
  }

  // 测试 3: 生成 PKCE Code Verifier
  try {
    const verifier1 = oauth.generateCodeVerifier();
    const verifier2 = oauth.generateCodeVerifier();
    const success = verifier1.length >= 43 && verifier1 !== verifier2;
    testResult('生成 PKCE Code Verifier', success, `长度: ${verifier1.length}`);
    if (success) passedTests++; else failedTests++;
  } catch (error) {
    testResult('生成 PKCE Code Verifier', false, error.message);
    failedTests++;
  }

  // 测试 4: 生成 PKCE Code Challenge
  try {
    const verifier = oauth.generateCodeVerifier();
    const challenge = oauth.generateCodeChallenge(verifier);
    const success = challenge.length >= 43 && challenge !== verifier;
    testResult('生成 PKCE Code Challenge', success, `Challenge: ${challenge.slice(0, 20)}...`);
    if (success) passedTests++; else failedTests++;
  } catch (error) {
    testResult('生成 PKCE Code Challenge', false, error.message);
    failedTests++;
  }

  // 测试 5: 生成授权 URL
  try {
    const { authUrl, state, codeVerifier, fullCallbackUrl } = oauth.generateAuthUrl();
    const success =
      authUrl.includes('login.alibaba.com') &&
      authUrl.includes(testConfig.appScene) &&
      state.length === 32 &&
      codeVerifier.length >= 43;

    testResult('生成授权 URL', success);
    if (success) {
      console.log(`  Auth URL: ${authUrl.slice(0, 100)}...`);
      console.log(`  State: ${state.slice(0, 20)}...`);
      console.log(`  Code Verifier: ${codeVerifier.slice(0, 20)}...`);
      passedTests++;
    } else {
      failedTests++;
    }
  } catch (error) {
    testResult('生成授权 URL', false, error.message);
    failedTests++;
  }

  // 测试 6: TokenManager 存储目录创建
  try {
    const fs = require('fs');
    const storageDir = path.join(__dirname, '.auth-test');
    const exists = fs.existsSync(storageDir);
    testResult('TokenManager 存储目录创建', exists, `路径: ${storageDir}`);
    if (exists) passedTests++; else failedTests++;
  } catch (error) {
    testResult('TokenManager 存储目录创建', false, error.message);
    failedTests++;
  }

  // 测试 7: Token 加密和解密
  try {
    const originalData = JSON.stringify({
      access_token: 'test_access_token_12345',
      refresh_token: 'test_refresh_token_67890',
      expires_in: 3600
    });

    const encrypted = tokenManager.encrypt(originalData);
    const decrypted = tokenManager.decrypt(encrypted);

    const success = encrypted !== originalData && decrypted === originalData;
    testResult('Token 加密和解密', success);
    if (success) {
      console.log(`  原始数据长度: ${originalData.length}`);
      console.log(`  加密数据长度: ${encrypted.length}`);
      passedTests++;
    } else {
      failedTests++;
    }
  } catch (error) {
    testResult('Token 加密和解密', false, error.message);
    failedTests++;
  }

  // 测试 8: 保存和加载 Token
  try {
    const testToken = {
      access_token: 'test_access_token_abc123',
      refresh_token: 'test_refresh_token_xyz789',
      expires_in: 3600,
      token_type: 'Bearer',
      scope: 'read write'
    };

    await tokenManager.saveToken(testToken);
    const loadedToken = await tokenManager.loadToken(false); // 不自动刷新

    const success =
      loadedToken !== null &&
      loadedToken.access_token === testToken.access_token &&
      loadedToken.refresh_token === testToken.refresh_token;

    testResult('保存和加载 Token', success);
    if (success) {
      console.log(`  Access Token: ${loadedToken.access_token.slice(0, 20)}...`);
      console.log(`  Refresh Token: ${loadedToken.refresh_token.slice(0, 20)}...`);
      console.log(`  Expires At: ${new Date(loadedToken.expires_at).toISOString()}`);
      passedTests++;
    } else {
      failedTests++;
    }
  } catch (error) {
    testResult('保存和加载 Token', false, error.message);
    failedTests++;
  }

  // 测试 9: Token 过期检查
  try {
    const expiredToken = {
      access_token: 'expired_token',
      expires_at: Date.now() - 1000 // 1 秒前过期
    };

    const isExpired = tokenManager.isTokenExpired(expiredToken);

    const notExpiredToken = {
      access_token: 'valid_token',
      expires_at: Date.now() + 3600000 // 1 小时后过期
    };

    const isNotExpired = !tokenManager.isTokenExpired(notExpiredToken);

    const success = isExpired && isNotExpired;
    testResult('Token 过期检查', success);
    if (success) passedTests++; else failedTests++;
  } catch (error) {
    testResult('Token 过期检查', false, error.message);
    failedTests++;
  }

  // 测试 10: 授权状态获取
  try {
    const status = oauth.getAuthStatus(await tokenManager.loadToken(false));
    const success = typeof status.authorized === 'boolean';
    testResult('授权状态获取', success, `Authorized: ${status.authorized}`);
    if (success) passedTests++; else failedTests++;
  } catch (error) {
    testResult('授权状态获取', false, error.message);
    failedTests++;
  }

  // 测试 11: 回调服务器端口检查
  try {
    const isRunning = callbackServer.isRunning();
    const success = isRunning === false; // 应该还未启动
    testResult('回调服务器状态检查', success, `Running: ${isRunning}`);
    if (success) passedTests++; else failedTests++;
  } catch (error) {
    testResult('回调服务器状态检查', false, error.message);
    failedTests++;
  }

  // 测试 12: 清理测试 Token
  try {
    await tokenManager.deleteToken();
    const token = await tokenManager.loadToken(false);
    const success = token === null;
    testResult('清理测试 Token', success);
    if (success) passedTests++; else failedTests++;
  } catch (error) {
    testResult('清理测试 Token', false, error.message);
    failedTests++;
  }

  // 测试总结
  console.log('\n' + '='.repeat(60));
  log('cyan', '测试总结 | Test Summary');
  console.log('='.repeat(60));

  const totalTests = passedTests + failedTests;
  const passRate = ((passedTests / totalTests) * 100).toFixed(1);

  log('green', `✓ 通过: ${passedTests}/${totalTests}`);
  log('red', `✗ 失败: ${failedTests}/${totalTests}`);
  log('blue', `通过率: ${passRate}%`);

  console.log('='.repeat(60) + '\n');

  // 清理测试数据
  try {
    const fs = require('fs');
    const testDir = path.join(__dirname, '.auth-test');
    if (fs.existsSync(testDir)) {
      fs.rmSync(testDir, { recursive: true, force: true });
      log('yellow', '✓ 测试数据已清理');
    }
  } catch (error) {
    log('yellow', '⚠ 清理测试数据失败: ' + error.message);
  }

  return {
    total: totalTests,
    passed: passedTests,
    failed: failedTests,
    passRate: parseFloat(passRate)
  };
}

// 交互式测试（需要手动授权）
async function interactiveTest() {
  console.log('\n' + '='.repeat(60));
  log('cyan', '交互式授权测试 | Interactive Authorization Test');
  console.log('='.repeat(60) + '\n');

  log('yellow', '此测试需要手动在浏览器中完成授权流程。');
  log('yellow', '按 Enter 键继续，或按 Ctrl+C 取消...');

  // 等待用户按 Enter
  await new Promise((resolve) => {
    process.stdin.once('data', resolve);
  });

  try {
    log('blue', '\n开始授权流程...\n');

    const result = await oauthUI.startAuthFlow();

    if (result.success) {
      log('green', '\n✓ 授权成功！');

      // 显示授权状态
      await oauthUI.showAuthStatus();

      // 验证 token
      log('blue', '\n验证 token...\n');
      await oauthUI.validateAuth();

      log('green', '\n✓ 交互式测试完成！');
    } else {
      log('red', '\n✗ 授权失败');
    }
  } catch (error) {
    log('red', '\n✗ 交互式测试失败: ' + error.message);
  }
}

// 主函数
async function main() {
  const args = process.argv.slice(2);
  const isInteractive = args.includes('--interactive') || args.includes('-i');

  if (isInteractive) {
    await interactiveTest();
  } else {
    const summary = await runTests();

    // 返回退出码
    process.exit(summary.failed > 0 ? 1 : 0);
  }
}

// 运行
if (require.main === module) {
  main().catch((error) => {
    console.error('测试执行失败:', error);
    process.exit(1);
  });
}

module.exports = { runTests, interactiveTest };
