const https = require('https');
const http = require('http');

/**
 * Phoenix Gateway 客户端
 * 基于 Accio Desktop 的实现
 *
 * API架构:
 * - POST /api/newton/stores/:id/accounts/:accountId/auth  → 获取authUrl
 * - GET  /api/newton/stores/:id/status                     → 轮询状态
 * - DELETE /api/newton/stores/:id/accounts/:accountId      → 断开连接
 */
class PhoenixGatewayClient {
  constructor(config = {}) {
    // Phoenix Gateway 配置
    this.gatewayBaseUrl = config.gatewayBaseUrl || 'https://phoenix-gw.alibaba.com';

    // 连接器ID（阿里巴巴国际站）
    this.connectorId = config.connectorId || 'alibaba-international';

    // 账户ID（默认使用default）
    this.defaultAccountId = config.accountId || 'default';

    // 轮询配置
    this.pollInterval = config.pollInterval || 3000;  // 3秒
    this.pollTimeout = config.pollTimeout || 30000;   // 30秒超时

    // Accio 认证模块（用于获取token）
    this.accioAuth = config.accioAuth || null;

    // 状态存储
    this.accountStatuses = new Map();
    this.pollTimers = new Map();
  }

  /**
   * 启动授权流程
   * @param {string} accountId - 账户ID
   * @param {object} credentials - 凭证（可选）
   * @returns {Promise<{authUrl: string}>}
   */
  async startAuth(accountId = null, credentials = {}) {
    accountId = accountId || this.defaultAccountId;

    const path = `/api/newton/stores/${this.connectorId}/accounts/${accountId}/auth`;
    const data = JSON.stringify({ credentials });

    console.log(`[PhoenixGateway] Starting auth for ${this.connectorId}/${accountId}`);

    const response = await this._request('POST', path, data);

    if (!response.authUrl) {
      throw new Error('No authUrl returned from gateway');
    }

    console.log(`[PhoenixGateway] Auth URL received`);
    return response;
  }

  /**
   * 获取授权状态
   * @returns {Promise<{stores: Array}>}
   */
  async getStatus() {
    const path = `/api/newton/stores/${this.connectorId}/status`;

    const response = await this._request('GET', path);

    // 更新本地状态缓存
    if (response.stores && Array.isArray(response.stores)) {
      response.stores.forEach(store => {
        if (store.accounts && Array.isArray(store.accounts)) {
          store.accounts.forEach(account => {
            this.accountStatuses.set(account.accountId, account.status);
          });
        }
      });
    }

    return response;
  }

  /**
   * 开始轮询状态
   * @param {string} accountId - 账户ID
   * @param {Function} onStatusChange - 状态变化回调
   * @returns {Promise<string>} 返回最终状态
   */
  async pollStatus(accountId = null, onStatusChange = null) {
    accountId = accountId || this.defaultAccountId;

    return new Promise((resolve, reject) => {
      const startTime = Date.now();
      let lastStatus = this.accountStatuses.get(accountId) || 'unknown';

      console.log(`[PhoenixGateway] Start polling for ${accountId}`);

      const poll = async () => {
        try {
          // 检查超时
          if (Date.now() - startTime > this.pollTimeout) {
            this.stopPolling(accountId);
            reject(new Error('Authorization timeout'));
            return;
          }

          // 获取状态
          const response = await this.getStatus();
          const currentStatus = this.accountStatuses.get(accountId);

          console.log(`[PhoenixGateway] Poll result: ${accountId} = ${currentStatus}`);

          // 检测状态变化
          if (currentStatus !== lastStatus) {
            console.log(`[PhoenixGateway] Status changed: ${lastStatus} → ${currentStatus}`);
            lastStatus = currentStatus;

            if (onStatusChange) {
              onStatusChange(currentStatus);
            }
          }

          // 检查是否完成
          if (currentStatus === 'connected') {
            this.stopPolling(accountId);
            console.log(`[PhoenixGateway] Authorization successful`);
            resolve(currentStatus);
            return;
          }

          if (currentStatus === 'unauthorized' && lastStatus === 'connecting') {
            this.stopPolling(accountId);
            console.log(`[PhoenixGateway] Authorization failed`);
            reject(new Error('Authorization failed'));
            return;
          }

          // 继续轮询
          const timer = setTimeout(poll, this.pollInterval);
          this.pollTimers.set(accountId, timer);

        } catch (error) {
          console.error(`[PhoenixGateway] Poll error:`, error.message);

          // 503错误继续重试，其他错误停止
          if (error.status !== 503) {
            this.stopPolling(accountId);
            reject(error);
          } else {
            const timer = setTimeout(poll, this.pollInterval);
            this.pollTimers.set(accountId, timer);
          }
        }
      };

      // 立即开始第一次轮询
      poll();
    });
  }

  /**
   * 停止轮询
   * @param {string} accountId - 账户ID
   */
  stopPolling(accountId = null) {
    accountId = accountId || this.defaultAccountId;

    const timer = this.pollTimers.get(accountId);
    if (timer) {
      clearTimeout(timer);
      this.pollTimers.delete(accountId);
      console.log(`[PhoenixGateway] Stopped polling for ${accountId}`);
    }
  }

  /**
   * 断开连接
   * @param {string} accountId - 账户ID
   */
  async disconnect(accountId = null) {
    accountId = accountId || this.defaultAccountId;

    const path = `/api/newton/stores/${this.connectorId}/accounts/${accountId}`;

    console.log(`[PhoenixGateway] Disconnecting ${accountId}`);

    await this._request('DELETE', path);
    this.accountStatuses.delete(accountId);
    this.stopPolling(accountId);
  }

  /**
   * HTTP请求封装
   * @private
   */
  async _request(method, path, body = null) {
    // 获取Accio认证token
    let accioToken = null;
    if (this.accioAuth) {
      try {
        accioToken = await this.accioAuth.getToken();
      } catch (error) {
        console.warn('[PhoenixGateway] Failed to get Accio token:', error.message);
      }
    }

    return new Promise((resolve, reject) => {
      const url = new URL(this.gatewayBaseUrl + path);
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

      // 添加Accio认证token
      if (accioToken) {
        options.headers['Authorization'] = `Bearer ${accioToken}`;
      }

      if (body) {
        options.headers['Content-Length'] = Buffer.byteLength(body);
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

      if (body) {
        req.write(body);
      }

      req.end();
    });
  }
}

module.exports = PhoenixGatewayClient;
