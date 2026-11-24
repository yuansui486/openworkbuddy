const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

/**
 * Token 管理器
 * Token Manager
 *
 * 负责 OAuth Token 的安全存储、自动刷新和过期管理
 */
class TokenManager {
  constructor(config = {}) {
    // 存储路径
    this.storageDir = config.storageDir || path.join(__dirname, '.auth');
    this.tokenFile = config.tokenFile || 'token.json';
    this.tokenPath = path.join(this.storageDir, this.tokenFile);

    // 加密配置
    this.enableEncryption = config.enableEncryption !== false;
    this.encryptionKey = config.encryptionKey || this.getDefaultEncryptionKey();

    // Token 自动刷新配置
    this.autoRefresh = config.autoRefresh !== false;
    this.refreshThreshold = config.refreshThreshold || 300; // 提前 5 分钟刷新

    // OAuth 实例（用于刷新 token）
    this.oauth = config.oauth || null;

    // 确保存储目录存在
    this.ensureStorageDir();
  }

  /**
   * 确保存储目录存在
   */
  ensureStorageDir() {
    if (!fs.existsSync(this.storageDir)) {
      fs.mkdirSync(this.storageDir, { recursive: true, mode: 0o700 });
      console.log(`[TokenManager] Created storage directory: ${this.storageDir}`);
    }
  }

  /**
   * 获取默认加密密钥（基于机器 ID）
   */
  getDefaultEncryptionKey() {
    // 在生产环境中，应该使用更安全的方式生成密钥
    // 例如：从环境变量读取，或使用系统密钥链
    const machineId = require('os').hostname() + require('os').userInfo().username;
    return crypto.createHash('sha256').update(machineId).digest('hex').slice(0, 32);
  }

  /**
   * 加密数据
   */
  encrypt(data) {
    if (!this.enableEncryption) {
      return data;
    }

    try {
      const iv = crypto.randomBytes(16);
      const cipher = crypto.createCipheriv('aes-256-cbc', Buffer.from(this.encryptionKey), iv);

      let encrypted = cipher.update(data, 'utf8', 'hex');
      encrypted += cipher.final('hex');

      // 返回 IV + 加密数据
      return iv.toString('hex') + ':' + encrypted;
    } catch (error) {
      console.error('[TokenManager] Encryption error:', error.message);
      throw new Error('Failed to encrypt token data');
    }
  }

  /**
   * 解密数据
   */
  decrypt(encryptedData) {
    if (!this.enableEncryption) {
      return encryptedData;
    }

    try {
      const parts = encryptedData.split(':');
      if (parts.length !== 2) {
        throw new Error('Invalid encrypted data format');
      }

      const iv = Buffer.from(parts[0], 'hex');
      const encrypted = parts[1];

      const decipher = crypto.createDecipheriv('aes-256-cbc', Buffer.from(this.encryptionKey), iv);

      let decrypted = decipher.update(encrypted, 'hex', 'utf8');
      decrypted += decipher.final('utf8');

      return decrypted;
    } catch (error) {
      console.error('[TokenManager] Decryption error:', error.message);
      throw new Error('Failed to decrypt token data');
    }
  }

  /**
   * 保存 token
   * @param {object} tokenData - Token 数据
   * @param {string} tokenData.access_token - Access token
   * @param {string} tokenData.refresh_token - Refresh token（可选）
   * @param {number} tokenData.expires_in - 过期时间（秒）
   * @param {string} tokenData.token_type - Token 类型
   * @param {string} tokenData.scope - 授权范围
   */
  async saveToken(tokenData) {
    try {
      // 计算过期时间戳
      const expiresAt = tokenData.expires_in
        ? Date.now() + (tokenData.expires_in * 1000)
        : null;

      const dataToSave = {
        access_token: tokenData.access_token,
        refresh_token: tokenData.refresh_token || null,
        token_type: tokenData.token_type || 'Bearer',
        scope: tokenData.scope || null,
        expires_in: tokenData.expires_in || null,
        expires_at: expiresAt,
        created_at: Date.now(),
        updated_at: Date.now()
      };

      // 序列化数据
      const jsonData = JSON.stringify(dataToSave, null, 2);

      // 加密数据
      const encryptedData = this.encrypt(jsonData);

      // 写入文件
      fs.writeFileSync(this.tokenPath, encryptedData, { mode: 0o600 });

      console.log('[TokenManager] Token saved successfully');
      console.log(`[TokenManager] Access token expires at: ${expiresAt ? new Date(expiresAt).toISOString() : 'unknown'}`);

      return {
        success: true,
        data: dataToSave
      };
    } catch (error) {
      console.error('[TokenManager] Save token error:', error.message);
      throw new Error(`Failed to save token: ${error.message}`);
    }
  }

