/**
 * 阿里巴巴国际站插件 - Accio OAuth 完整测试脚本
 *
 * 测试流程：
 * 1. 选择登录方式（手机号验证码 或 邮箱密码）
 * 2. 登录Accio账号
 * 3. 检查Phoenix Gateway连接
 * 4. 启动阿里巴巴OAuth授权
 * 5. 轮询授权状态
 * 6. 验证授权结果
 */

const Plugin = require('./plugins/alibaba-intl');
const readline = require('readline');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

function question(prompt) {
  return new Promise((resolve) => {
    rl.question(prompt, resolve);
  });
}

async function testAccioOAuth() {
  console.log('========================================');
  console.log('阿里巴巴国际站 - Accio OAuth 测试');
  console.log('========================================\n');

  // 步骤1: 初始化插件
  console.log('步骤1: 初始化插件...');
  const plugin = new Plugin({
    mode: 'oauth',
    enableOAuth: true
  });

  try {
    await plugin.onInit();
    console.log('✅ 插件初始化成功\n');
  } catch (error) {
    console.error('❌ 初始化失败:', error.message);
    rl.close();
    process.exit(1);
  }

  // 步骤2: 检查Accio登录状态
  console.log('步骤2: 检查Accio登录状态...');
  let accioStatus = await plugin.getAccioLoginStatus();
  console.log('Accio登录状态:', accioStatus.loggedIn ? '✅ 已登录' : '❌ 未登录');

  // 步骤3: 如果未登录，请求登录
  if (!accioStatus.loggedIn) {
    console.log('\n========================================');
    console.log('Accio账号登录');
    console.log('========================================');
    console.log('\n请选择登录方式：');
    console.log('1. 手机号+验证码（推荐，支持自动注册）');
    console.log('2. 邮箱+密码');

    const loginMethod = await question('\n请选择 (1/2): ');

    if (loginMethod === '1') {
      // 手机号+验证码登录
      console.log('\n--- 手机号+验证码登录 ---');
      const phone = await question('手机号 (如 13800138000 或 +86 13800138000): ');

      console.log('\n发送验证码中...');
      const sendResult = await plugin.sendAccioCode({ phone });

      if (sendResult.success) {
        console.log('✅ 验证码已发送到:', sendResult.phone);
        console.log('提示: 如果是新用户，会自动注册\n');

        const code = await question('请输入验证码: ');

        console.log('\n验证中...');
        const loginResult = await plugin.loginAccioWithCode({ phone, code });

        if (loginResult.success) {
          console.log('✅ 登录成功!');
          if (loginResult.isNewUser) {
            console.log('🎉 欢迎新用户！已自动完成注册');
          }
          console.log('User ID:', loginResult.userId || 'N/A');
          console.log('Token:', loginResult.token.substring(0, 30) + '...');
        } else {
          console.error('❌ 登录失败:', loginResult.error);
          console.log('\n可能的原因:');
          console.log('- 验证码错误');
          console.log('- 验证码已过期');
          console.log('- 手机号格式不正确');
          rl.close();
          return;
        }
      } else {
        console.error('❌ 发送验证码失败:', sendResult.error);
        console.log('\n可能的原因:');
        console.log('- 手机号格式不正确');
        console.log('- 发送频率过快');
        console.log('- Accio服务暂不可用');
        rl.close();
        return;
      }

    } else if (loginMethod === '2') {
      // 邮箱+密码登录
      console.log('\n--- 邮箱+密码登录 ---');
      const email = await question('邮箱: ');
      const password = await question('密码: ');

      console.log('\n登录Accio中...');
      const loginResult = await plugin.loginAccio({ email, password });

      if (loginResult.success) {
        console.log('✅ Accio登录成功');
        console.log('Token:', loginResult.token.substring(0, 30) + '...');
      } else {
        console.error('❌ Accio登录失败:', loginResult.error);
        console.log('\n提示: 确保您有Accio账号并使用正确的邮箱密码');
        rl.close();
        return;
      }
    } else {
      console.log('无效的选择');
      rl.close();
      return;
    }
  } else {
    console.log('✅ 已登录Accio，跳过登录步骤');
  }

  // 步骤4: 测试Phoenix Gateway连接
  console.log('\n========================================');
  console.log('步骤4: 测试Phoenix Gateway连接');
  console.log('========================================');

  try {
    const authStatus = await plugin.getAuthStatus();
    console.log('\nGateway响应:', authStatus.success ? '✅ 成功' : '❌ 失败');

    if (authStatus.success) {
      console.log('OAuth已启用:', authStatus.oauthEnabled);
      console.log('已授权:', authStatus.authorized);
      console.log('Gateway URL:', authStatus.gatewayUrl || 'N/A');

      if (authStatus.accountInfo) {
        console.log('账户信息:', JSON.stringify(authStatus.accountInfo, null, 2));
      }
    } else {
      console.log('错误:', authStatus.error);

      if (authStatus.error.includes('404')) {
        console.log('\n⚠️  注意: Phoenix Gateway返回404');
        console.log('这可能意味着:');
        console.log('1. Accio token没有Phoenix Gateway访问权限');
        console.log('2. 需要特定的Accio账号类型');
        console.log('3. Gateway端点可能已变化');
        console.log('\n建议:');
        console.log('- 联系Accio支持获取API访问权限');
        console.log('- 或切换到阿里巴巴官方OAuth方案');
      }
    }
  } catch (error) {
    console.error('❌ Gateway连接失败:', error.message);
  }

  // 步骤5: 询问是否继续OAuth授权
  console.log('\n========================================');
  console.log('步骤5: 阿里巴巴OAuth授权');
  console.log('========================================');
  console.log('\n注意: 此步骤需要Phoenix Gateway可用');
  const proceed = await question('是否继续启动OAuth授权流程? (y/n): ');

  if (proceed.toLowerCase() === 'y') {
    console.log('\n启动OAuth授权...');
    try {
      const authResult = await plugin.authorize({});

      if (authResult.success) {
        console.log('✅ 授权成功!');
        console.log('Auth URL:', authResult.authUrl);
        console.log('Account ID:', authResult.accountId);
      } else {
        console.log('❌ 授权失败:', authResult.error);
        console.log('Message:', authResult.message);
      }
    } catch (error) {
      console.error('❌ 授权过程出错:', error.message);
      console.error(error.stack);
    }
  }

  // 步骤6: 显示最终状态
  console.log('\n========================================');
  console.log('最终状态汇总');
  console.log('========================================');

  accioStatus = await plugin.getAccioLoginStatus();
  const authStatus = await plugin.getAuthStatus();

  console.log('\n📱 Accio状态:');
  console.log('  - 已登录:', accioStatus.loggedIn ? '✅' : '❌');
  console.log('  - Token有效:', accioStatus.hasToken ? '✅' : '❌');
  if (accioStatus.tokenExpiry) {
    const expiryDate = new Date(accioStatus.tokenExpiry);
    console.log('  - Token过期时间:', expiryDate.toLocaleString());
  }

  console.log('\n🌐 阿里巴巴授权状态:');
  console.log('  - OAuth已启用:', authStatus.oauthEnabled ? '✅' : '❌');
  console.log('  - 已授权:', authStatus.authorized ? '✅' : '❌');

  if (authStatus.accountInfo) {
    console.log('  - 账户信息:', JSON.stringify(authStatus.accountInfo, null, 2));
  }

  console.log('\n========================================');
  console.log('测试完成');
  console.log('========================================\n');

  console.log('💡 提示:');
  console.log('- Token已保存，下次运行会自动加载');
  console.log('- Token位置: plugins/alibaba-intl/.auth/accio-token.json');
  console.log('- 如需重新登录，可删除该文件或使用 logoutAccio 能力\n');

  rl.close();
}

// 运行测试
testAccioOAuth().catch(error => {
  console.error('\n❌ 测试失败:', error);
  console.error(error.stack);
  rl.close();
  process.exit(1);
});
