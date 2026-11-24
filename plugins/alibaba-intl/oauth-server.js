const http = require('http');
const { URL } = require('url');

/**
 * OAuth 本地回调服务器
 * Local OAuth Callback Server
 *
 * 用于接收阿里巴巴 OAuth 授权回调
 * 启动临时 HTTP 服务器监听回调请求
 */
class OAuthCallbackServer {
  constructor(config = {}) {
    this.port = config.port || 3000;
    this.path = config.path || '/callback';
    this.timeout = config.timeout || 300000; // 5 分钟超时
    this.server = null;
    this.callbackPromise = null;
    this.callbackResolve = null;
    this.callbackReject = null;
  }

  /**
   * 启动回调服务器并等待授权回调
   * @returns {Promise<object>} - 回调参数
   */
  async start() {
    if (this.server) {
      throw new Error('Callback server is already running');
    }

    return new Promise((resolve, reject) => {
      // 保存 resolve 和 reject 供回调使用
      this.callbackResolve = resolve;
      this.callbackReject = reject;

      // 创建 HTTP 服务器
      this.server = http.createServer((req, res) => {
        this.handleRequest(req, res);
      });

      // 错误处理
      this.server.on('error', (error) => {
        console.error('[OAuthServer] Server error:', error.message);
        this.stop();
        reject(new Error(`Failed to start callback server: ${error.message}`));
      });

      // 启动服务器
      this.server.listen(this.port, () => {
        console.log(`[OAuthServer] Callback server started on http://localhost:${this.port}${this.path}`);
        console.log(`[OAuthServer] Waiting for authorization callback...`);
      });

      // 设置超时
      setTimeout(() => {
        if (this.server) {
          console.log('[OAuthServer] Authorization timeout');
          this.stop();
          reject(new Error('Authorization timeout - no callback received'));
        }
      }, this.timeout);
    });
  }

  /**
   * 处理 HTTP 请求
   */
  handleRequest(req, res) {
    try {
      const reqUrl = new URL(req.url, `http://localhost:${this.port}`);

      // 检查路径是否匹配
      if (reqUrl.pathname !== this.path) {
        this.send404(res);
        return;
      }

      // 提取回调参数
      const params = {
        code: reqUrl.searchParams.get('code'),
        state: reqUrl.searchParams.get('state'),
        error: reqUrl.searchParams.get('error'),
        error_description: reqUrl.searchParams.get('error_description')
      };

      console.log('[OAuthServer] Callback received:', {
        code: params.code ? '***' + params.code.slice(-6) : null,
        state: params.state,
        error: params.error
      });

      // 检查是否有错误
      if (params.error) {
        this.sendErrorPage(res, params.error, params.error_description);

        if (this.callbackReject) {
          this.callbackReject(new Error(`OAuth Error: ${params.error} - ${params.error_description || 'Unknown error'}`));
        }

        // 延迟关闭服务器，让用户看到错误页面
        setTimeout(() => this.stop(), 2000);
        return;
      }

      // 检查授权码
      if (!params.code) {
        this.sendErrorPage(res, 'missing_code', 'Authorization code not found');

        if (this.callbackReject) {
          this.callbackReject(new Error('Authorization code not found in callback'));
        }

        setTimeout(() => this.stop(), 2000);
        return;
      }

      // 发送成功页面
      this.sendSuccessPage(res);

      // 解析回调参数
      if (this.callbackResolve) {
        this.callbackResolve(params);
      }

      // 延迟关闭服务器，让用户看到成功页面
      setTimeout(() => this.stop(), 2000);

    } catch (error) {
      console.error('[OAuthServer] Request handling error:', error);
      this.send500(res, error.message);

      if (this.callbackReject) {
        this.callbackReject(error);
      }

      setTimeout(() => this.stop(), 2000);
    }
  }

