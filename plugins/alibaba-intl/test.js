/**
 * 阿里巴巴国际站插件测试脚本
 * Alibaba International Plugin Test Script
 */

const path = require('path');

// 测试配置
const testConfig = {
  mode: 'mock', // 'mock' | 'scraping' | 'api'
  apiKey: '',
  apiSecret: '',
  baseUrl: 'https://www.alibaba.com',
  timeout: 30000,
  enableCache: true,
  cacheDuration: 3600000
};

async function testPlugin() {
  console.log('='.repeat(60));
  console.log('阿里巴巴国际站插件测试');
  console.log('Alibaba International Plugin Test');
  console.log('='.repeat(60));
  console.log();

  // 加载插件
  const AlibabaIntlPlugin = require('./index');
  const plugin = new AlibabaIntlPlugin(testConfig);

  try {
    // 初始化插件
    console.log('[Test] Initializing plugin...');
    await plugin.init();
    console.log('[Test] Plugin initialized successfully');
    console.log();

    // 测试 1: 搜索供应商
    console.log('-'.repeat(60));
    console.log('[Test 1] 搜索供应商 - Search Suppliers');
    console.log('-'.repeat(60));

    const suppliersResult = await plugin.execute('searchSuppliers', {
      keyword: 'USB Cable',
      category: 'Electronics',
      country: 'China',
      page: 1,
      pageSize: 5
    });

    console.log('结果:', JSON.stringify(suppliersResult, null, 2));
    console.log(`找到 ${suppliersResult.data.suppliers.length} 个供应商`);
    console.log();

    // 测试 2: 获取供应商详情
    console.log('-'.repeat(60));
    console.log('[Test 2] 获取供应商详情 - Get Supplier Info');
    console.log('-'.repeat(60));

    const supplierInfo = await plugin.execute('getSupplierInfo', {
      supplierId: 'SUP001'
    });

    console.log('结果:', JSON.stringify(supplierInfo, null, 2));
    console.log();

    // 测试 3: 搜索产品
    console.log('-'.repeat(60));
    console.log('[Test 3] 搜索产品 - Search Products');
    console.log('-'.repeat(60));

    const productsResult = await plugin.execute('searchProducts', {
      keyword: 'Wireless Earbuds',
      minPrice: 5,
      maxPrice: 20,
      sortBy: 'price_asc',
      page: 1,
      pageSize: 5
    });

    console.log('结果:', JSON.stringify(productsResult, null, 2));
    console.log(`找到 ${productsResult.data.products.length} 个产品`);
    console.log();

    // 测试 4: 价格对比
    console.log('-'.repeat(60));
    console.log('[Test 4] 价格对比 - Compare Price');
    console.log('-'.repeat(60));

    const priceComparison = await plugin.execute('comparePrice', {
      productIds: ['PROD001', 'PROD002']
    });

    console.log('结果:', JSON.stringify(priceComparison, null, 2));
    console.log();

    // 测试 5: 缓存测试
    console.log('-'.repeat(60));
    console.log('[Test 5] 缓存测试 - Cache Test');
    console.log('-'.repeat(60));

    console.log('第一次调用（应该从源获取）...');
    const startTime1 = Date.now();
    await plugin.execute('searchSuppliers', { keyword: 'LED Light' });
    const time1 = Date.now() - startTime1;
    console.log(`耗时: ${time1}ms`);

    console.log('第二次调用（应该从缓存获取）...');
    const startTime2 = Date.now();
    await plugin.execute('searchSuppliers', { keyword: 'LED Light' });
    const time2 = Date.now() - startTime2;
    console.log(`耗时: ${time2}ms`);

    if (time2 < time1) {
      console.log('✓ 缓存工作正常');
    } else {
      console.log('⚠ 缓存可能未生效');
    }
    console.log();

    // 测试 6: 错误处理
    console.log('-'.repeat(60));
    console.log('[Test 6] 错误处理 - Error Handling');
    console.log('-'.repeat(60));

    try {
      await plugin.execute('searchSuppliers', {
        // 缺少必需参数 keyword
        page: 1
      });
      console.log('✗ 应该抛出错误');
    } catch (error) {
      console.log('✓ 正确捕获错误:', error.message);
    }
    console.log();

    // 插件信息
    console.log('-'.repeat(60));
    console.log('[Info] 插件信息 - Plugin Info');
    console.log('-'.repeat(60));
    const info = plugin.getInfo();
    console.log(JSON.stringify(info, null, 2));
    console.log();

    // 销毁插件
    await plugin.destroy();
    console.log('[Test] Plugin destroyed successfully');

    console.log('='.repeat(60));
    console.log('所有测试完成！');
    console.log('All tests completed!');
    console.log('='.repeat(60));

  } catch (error) {
    console.error('[Test] Error:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

// 运行测试
if (require.main === module) {
  testPlugin().catch(error => {
    console.error('Test failed:', error);
    process.exit(1);
  });
}

module.exports = testPlugin;
