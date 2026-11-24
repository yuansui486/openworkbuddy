const { exec } = require('child_process');
const { promisify } = require('util');
const execAsync = promisify(exec);

/**
 * OAuth 授权 UI 模块
 * OAuth Authorization UI Module
 *
 * 提供授权界面和交互流程
 */
class OAuthUI {
  constructor(config = {}) {
    this.oauth = config.oauth;
    this.tokenManager = config.tokenManager;
    this.callbackServer = config.callbackServer;
  }

  /**
   * 显示授权状态
   */
  async showAuthStatus() {
    console.log('\n' + '='.repeat(60));
    console.log('阿里巴巴国际站授权状态 | Alibaba.com Authorization Status');
    console.log('='.repeat(60));

    const tokenInfo = await this.tokenManager.getTokenInfo();

    if (tokenInfo.authorized) {
      console.log('✓ 已授权 | Authorized');
      console.log(`  Token 类型: ${tokenInfo.token_type || 'N/A'}`);
      console.log(`  授权范围: ${tokenInfo.scope || 'N/A'}`);

      if (tokenInfo.expires_at) {
        const expiresDate = new Date(tokenInfo.expires_at);
        console.log(`  过期时间: ${expiresDate.toLocaleString('zh-CN')}`);

        if (tokenInfo.expires_in > 0) {
          const hours = Math.floor(tokenInfo.expires_in / 3600);
          const minutes = Math.floor((tokenInfo.expires_in % 3600) / 60);
          console.log(`  剩余时间: ${hours} 小时 ${minutes} 分钟`);
        }
      }

      console.log(`  创建时间: ${new Date(tokenInfo.created_at).toLocaleString('zh-CN')}`);
      console.log(`  可刷新: ${tokenInfo.has_refresh_token ? '是' : '否'}`);
    } else {
      console.log('✗ 未授权 | Not Authorized');
      console.log('  请运行授权流程以连接 Alibaba.com');
    }

    console.log('='.repeat(60) + '\n');

    return tokenInfo;
  }

  /**
   * 启动授权流程
   */
  async startAuthFlow() {
    console.log('\n' + '='.repeat(60));
    console.log('开始授权流程 | Starting Authorization Flow');
    console.log('='.repeat(60) + '\n');

    try {
      // Step 1: 检查当前授权状态
      console.log('[1/6] 检查当前授权状态...');
      const isAuthorized = await this.tokenManager.isAuthorized();

      if (isAuthorized) {
        console.log('✓ 已经授权，无需重新授权');
        console.log('  如需重新授权，请先运行: revokeAuth()');
        return {
          success: true,
          alreadyAuthorized: true
        };
      }

      // Step 2: 生成授权 URL
      console.log('\n[2/6] 生成授权 URL...');
      const { authUrl, state, codeVerifier } = this.oauth.generateAuthUrl();
      console.log('✓ 授权 URL 已生成');

      // Step 3: 启动本地回调服务器
      console.log('\n[3/6] 启动本地回调服务器...');
      const serverPromise = this.callbackServer.start();
      console.log(`✓ 回调服务器已启动: http://localhost:${this.callbackServer.port}${this.callbackServer.path}`);

      // Step 4: 在浏览器打开授权页面
      console.log('\n[4/6] 打开浏览器进行授权...');
      console.log(`授权 URL: ${authUrl}`);
      console.log('\n请在浏览器中完成以下操作：');
      console.log('  1. 登录阿里巴巴账号');
      console.log('  2. 确认授权 OpenWorkBuddy 访问您的数据');
      console.log('  3. 等待自动跳转...\n');

      await this.openBrowser(authUrl);
      console.log('✓ 浏览器已打开');

      // Step 5: 等待授权回调
      console.log('\n[5/6] 等待授权回调...');
      console.log('（如果浏览器没有自动打开，请手动复制上面的 URL 到浏览器）\n');

      const callbackParams = await serverPromise;
      console.log('✓ 收到授权回调');

      // Step 6: 交换 access token
      console.log('\n[6/6] 交换 access token...');
      const tokenResponse = await this.oauth.handleCallback(
        callbackParams,
        state,
        codeVerifier
      );

      if (!tokenResponse.success) {
        throw new Error('Failed to exchange token');
      }

      // 保存 token
      await this.tokenManager.saveToken(tokenResponse.data);
      console.log('✓ Token 已保存');

      console.log('\n' + '='.repeat(60));
      console.log('✓ 授权完成！| Authorization Complete!');
      console.log('='.repeat(60) + '\n');

      // 显示授权状态
      await this.showAuthStatus();

      return {
        success: true,
        alreadyAuthorized: false,
        tokenData: tokenResponse.data
      };

    } catch (error) {
      console.error('\n' + '='.repeat(60));
      console.error('✗ 授权失败 | Authorization Failed');
      console.error('='.repeat(60));
      console.error(`错误: ${error.message}\n`);

      // 确保服务器已停止
      if (this.callbackServer.isRunning()) {
        this.callbackServer.stop();
      }

      throw error;
    }
  }

