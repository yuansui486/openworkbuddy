# 阿里巴巴国际站插件 - Accio OAuth 集成说明

## 🎯 实现方案

本插件通过 **Accio Phoenix Gateway** 实现阿里巴巴国际站的OAuth授权和API调用。

### 架构流程

```
OpenWorkBuddy
    ↓
1. 登录Accio账号 (accio-auth.js)
    ↓
2. 获取Accio Token
    ↓
3. 调用Phoenix Gateway (phoenix-gateway-client.js)
    ↓
4. Gateway生成阿里巴巴OAuth URL
    ↓
5. 用户浏览器完成授权
    ↓
6. Gateway处理回调和Token
    ↓
7. 轮询获取授权状态
    ↓
8. 授权完成 ✅
```

## 📦 新增文件

### 1. `accio-auth.js` - Accio账号认证模块

**功能**：
- 登录Accio账号
- 存储和管理Accio Token
- Token自动刷新
- 登出功能

**API**：
```javascript
const accioAuth = new AccioAuth({
  loginBaseUrl: 'https://www.accio.com',
  tokenFile: '.auth/accio-token.json'
});

// 登录
const result = await accioAuth.login(email, password);

// 获取token
const token = await accioAuth.getToken();

// 检查登录状态
const isLoggedIn = await accioAuth.isLoggedIn();

// 登出
await accioAuth.logout();
```

### 2. `phoenix-gateway-client.js` - Phoenix Gateway客户端

**功能**：
- 调用Phoenix Gateway API
- 自动携带Accio Token认证
- OAuth流程管理
- 状态轮询机制

**API端点**：
```
POST   /api/newton/stores/:id/accounts/:accountId/auth  → 启动授权
GET    /api/newton/stores/:id/status                     → 获取状态
DELETE /api/newton/stores/:id/accounts/:accountId        → 断开连接
```

**使用示例**：
```javascript
const gateway = new PhoenixGatewayClient({
  gatewayBaseUrl: 'https://phoenix-gw.alibaba.com',
  connectorId: 'alibaba-international',
  accountId: 'default',
  accioAuth: accioAuth  // 传入认证模块
});

// 启动授权
const { authUrl } = await gateway.startAuth();

// 轮询状态
const status = await gateway.pollStatus('default', (status) => {
  console.log('状态更新:', status);
});

// 获取当前状态
const statusInfo = await gateway.getStatus();
```

## 🔧 插件新增能力

### 1. `loginAccio` - 登录Accio账号

```javascript
const result = await plugin.loginAccio({
  email: 'your-email@example.com',
  password: 'your-password'
});

// 返回:
// {
//   success: true,
//   token: 'accio-token...',
//   expiresAt: 1234567890
// }
```

### 2. `getAccioLoginStatus` - 获取Accio登录状态

```javascript
const status = await plugin.getAccioLoginStatus();

// 返回:
// {
//   success: true,
//   loggedIn: true,
//   hasToken: true,
//   tokenExpiry: 1234567890
// }
```

### 3. `logoutAccio` - 登出Accio账号

```javascript
const result = await plugin.logoutAccio();

// 返回:
// {
//   success: true,
//   message: 'Logged out from Accio'
// }
```

## 🧪 测试步骤

### 1. 运行测试脚本

```bash
cd E:\MyProject\openworkbuddy
node test-alibaba-accio.js
```

### 2. 交互式测试流程

测试脚本会引导您完成：

1. ✅ **插件初始化** - 检查配置
2. ✅ **Accio登录** - 输入邮箱和密码
3. ✅ **Gateway连接** - 验证Phoenix Gateway可用性
4. ✅ **OAuth授权** - 启动阿里巴巴授权流程
5. ✅ **状态验证** - 显示最终授权状态

### 3. 预期输出示例