  /**
   * 加载 token
   * @param {boolean} autoRefresh - 是否自动刷新过期的 token
   * @returns {object|null} - Token 数据或 null
   */
  async loadToken(autoRefresh = true) {
    try {
      // 检查文件是否存在
      if (!fs.existsSync(this.tokenPath)) {
        console.log('[TokenManager] No token file found');
        return null;
      }

      // 读取文件
      const encryptedData = fs.readFileSync(this.tokenPath, 'utf8');

      // 解密数据
      const jsonData = this.decrypt(encryptedData);

      // 解析 JSON
      const tokenData = JSON.parse(jsonData);

      console.log('[TokenManager] Token loaded successfully');

      // 检查 token 是否过期
      if (this.isTokenExpired(tokenData)) {
        console.log('[TokenManager] Token is expired');

        if (autoRefresh && this.autoRefresh && tokenData.refresh_token) {
          console.log('[TokenManager] Attempting to refresh token...');
          return await this.refreshTokenIfNeeded(tokenData);
        }

        return null;
      }

      // 检查是否需要提前刷新
      if (autoRefresh && this.autoRefresh && this.shouldRefresh(tokenData)) {
        console.log('[TokenManager] Token will expire soon, refreshing...');
        return await this.refreshTokenIfNeeded(tokenData);
      }

      return tokenData;
    } catch (error) {
      console.error('[TokenManager] Load token error:', error.message);
      return null;
    }
  }

  /**
   * 检查 token 是否过期
   */
  isTokenExpired(tokenData) {
    if (!tokenData || !tokenData.expires_at) {
      return false; // 如果没有过期时间，假设没有过期
    }

    return Date.now() >= tokenData.expires_at;
  }

  /**
   * 检查是否应该刷新 token（提前刷新）
   */
  shouldRefresh(tokenData) {
    if (!tokenData || !tokenData.expires_at || !tokenData.refresh_token) {
      return false;
    }

    const timeUntilExpiry = tokenData.expires_at - Date.now();
    const thresholdMs = this.refreshThreshold * 1000;

    return timeUntilExpiry <= thresholdMs;
  }

  /**
   * 刷新 token（如果需要）
   */
  async refreshTokenIfNeeded(tokenData) {
    if (!this.oauth) {
      console.error('[TokenManager] OAuth instance not configured for token refresh');
      return null;
    }

    if (!tokenData.refresh_token) {
      console.error('[TokenManager] No refresh token available');
      return null;
    }

    try {
      console.log('[TokenManager] Refreshing token...');

      const response = await this.oauth.refreshToken(tokenData.refresh_token);

      if (!response.success || !response.data) {
        throw new Error('Token refresh failed');
      }

      // 保存新的 token
      await this.saveToken(response.data);

      console.log('[TokenManager] Token refreshed successfully');

      return await this.loadToken(false); // 重新加载，但不再自动刷新
    } catch (error) {
      console.error('[TokenManager] Token refresh error:', error.message);

      // 刷新失败，删除旧 token
      await this.deleteToken();

      return null;
    }
  }

  /**
   * 删除 token
   */
  async deleteToken() {
    try {
      if (fs.existsSync(this.tokenPath)) {
        fs.unlinkSync(this.tokenPath);
        console.log('[TokenManager] Token deleted successfully');
      }

      return { success: true };
    } catch (error) {
      console.error('[TokenManager] Delete token error:', error.message);
      throw new Error(`Failed to delete token: ${error.message}`);
    }
  }

  /**
   * 检查是否已授权
   */
  async isAuthorized() {
    const token = await this.loadToken(true);
    return token !== null && token.access_token !== null;
  }

  /**
   * 获取有效的 access token
   */
  async getAccessToken() {
    const token = await this.loadToken(true);
    return token ? token.access_token : null;
  }

  /**
   * 获取 token 信息（不包含敏感信息）
   */
  async getTokenInfo() {
    const token = await this.loadToken(false);

    if (!token) {
      return {
        authorized: false
      };
    }

    const now = Date.now();
    const expiresIn = token.expires_at ? Math.floor((token.expires_at - now) / 1000) : null;
    const isExpired = this.isTokenExpired(token);

    return {
      authorized: !isExpired,
      token_type: token.token_type,
      scope: token.scope,
      expires_in: expiresIn,
      expires_at: token.expires_at,
      created_at: token.created_at,
      has_refresh_token: !!token.refresh_token
    };
  }

  /**
   * 清除所有存储的数据
   */
  async clearAll() {
    try {
      if (fs.existsSync(this.storageDir)) {
        fs.rmSync(this.storageDir, { recursive: true, force: true });
        console.log('[TokenManager] All token data cleared');
      }

      // 重新创建存储目录
      this.ensureStorageDir();

      return { success: true };
    } catch (error) {
      console.error('[TokenManager] Clear all error:', error.message);
      throw new Error(`Failed to clear token data: ${error.message}`);
    }
  }

  /**
   * 验证 token 文件完整性
   */
  async verifyIntegrity() {
    try {
      const token = await this.loadToken(false);

      if (!token) {
        return {
          valid: false,
          error: 'Token file not found or corrupted'
        };
      }

      // 检查必需字段
      const requiredFields = ['access_token', 'created_at'];
      for (const field of requiredFields) {
        if (!token[field]) {
          return {
            valid: false,
            error: `Missing required field: ${field}`
          };
        }
      }

      return {
        valid: true,
        token_info: await this.getTokenInfo()
      };
    } catch (error) {
      return {
        valid: false,
        error: error.message
      };
    }
  }
}

module.exports = TokenManager;
