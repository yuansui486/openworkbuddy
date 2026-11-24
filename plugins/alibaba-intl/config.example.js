/**
 * 阿里巴巴国际站插件配置示例
 * Alibaba International Plugin Configuration Example
 *
 * 复制此文件为 config.js 并根据需要修改配置
 * Copy this file to config.js and modify as needed
 */

module.exports = {
  // ========== 基础配置 ==========

  /**
   * 数据获取模式
   * Data fetching mode
   *
   * - 'oauth': 使用 OAuth 授权后的真实 API（推荐，需先授权）
   * - 'mock': 使用模拟数据（默认，适合开发测试）
   * - 'scraping': 网页抓取（实验性，可能失效）
   * - 'api': 使用 API 凭证（需要 apiKey 和 apiSecret）
   */
  mode: 'oauth',

  /**
   * 是否启用 OAuth 授权
   * Enable OAuth authorization
   */
  enableOAuth: true,

  /**
   * API 基础 URL
   * API base URL
   */
  baseUrl: 'https://www.alibaba.com',

  /**
   * 请求超时时间（毫秒）
   * Request timeout in milliseconds
   */
  timeout: 30000,

  /**
   * 是否启用缓存
   * Enable cache
   */
  enableCache: true,

  /**
   * 缓存时长（毫秒）
   * Cache duration in milliseconds
   */
  cacheDuration: 3600000, // 1 小时 / 1 hour

  // ========== OAuth 配置 ==========

  oauth: {
    /**
     * 应用场景标识
     * Application scene identifier
     *
     * 类似 Accio Work 的 'acciowork'，这是你的应用标识
     * Similar to Accio Work's 'acciowork', this is your app identifier
     */
    appScene: 'openworkbuddy',

    /**
     * 客户端 ID（如果阿里巴巴分配了）
     * Client ID (if assigned by Alibaba)
     */
    clientId: process.env.ALIBABA_OAUTH_CLIENT_ID || '',

    /**
     * 客户端密钥（如果阿里巴巴分配了）
     * Client Secret (if assigned by Alibaba)
     */
    clientSecret: process.env.ALIBABA_OAUTH_CLIENT_SECRET || '',

    /**
     * 授权端点
     * Authorization endpoint
     *
     * 默认值通常无需修改
     * Default value usually doesn't need to be changed
     */
    authUrl: 'https://login.alibaba.com/v2/common_second_part_login.htm',

    /**
     * 回调网关（阿里巴巴 MCP 网关）
     * Callback gateway (Alibaba MCP Gateway)
     */
    callbackGateway: 'https://phoenix-gw.alibaba.com/mcp/alibaba/callback',

    /**
     * Token 端点（推测）
     * Token endpoint (inferred)
     */
    tokenUrl: 'https://phoenix-gw.alibaba.com/mcp/alibaba/token',

    /**
     * 本地回调服务器端口
     * Local callback server port
     *
     * 如果端口被占用，可以修改为其他端口（如 3001, 8080 等）
     * Change to another port if occupied (e.g., 3001, 8080, etc.)
     */
    localCallbackPort: 3000,

    /**
     * 本地回调路径
     * Local callback path
     */
    localCallbackPath: '/callback',

    /**
     * 是否使用 PKCE（Proof Key for Code Exchange）
     * Use PKCE (Proof Key for Code Exchange)
     *
     * 推荐启用以提高安全性
     * Recommended to enable for better security
     */
    usePKCE: true,

    /**
     * 授权范围
     * Authorization scopes
     */
    scopes: ['read', 'write']
  },

  // ========== Token 管理配置 ==========

  tokenStorage: {
    /**
     * Token 存储目录（相对于插件目录）
     * Token storage directory (relative to plugin directory)
     */
    storageDir: '.auth',

    /**
     * 是否加密存储 Token
     * Encrypt token storage
     *
     * 强烈推荐启用以保护用户凭证
     * Strongly recommended to enable to protect user credentials
     */
    enableEncryption: true,

    /**
     * 是否自动刷新 Token
     * Auto-refresh token
     */
    autoRefresh: true,

    /**
     * 提前刷新阈值（秒）
     * Refresh threshold in seconds
     *
     * Token 过期前多久开始刷新
     * How long before expiry to start refreshing
     */
    refreshThreshold: 300 // 5 分钟 / 5 minutes
  },

  // ========== API 模式配置（向后兼容）==========

  /**
   * API Key（仅 API 模式需要）
   * API Key (only for API mode)
   */
  apiKey: process.env.ALIBABA_API_KEY || '',

  /**
   * API Secret（仅 API 模式需要）
   * API Secret (only for API mode)
   */
  apiSecret: process.env.ALIBABA_API_SECRET || '',

  /**
   * 请求失败重试次数
   * Retry attempts on request failure
   */
  retryAttempts: 3,

  /**
   * 重试延迟（毫秒）
   * Retry delay in milliseconds
   */
  retryDelay: 1000,

  /**
   * 是否输出详细日志
   * Output verbose logs
   */
  verbose: false,

  /**
   * 速率限制配置（用于 API 模式）
   * Rate limiting configuration (for API mode)
   */
  rateLimit: {
    maxRequests: 100,  // 每个时间窗口最大请求数
    windowMs: 60000    // 时间窗口（毫秒）
  }
};