  /**
   * 发送成功页面
   */
  sendSuccessPage(res) {
    const html = `
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>授权成功 - OpenWorkBuddy</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }
    .container {
      background: white;
      border-radius: 16px;
      padding: 48px 40px;
      max-width: 480px;
      width: 100%;
      box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
      text-align: center;
    }
    .icon {
      width: 80px;
      height: 80px;
      margin: 0 auto 24px;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      animation: scaleIn 0.3s ease-out;
    }
    .icon svg {
      width: 48px;
      height: 48px;
      fill: white;
    }
    h1 {
      font-size: 28px;
      color: #333;
      margin-bottom: 12px;
      font-weight: 600;
    }
    p {
      font-size: 16px;
      color: #666;
      line-height: 1.6;
      margin-bottom: 24px;
    }
    .info {
      background: #f7f9fc;
      border-radius: 8px;
      padding: 16px;
      font-size: 14px;
      color: #555;
      margin-top: 24px;
    }
    .close-hint {
      margin-top: 20px;
      font-size: 14px;
      color: #999;
    }
    @keyframes scaleIn {
      from { transform: scale(0); }
      to { transform: scale(1); }
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="icon">
      <svg viewBox="0 0 24 24">
        <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/>
      </svg>
    </div>
    <h1>授权成功！</h1>
    <p>您已成功授权 OpenWorkBuddy 访问阿里巴巴国际站。</p>
    <div class="info">
      ✓ 授权已完成<br>
      ✓ Token 已保存<br>
      ✓ 现在可以使用真实数据
    </div>
    <div class="close-hint">
      请返回应用程序继续操作
    </div>
  </div>
  <script>
    // 2 秒后自动关闭（如果浏览器允许）
    setTimeout(() => {
      window.close();
    }, 2000);
  </script>
</body>
</html>
    `;

    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': Buffer.byteLength(html)
    });
    res.end(html);
  }

  /**
   * 发送错误页面
   */
  sendErrorPage(res, error, description) {
    const html = `
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>授权失败 - OpenWorkBuddy</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif;
      background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%);
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }
    .container {
      background: white;
      border-radius: 16px;
      padding: 48px 40px;
      max-width: 480px;
      width: 100%;
      box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
      text-align: center;
    }
    .icon {
      width: 80px;
      height: 80px;
      margin: 0 auto 24px;
      background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%);
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .icon svg {
      width: 48px;
      height: 48px;
      fill: white;
    }
    h1 {
      font-size: 28px;
      color: #333;
      margin-bottom: 12px;
      font-weight: 600;
    }
    p {
      font-size: 16px;
      color: #666;
      line-height: 1.6;
      margin-bottom: 24px;
    }
    .error-info {
      background: #fff5f5;
      border: 1px solid #feb2b2;
      border-radius: 8px;
      padding: 16px;
      font-size: 14px;
      color: #c53030;
      margin-top: 24px;
      text-align: left;
    }
    .error-code {
      font-weight: 600;
      margin-bottom: 8px;
    }
    .close-hint {
      margin-top: 20px;
      font-size: 14px;
      color: #999;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="icon">
      <svg viewBox="0 0 24 24">
        <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/>
      </svg>
    </div>
    <h1>授权失败</h1>
    <p>很抱歉，授权过程中发生了错误。</p>
    <div class="error-info">
      <div class="error-code">错误代码: ${error || 'unknown'}</div>
      <div>${description || '未知错误'}</div>
    </div>
    <div class="close-hint">
      请返回应用程序重试
    </div>
  </div>
</body>
</html>
    `;

    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': Buffer.byteLength(html)
    });
    res.end(html);
  }

  /**
   * 发送 404 页面
   */
  send404(res) {
    const html = '<h1>404 Not Found</h1>';
    res.writeHead(404, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': Buffer.byteLength(html)
    });
    res.end(html);
  }

  /**
   * 发送 500 错误页面
   */
  send500(res, message) {
    const html = `<h1>500 Internal Server Error</h1><p>${message}</p>`;
    res.writeHead(500, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': Buffer.byteLength(html)
    });
    res.end(html);
  }

  /**
   * 停止回调服务器
   */
  stop() {
    if (this.server) {
      console.log('[OAuthServer] Stopping callback server...');
      this.server.close(() => {
        console.log('[OAuthServer] Callback server stopped');
      });
      this.server = null;
      this.callbackResolve = null;
      this.callbackReject = null;
    }
  }

  /**
   * 检查服务器是否正在运行
   */
  isRunning() {
    return this.server !== null;
  }
}

module.exports = OAuthCallbackServer;
