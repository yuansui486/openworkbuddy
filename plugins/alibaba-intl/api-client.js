const https = require('https');
const http = require('http');
const { URL } = require('url');
const crypto = require('crypto');

/**
 * 阿里巴巴国际站 API 客户端
 * Alibaba International API Client
 *
 * 注意：阿里巴巴国际站目前没有公开的官方 API
 * 本客户端提供三种数据获取模式：
 * 1. Mock 模式 - 使用模拟数据（默认）
 * 2. Web Scraping 模式 - 通过网页抓取获取数据（实验性）
 * 3. API 模式 - 预留给未来可能的官方 API 或第三方 API
 */
class AlibabaApiClient {
  constructor(config = {}) {
    this.apiKey = config.apiKey || '';
    this.apiSecret = config.apiSecret || '';
    this.baseUrl = config.baseUrl || 'https://www.alibaba.com';
    this.timeout = config.timeout || 30000;
    this.retryAttempts = config.retryAttempts || 3;
    this.retryDelay = config.retryDelay || 1000;
    this.mode = config.mode || 'mock'; // 'mock' | 'scraping' | 'api'

    // 默认请求头
    this.defaultHeaders = {
      'User-Agent': 'OpenWorkBuddy/1.0',
      'Accept': 'application/json',
      'Accept-Language': 'en-US,en;q=0.9'
    };
  }

  /**
   * HTTP/HTTPS 请求封装
   */
  async request(options) {
    return new Promise((resolve, reject) => {
      const url = new URL(options.url);
      const protocol = url.protocol === 'https:' ? https : http;

      const reqOptions = {
        hostname: url.hostname,
        port: url.port,
        path: url.pathname + url.search,
        method: options.method || 'GET',
        headers: {
          ...this.defaultHeaders,
          ...options.headers
        },
        timeout: this.timeout
      };

      const req = protocol.request(reqOptions, (res) => {
        let data = '';

        res.on('data', (chunk) => {
          data += chunk;
        });

        res.on('end', () => {
          try {
            const result = {
              status: res.statusCode,
              headers: res.headers,
              data: data
            };

            // 尝试解析 JSON
            if (res.headers['content-type']?.includes('application/json')) {
              try {
                result.data = JSON.parse(data);
              } catch (e) {
                // 保持原始字符串
              }
            }

            if (res.statusCode >= 200 && res.statusCode < 300) {
              resolve(result);
            } else {
              reject(new Error(`HTTP ${res.statusCode}: ${data.substring(0, 200)}`));
            }
          } catch (error) {
            reject(error);
          }
        });
      });

      req.on('error', reject);
      req.on('timeout', () => {
        req.destroy();
        reject(new Error('Request timeout'));
      });

      // 发送请求体
      if (options.data) {
        const postData = typeof options.data === 'string'
          ? options.data
          : JSON.stringify(options.data);
        req.write(postData);
      }

      req.end();
    });
  }

  /**
   * 生成认证头
   */
  generateAuthHeader(method, url) {
    if (!this.apiKey || !this.apiSecret) {
      throw new Error('API credentials not configured');
    }

    const timestamp = Date.now();
    const nonce = crypto.randomBytes(16).toString('hex');

    // 生成签名
    const signString = `${method.toUpperCase()}${url}${timestamp}${nonce}`;
    const signature = crypto
      .createHmac('sha256', this.apiSecret)
      .update(signString)
      .digest('hex');

    return `Bearer ${this.apiKey}:${signature}:${timestamp}:${nonce}`;
  }

  /**
   * 处理响应错误
   */
  async handleResponseError(error, attempt, originalOptions) {
    if (error.message.includes('429')) {
      // 处理速率限制
      const retryAfter = 60;
      console.warn(`[AlibabaApiClient] Rate limited, retry after ${retryAfter}s`);

      await this.sleep(retryAfter * 1000);
      return this.requestWithRetry(originalOptions, attempt);
    }

    throw error;
  }

  /**
   * 带重试的请求方法
   */
  async requestWithRetry(options, attempt = 1) {
    try {
      // 添加认证头
      if (this.mode === 'api' && this.apiKey) {
        options.headers = options.headers || {};
        options.headers['Authorization'] = this.generateAuthHeader(
          options.method || 'GET',
          options.url
        );
      }

      const response = await this.request(options);
      return this.normalizeResponse(response.data);
    } catch (error) {
      if (attempt < this.retryAttempts) {
        console.warn(`[AlibabaApiClient] Request failed, retrying (${attempt}/${this.retryAttempts})...`);
        await this.sleep(this.retryDelay * attempt);
        return this.requestWithRetry(options, attempt + 1);
      }

      // 尝试错误处理（如速率限制）
      try {
        return await this.handleResponseError(error, attempt, options);
      } catch (finalError) {
        throw finalError;
      }
    }
  }

  /**
   * 标准化响应格式
   */
  normalizeResponse(data) {
    // 确保返回统一的格式
    if (data && typeof data === 'object') {
      return {
        success: data.success !== false,
        data: data.data || data,
        meta: {
          timestamp: Date.now(),
          mode: this.mode
        }
      };
    }

    return {
      success: true,
      data: data,
      meta: {
        timestamp: Date.now(),
        mode: this.mode
      }
    };
  }