  /**
   * 撤销授权
   */
  async revokeAuth() {
    console.log('\n' + '='.repeat(60));
    console.log('撤销授权 | Revoking Authorization');
    console.log('='.repeat(60) + '\n');

    try {
      // 获取当前 token
      const token = await this.tokenManager.loadToken(false);

      if (token && token.access_token) {
        console.log('正在撤销 access token...');
        try {
          await this.oauth.revokeToken(token.access_token, 'access_token');
          console.log('✓ Access token 已撤销');
        } catch (error) {
          console.warn('⚠ 撤销 access token 失败:', error.message);
        }

        if (token.refresh_token) {
          console.log('正在撤销 refresh token...');
          try {
            await this.oauth.revokeToken(token.refresh_token, 'refresh_token');
            console.log('✓ Refresh token 已撤销');
          } catch (error) {
            console.warn('⚠ 撤销 refresh token 失败:', error.message);
          }
        }
      }

      // 删除本地 token
      console.log('正在删除本地 token...');
      await this.tokenManager.deleteToken();
      console.log('✓ 本地 token 已删除');

      console.log('\n' + '='.repeat(60));
      console.log('✓ 授权已撤销 | Authorization Revoked');
      console.log('='.repeat(60) + '\n');

      return { success: true };

    } catch (error) {
      console.error('\n撤销授权失败:', error.message);
      throw error;
    }
  }

  /**
   * 刷新 token
   */
  async refreshAuth() {
    console.log('\n' + '='.repeat(60));
    console.log('刷新 Token | Refreshing Token');
    console.log('='.repeat(60) + '\n');

    try {
      const token = await this.tokenManager.loadToken(false);

      if (!token) {
        throw new Error('未找到 token，请先授权');
      }

      if (!token.refresh_token) {
        throw new Error('未找到 refresh token');
      }

      console.log('正在刷新 token...');
      const newToken = await this.tokenManager.refreshTokenIfNeeded(token);

      if (!newToken) {
        throw new Error('Token 刷新失败');
      }

      console.log('✓ Token 已刷新');

      console.log('\n' + '='.repeat(60));
      console.log('✓ Token 刷新完成 | Token Refreshed');
      console.log('='.repeat(60) + '\n');

      await this.showAuthStatus();

      return {
        success: true,
        tokenData: newToken
      };

    } catch (error) {
      console.error('\n刷新 token 失败:', error.message);
      throw error;
    }
  }

  /**
   * 验证授权状态
   */
  async validateAuth() {
    console.log('\n' + '='.repeat(60));
    console.log('验证授权状态 | Validating Authorization');
    console.log('='.repeat(60) + '\n');

    try {
      const accessToken = await this.tokenManager.getAccessToken();

      if (!accessToken) {
        console.log('✗ 未授权');
        return {
          success: true,
          valid: false,
          message: 'Not authorized'
        };
      }

      console.log('正在验证 access token...');
      const validation = await this.oauth.validateToken(accessToken);

      if (validation.valid) {
        console.log('✓ Token 有效');

        if (validation.data) {
          console.log('\nToken 信息:');
          console.log(`  Client ID: ${validation.data.client_id || 'N/A'}`);
          console.log(`  User ID: ${validation.data.user_id || 'N/A'}`);
          console.log(`  Scope: ${validation.data.scope || 'N/A'}`);
          if (validation.data.expires_in) {
            console.log(`  剩余时间: ${validation.data.expires_in} 秒`);
          }
        }
      } else {
        console.log('✗ Token 无效');
        console.log(`  原因: ${validation.error}`);
      }

      console.log('\n' + '='.repeat(60) + '\n');

      return validation;

    } catch (error) {
      console.error('\n验证失败:', error.message);
      throw error;
    }
  }

  /**
   * 在浏览器中打开 URL
   */
  async openBrowser(url) {
    const platform = process.platform;
    let command;

    if (platform === 'darwin') {
      command = `open "${url}"`;
    } else if (platform === 'win32') {
      command = `start "" "${url}"`;
    } else {
      command = `xdg-open "${url}"`;
    }

    try {
      await execAsync(command);
    } catch (error) {
      console.warn('无法自动打开浏览器，请手动复制 URL');
    }
  }

  /**
   * 显示连接按钮提示（用于 CLI）
   */
  showConnectPrompt() {
    console.log('\n' + '='.repeat(60));
    console.log('连接阿里巴巴国际站 | Connect to Alibaba.com');
    console.log('='.repeat(60));
    console.log('\n运行以下命令开始授权：');
    console.log('  node plugins/alibaba-intl/auth-cli.js\n');
    console.log('或者在代码中调用：');
    console.log('  await oauthUI.startAuthFlow();\n');
    console.log('='.repeat(60) + '\n');
  }

  /**
   * 显示授权信息摘要
   */
  async showAuthSummary() {
    const tokenInfo = await this.tokenManager.getTokenInfo();

    if (tokenInfo.authorized) {
      return {
        status: '✓ 已连接',
        connected: true,
        expiresIn: tokenInfo.expires_in,
        canRefresh: tokenInfo.has_refresh_token
      };
    } else {
      return {
        status: '✗ 未连接',
        connected: false,
        message: '点击"连接 Alibaba.com"按钮进行授权'
      };
    }
  }
}

module.exports = OAuthUI;