```
========================================
阿里巴巴国际站 - Accio OAuth 测试
========================================

步骤1: 初始化插件...
✅ 插件初始化成功

步骤2: 检查Accio登录状态...
Accio登录状态: {
  "success": true,
  "loggedIn": false,
  "hasToken": false
}

请输入Accio账号信息：
邮箱: your-email@example.com
密码: ********

登录Accio中...
✅ Accio登录成功
Token: eyJhbGciOiJIUzI1NiI...

步骤4: 测试Phoenix Gateway连接...
Gateway状态: {
  "success": true,
  "oauthEnabled": true,
  "authorized": false
}

步骤5: 是否启动阿里巴巴OAuth授权流程？
继续? (y/n): y

启动OAuth授权...
[AlibabaIntl] Starting Phoenix Gateway authorization...
[PhoenixGateway] Starting auth for alibaba-international/default
[PhoenixGateway] Auth URL received
[PhoenixGateway] Start polling for default
...
✅ 授权成功!

========================================
最终状态汇总
========================================

Accio状态:
  - 已登录: true
  - Token有效: true

阿里巴巴授权状态:
  - OAuth已启用: true
  - 已授权: true
  - 账户信息: { ... }

========================================
测试完成
========================================
```

## ⚠️ 注意事项

### 1. Accio账号要求

- 需要有效的Accio账号（https://www.accio.com）
- 账号需要有访问Phoenix Gateway的权限
- Token有效期通常为24小时

### 2. Phoenix Gateway端点

**生产环境**：
- Gateway: `https://phoenix-gw.alibaba.com`
- Login: `https://www.accio.com`

**预发布环境**（如果可用）：
- Gateway: `https://pre-phoenix-gw.alibaba-inc.com`
- Login: `https://pre-www.accio.com`

### 3. 可能的问题

#### 问题1: Phoenix Gateway返回404

**原因**：
- Accio token无效或过期
- Phoenix Gateway端点变化
- 需要额外的认证信息（Cookie等）

**解决方案**：
1. 重新登录Accio
2. 检查token是否有效
3. 参考Accio Desktop的实际请求头

#### 问题2: 授权超时

**原因**：
- 用户未在30秒内完成授权
- 网络问题
- Gateway响应延迟

**解决方案**：
1. 增加 `pollTimeout` 配置
2. 检查网络连接
3. 手动完成授权后重新轮询

#### 问题3: 授权失败

**原因**：
- 用户取消授权
- 阿里巴巴账号权限不足
- Gateway配置错误

**解决方案**：
1. 重新启动授权流程
2. 检查阿里巴巴账号状态
3. 联系Accio支持

## 🔍 调试建议

### 1. 启用详细日志

代码中已包含详细的console.log，关键日志前缀：
- `[AccioAuth]` - Accio认证相关
- `[PhoenixGateway]` - Gateway客户端相关
- `[AlibabaIntl]` - 插件主逻辑相关

### 2. 检查存储的Token

```bash
cat E:\MyProject\openworkbuddy\plugins\alibaba-intl\.auth\accio-token.json
```

### 3. 手动测试Gateway API

如果您有Accio token，可以手动测试：

```bash
curl -X GET \
  https://phoenix-gw.alibaba.com/api/newton/stores/alibaba-international/status \
  -H "Authorization: Bearer YOUR_ACCIO_TOKEN" \
  -H "Content-Type: application/json"
```

## 📚 参考资料

### Accio Desktop分析报告

项目包含三份完整的分析报告：
1. `E:/MyProject/alibaba/ACCIO_ALIBABA_ANALYSIS.md` - 完整分析
2. `E:/MyProject/alibaba/QUICK_REFERENCE.md` - 快速参考
3. `E:/MyProject/alibaba/Accio_Desktop_API_Analysis.md` - API分析

### 关键发现

- Accio使用 **MCP OAuth2** 认证方式
- Phoenix Gateway是中心化的OAuth代理
- Token由Gateway管理，客户端只关心状态
- 轮询间隔为3秒，超时30秒

## 🚀 下一步

如果测试成功，您可以：

1. **集成到前端** - 添加Accio登录UI
2. **实现API调用** - 使用授权后的账号调用阿里巴巴API
3. **添加自动刷新** - Token过期自动重新登录
4. **错误处理优化** - 更友好的错误提示

## 💡 替代方案

如果Phoenix Gateway无法使用（需要Accio官方权限），可以考虑：

**方案B**：直接使用阿里巴巴开放平台
- 在 https://open.alibaba.com 申请开发者账号
- 获取自己的Client ID和Secret
- 使用官方OAuth 2.0流程
- 参考 `oauth.js` 中的原始实现

## 📞 支持

如有问题，请查看：
- Accio官网: https://www.accio.com
- 阿里巴巴开放平台: https://open.alibaba.com
- 本项目Issues

---

**最后更新**: 2024-11-24
**版本**: 1.0.0
