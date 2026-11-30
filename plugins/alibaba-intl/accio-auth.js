const https = require('https');
const http = require('http');
const fs = require('fs');
const path = require('path');

/**
 * Accio 账号认证模块
 * 支持手机号+验证码登录（自动注册）
 */
class AccioAuth {
  constructor(config = {}) {
    // Accio 登录端点（从Accio Desktop 0.39.3逆向分析获得）
    this.loginBaseUrl = config.loginBaseUrl || 'https://www.accio-ai.com';

    // Token 存储路径
    this.tokenFile = config.tokenFile || path.join(__dirname, '.auth', 'accio-token.json');

    // 确保目录存在
    const dir = path.dirname(this.tokenFile);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    // 当前 token
    this.token = null;
    this.tokenExpiry = null;
  }

  /**
   * 发送验证码到手机
   * @param {string} phone - 手机号（带国家码，如：+86 13800138000 或 13800138000）
   * @returns {Promise<{success: boolean, message?: string, error?: string}>}
   */
  async sendVerificationCode(phone) {
    try {
      console.log('[AccioAuth] Sending verification code to:', phone);

      // 格式化手机号
      const formattedPhone = this._formatPhone(phone);

      // 调用 Accio 发送验证码 API
      // API端点从Accio Desktop 0.39.3逆向分析获得
      const response = await this._request('POST', '/api/mobileBind/sendCode', {
        mobile: formattedPhone
      });

      console.log('[AccioAuth] Verification code sent');
      return {
        success: true,
        message: 'Verification code sent successfully',
        phone: formattedPhone
      };
    } catch (error) {
      console.error('[AccioAuth] Failed to send verification code:', error.message);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * 验证码登录（自动注册）
   * @param {string} phone - 手机号
   * @param {string} code - 验证码
   * @returns {Promise<{success: boolean, token?: string, isNewUser?: boolean, error?: string}>}
   */
  async loginWithCode(phone, code) {
    try {
      console.log('[AccioAuth] Logging in with verification code...');

      // 格式化手机号
      const formattedPhone = this._formatPhone(phone);

      // 调用 Accio 验证码登录 API
      // API端点从Accio Desktop 0.39.3逆向分析获得
      const response = await this._request('POST', '/api/mobileBind/bindForLogin', {
        mobile: formattedPhone,
        code: code
      });

      if (response.token || response.accessToken) {
        this.token = response.token || response.accessToken;
        this.tokenExpiry = response.expiresAt || Date.now() + 24 * 60 * 60 * 1000; // 默认24小时

        // 保存 token
        await this.saveToken();

        const isNewUser = response.isNewUser || false;
        console.log(`[AccioAuth] Login successful${isNewUser ? ' (new user registered)' : ''}`);

        return {
          success: true,
          token: this.token,
          expiresAt: this.tokenExpiry,
          isNewUser: isNewUser,
          userId: response.userId || response.user?.id
        };
      } else {
        throw new Error('No token returned from login');
      }
    } catch (error) {
      console.error('[AccioAuth] Login failed:', error.message);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * 传统邮箱+密码登录（备用方式）
   * @param {string} email - 邮箱
   * @param {string} password - 密码
   * @returns {Promise<{success: boolean, token?: string, error?: string}>}
   */
  async login(email, password) {
    try {
      console.log('[AccioAuth] Logging in with email/password...');

      // 调用 Accio 登录 API
      const response = await this._request('POST', '/api/auth/login', {
        email,
        password
      });

      if (response.token || response.accessToken) {
        this.token = response.token || response.accessToken;
        this.tokenExpiry = response.expiresAt || Date.now() + 24 * 60 * 60 * 1000;

        // 保存 token
        await this.saveToken();

        console.log('[AccioAuth] Login successful');
        return {
          success: true,
          token: this.token,
          expiresAt: this.tokenExpiry
        };
      } else {
        throw new Error('No token returned from login');
      }
    } catch (error) {
      console.error('[AccioAuth] Login failed:', error.message);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * 格式化手机号
   * @private
   */
  _formatPhone(phone) {
    // 移除空格、横线等
    let formatted = phone.replace(/[\s\-()]/g, '');

    // 如果没有国家码，默认添加+86（中国）
    if (!formatted.startsWith('+')) {
      // 如果是11位数字，认为是中国手机号
      if (/^\d{11}$/.test(formatted)) {
        formatted = '+86' + formatted;
      } else {
        // 否则尝试智能识别
        formatted = '+' + formatted;
      }
    }

    return formatted;
  }

  /**
   * 获取当前有效的 token
   * @returns {Promise<string|null>}
   */
  async getToken() {
    // 如果内存中有 token 且未过期，直接返回
    if (this.token && this.tokenExpiry && Date.now() < this.tokenExpiry) {
      return this.token;
    }

    // 尝试从文件加载
    try {
      const data = await this.loadToken();
      if (data && data.token && data.expiresAt && Date.now() < data.expiresAt) {
        this.token = data.token;
        this.tokenExpiry = data.expiresAt;
        return this.token;
      }
    } catch (error) {
      console.log('[AccioAuth] No valid token found');
    }

    return null;
  }

  /**
   * 检查是否已登录
   * @returns {Promise<boolean>}
   */
  async isLoggedIn() {
    const token = await this.getToken();
    return token !== null;
  }

  /**
   * 登出
   */
  async logout() {
    this.token = null;
    this.tokenExpiry = null;

    // 删除 token 文件
    try {
      if (fs.existsSync(this.tokenFile)) {
        fs.unlinkSync(this.tokenFile);
      }
    } catch (error) {
      console.error('[AccioAuth] Failed to delete token file:', error.message);
    }

    console.log('[AccioAuth] Logged out');
  }

  /**
   * 保存 token 到文件
   * @private
   */
  async saveToken() {
    const data = {
      token: this.token,
      expiresAt: this.tokenExpiry,
      savedAt: new Date().toISOString()
    };

    try {
      fs.writeFileSync(this.tokenFile, JSON.stringify(data, null, 2));
      console.log('[AccioAuth] Token saved');
    } catch (error) {
      console.error('[AccioAuth] Failed to save token:', error.message);
    }
  }

  /**
   * 从文件加载 token
   * @private
   */
  async loadToken() {
    try {
      if (fs.existsSync(this.tokenFile)) {
        const content = fs.readFileSync(this.tokenFile, 'utf8');
        return JSON.parse(content);
      }
    } catch (error) {
      console.error('[AccioAuth] Failed to load token:', error.message);
    }
    return null;
  }

  /**
   * HTTP 请求封装
   * @private
   */
  async _request(method, path, body = null) {
    return new Promise((resolve, reject) => {
      const url = new URL(this.loginBaseUrl + path);
      const isHttps = url.protocol === 'https:';
      const client = isHttps ? https : http;

      const options = {
        method,
        hostname: url.hostname,
        port: url.port || (isHttps ? 443 : 80),
        path: url.pathname + url.search,
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'OpenWorkBuddy/1.0'
        }
      };

      const bodyStr = body ? JSON.stringify(body) : null;
      if (bodyStr) {
        options.headers['Content-Length'] = Buffer.byteLength(bodyStr);
      }

      const req = client.request(options, (res) => {
        let data = '';

        res.on('data', (chunk) => {
          data += chunk;
        });

        res.on('end', () => {
          try {
            const response = JSON.parse(data);

            if (res.statusCode >= 200 && res.statusCode < 300) {
              resolve(response);
            } else {
              const error = new Error(response.message || `HTTP ${res.statusCode}`);
              error.status = res.statusCode;
              error.response = response;
              reject(error);
            }
          } catch (error) {
            reject(new Error(`Failed to parse response: ${data}`));
          }
        });
      });

      req.on('error', (error) => {
        reject(error);
      });

      if (bodyStr) {
        req.write(bodyStr);
      }

      req.end();
    });
  }
}

module.exports = AccioAuth;