  /**
   * 搜索供应商
   */
  async searchSuppliers(params) {
    const { keyword, category, country, page = 1, pageSize = 20 } = params;

    if (this.mode === 'api') {
      // API 模式 - 调用真实 API
      const queryParams = new URLSearchParams({ keyword, category, country, page, pageSize }).toString();
      return this.requestWithRetry({
        method: 'GET',
        url: `${this.baseUrl}/api/v1/suppliers/search?${queryParams}`
      });
    } else if (this.mode === 'scraping') {
      // Web Scraping 模式
      return this.scrapeSuppliers(keyword, page);
    } else {
      // Mock 模式
      throw new Error('Mock mode should be handled by the plugin class');
    }
  }

  /**
   * 获取供应商详情
   */
  async getSupplierInfo(supplierId) {
    if (this.mode === 'api') {
      return this.requestWithRetry({
        method: 'GET',
        url: `${this.baseUrl}/api/v1/suppliers/${supplierId}`
      });
    } else if (this.mode === 'scraping') {
      return this.scrapeSupplierInfo(supplierId);
    } else {
      throw new Error('Mock mode should be handled by the plugin class');
    }
  }

  /**
   * 搜索产品
   */
  async searchProducts(params) {
    const { keyword, minPrice, maxPrice, sortBy = 'relevance', page = 1, pageSize = 20 } = params;

    if (this.mode === 'api') {
      const queryParams = new URLSearchParams({ keyword, minPrice, maxPrice, sortBy, page, pageSize }).toString();
      return this.requestWithRetry({
        method: 'GET',
        url: `${this.baseUrl}/api/v1/products/search?${queryParams}`
      });
    } else if (this.mode === 'scraping') {
      return this.scrapeProducts(keyword, page);
    } else {
      throw new Error('Mock mode should be handled by the plugin class');
    }
  }

  /**
   * 价格对比
   */
  async comparePrice(productIds) {
    if (this.mode === 'api') {
      return this.requestWithRetry({
        method: 'POST',
        url: `${this.baseUrl}/api/v1/products/compare`,
        data: { productIds },
        headers: {
          'Content-Type': 'application/json'
        }
      });
    } else {
      throw new Error('Price comparison not available in scraping mode');
    }
  }

  /**
   * Web Scraping - 搜索供应商
   * 注意：这是一个实验性功能，可能会因为网站结构变化而失效
   */
  async scrapeSuppliers(keyword, page = 1) {
    console.warn('[AlibabaApiClient] Using web scraping mode (experimental)');

    try {
      const searchUrl = `${this.baseUrl}/trade/search?tab=suppliers&SearchText=${encodeURIComponent(keyword)}&page=${page}`;
      await this.request({
        method: 'GET',
        url: searchUrl
      });

      // 这里需要使用 cheerio 或其他 HTML 解析库来解析页面
      // 由于网页结构复杂且经常变化，这只是一个框架

      console.warn('[AlibabaApiClient] Web scraping not fully implemented');

      return {
        success: true,
        data: {
          suppliers: [],
          total: 0,
          page,
          keyword,
          notice: 'Web scraping mode is experimental and not fully implemented'
        }
      };
    } catch (error) {
      throw new Error(`Web scraping failed: ${error.message}`);
    }
  }

  /**
   * Web Scraping - 获取供应商详情
   */
  async scrapeSupplierInfo(supplierId) {
    console.warn('[AlibabaApiClient] Supplier info scraping not implemented');
    throw new Error('Supplier info scraping not implemented');
  }

  /**
   * Web Scraping - 搜索产品
   */
  async scrapeProducts(keyword, page = 1) {
    console.warn('[AlibabaApiClient] Product scraping not implemented');

    try {
      const searchUrl = `${this.baseUrl}/trade/search?SearchText=${encodeURIComponent(keyword)}&page=${page}`;
      await this.request({
        method: 'GET',
        url: searchUrl
      });

      return {
        success: true,
        data: {
          products: [],
          total: 0,
          page,
          keyword,
          notice: 'Web scraping mode is experimental and not fully implemented'
        }
      };
    } catch (error) {
      throw new Error(`Web scraping failed: ${error.message}`);
    }
  }

  /**
   * 辅助方法 - 延迟
   */
  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * 健康检查
   */
  async healthCheck() {
    try {
      if (this.mode === 'api') {
        await this.request({
          method: 'GET',
          url: `${this.baseUrl}/api/health`
        });
        return { healthy: true, mode: this.mode };
      } else if (this.mode === 'scraping') {
        await this.request({
          method: 'GET',
          url: this.baseUrl
        });
        return { healthy: true, mode: this.mode };
      } else {
        return { healthy: true, mode: 'mock' };
      }
    } catch (error) {
      return { healthy: false, mode: this.mode, error: error.message };
    }
  }
}

module.exports = AlibabaApiClient;
