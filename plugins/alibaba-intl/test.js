"use strict";

const assert = require("node:assert/strict");
const { copyFile, mkdir, mkdtemp, rm } = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { loadPlugin } = require("../../src/core/ext/plugins");
const { McpManager } = require("../../src/agent/mcp");
const { tools, shopHistoryMetrics } = require("./seller-tools");

async function run() {
  const live = process.argv.includes("--live");
  const root = await mkdtemp(path.join(os.tmpdir(), "owb-icbu-test-"));
  const manager = new McpManager({ root });
  try {
    const plugin = loadPlugin(__dirname);
    assert.equal(plugin.ok, true, plugin.error);
    assert.deepEqual(plugin.warnings, []);
    assert.ok(plugin.skills.some((skill) => skill.name === "alibaba-peer-benchmark"));
    assert.ok(plugin.skills.some((skill) => skill.name === "alibaba-market-review"));
    assert.ok(plugin.skills.some((skill) => skill.name === "alibaba-seller-operations"));
    assert.equal(plugin.mcpServers.length, 1);
    const cfg = plugin.mcpServers[0];
    if (live) {
      await manager.startAll([cfg]);
    } else {
      const isolatedPlugin = path.join(root, "plugin");
      await mkdir(isolatedPlugin);
      for (const file of ["mcp.js", "mcp.json", "plugin.json", "seller-client.js", "seller-tools.js"]) {
        await copyFile(path.join(__dirname, file), path.join(isolatedPlugin, file));
      }
      const isolated = loadPlugin(isolatedPlugin);
      assert.equal(isolated.ok, true, isolated.error);
      const [server] = isolated.mcpServers;
      await manager.startAll([{ ...server, env: { ...server.env, PLUGIN_DATA: path.join(root, "credentials") } }]);
    }
    const prefix = "mcp__" + cfg.name + "__";
    const definitions = manager.toolDefs();
    assert.deepEqual(definitions.map((item) => item.name), tools.map(({ definition }) => prefix + definition.name));
    assert.ok(definitions.every((item) => /^[\w-]{1,64}$/.test(item.name)));
    assert.deepEqual(definitions.map((item) => item.input_schema), tools.map(({ definition }) => definition.inputSchema));
    for (const definition of manager.clients.get(cfg.name).tools) {
      assert.match(definition.title, /[\u4e00-\u9fff]/, definition.name);
      assert.equal(definition.inputSchema.additionalProperties, false, definition.name);
      assert.equal(definition.annotations.readOnlyHint, true, definition.name);
      assert.equal(definition.annotations.destructiveHint, false, definition.name);
    }

    async function rejects(name, args, message) {
      const outcome = await manager.call(prefix + name, args);
      assert.equal(outcome.isError, true, name);
      assert.match(outcome.content, message);
    }
    await rejects("send_msg", {}, /不提供/);
    await rejects("IM_PAGE_login_get_token", {}, /不提供/);
    await rejects("tools_call", { name: "publish_product" }, /不提供/);
    await rejects("trade_orders", { token: "invalid" }, /不受支持的查询参数/);
    await rejects("im_conversations", { domain: "accio" }, /不受支持的查询参数/);
    await rejects("shop_data_snapshot", { accessToken: "invalid" }, /不受支持/);
    await rejects("shop_data_snapshot", { shopId: "1" }, /不受支持/);
    await rejects("shop_data_snapshot", { expectedShopId: "other-shop" }, /无效查询参数 expectedShopId/);
    await rejects("shop_search_channel_trend", { startDate: "2026-02-30", endDate: "2026-03-01" }, /查询日期无效/);
    await rejects("shop_search_channel_trend", { startDate: "2026-01-01", endDate: "2026-02-01" }, /最长为 30 天/);
    await rejects("shop_search_channel_trend", { startDate: "2026-01-01", endDate: "2026-01-02", channelType: "推荐" }, /不受支持/);
    await rejects("shop_summary", { startDate: "2026-11-01" }, /缺少查询参数 endDate/);
    assert.ok(!definitions.some((item) => item.name === prefix + "customer_detail"));
    await rejects("customer_detail", { buyerLoginId: "legacy" }, /CRM 客户资料查询已不可用/);
    await rejects("peer_products", { domain: "https://shop.example.com", statisticsType: "week" }, /无效查询参数 domain/);
    await rejects("peer_products", { domain: "shop", statisticsType: "day" }, /统计日期/);
    await rejects("category_stores", { cateId: 1, aliId: 1 }, /不受支持的查询参数/);
    await rejects("shop_region", { startDate: "2026-11-01", endDate: "2026-11-07", dimensionType: "shop_uv", aliId: 1 }, /不受支持/);
    await rejects("shop_reply_benchmark", { queryDate: "2026-02-30" }, /查询日期无效/);
    await rejects("product_requirements", { productId: 1, level: "DRAFT" }, /无效查询参数 level/);
    await rejects("product_workbench_metrics", { prodIds: [1], productId: 1 }, /不受支持/);
    await rejects("shop_search_terms", { domainId: "other-shop" }, /不受支持/);
    await rejects("shop_search_terms", { dimensionType: "source" }, /不受支持/);
    await rejects("industry_category_rank", {}, /缺少查询参数 cateId/);
    await rejects("industry_category_rank", { cateId: 202222801, orderBy: "unknown" }, /无效查询参数 orderBy/);
    await rejects("product_tier_summary", { idMode: "ALL" }, /不受支持/);
    await rejects("product_tier_summary", { startDate: "20260230" }, /查询日期无效/);
    await rejects("product_tier_changes", { productId: 1, beforeDate: "20261123" }, /缺少查询参数 afterDate/);
    await rejects("product_tier_changes", { productId: 1, beforeDate: "20261123", afterDate: "20261123" }, /晚于基准日期/);
    await rejects("shop_diagnosis", { shopId: 1 }, /不受支持/);
    await rejects("shop_star_rating", { terminal: "chrome" }, /不受支持/);
    await rejects("product_tariff_estimate", { productId: 1, originCountryCode: "CN" }, /缺少查询参数 destinationCountryCode/);
    await rejects("product_tariff_estimate", { productId: 1, originCountryCode: "cn", destinationCountryCode: "US" },
      /无效查询参数 originCountryCode/);
    await rejects("rfq_search", { countryCode: "US" }, /关键词或类目 ID/);
    console.log("MCP 注册、Schema 与只读限制检查通过（" + definitions.length + " 个工具）");

    if (!live) {
      await rejects("shop_categories", {}, /找不到本机国际站卖家授权文件/);
      await rejects("shop_data_snapshot", {}, /找不到本机国际站卖家授权文件/);
      console.log("隔离环境中的缺失授权检查通过");
      return;
    }
    const checked = new Set();
    const skipped = new Set();
    async function queryEnvelope(name, args) {
      const outcome = await manager.call(prefix + name, args);
      assert.ok(!outcome.isError, name + " 查询失败：" + outcome.content);
      const result = JSON.parse(outcome.content);
      assert.equal(result.success, true, name);
      checked.add(name);
      return result;
    }

    async function query(name, args) {
      const result = await queryEnvelope(name, args);
      return result.data ?? result.value;
    }

    const snapshotOutcome = await manager.call(prefix + "shop_data_snapshot", {});
    assert.ok(!snapshotOutcome.isError, snapshotOutcome.content);
    const snapshot = JSON.parse(snapshotOutcome.content);
    assert.match(snapshot.shop.id, /^[1-9][0-9]*$/);
    assert.equal(typeof snapshot.shop.name, "string");
    assert.deepEqual(snapshot.metrics, Object.entries(shopHistoryMetrics).map(([key, metadata]) => ({ key, ...metadata })));
    assert.equal(snapshot.coverage.expectedDays, 30);
    assert.equal(snapshot.coverage.availableDays, snapshot.history.length);
    assert.equal(snapshot.coverage.missingDates.length + snapshot.history.length, 30);
    for (const row of snapshot.history) {
      assert.equal(row.source, "shop_summary");
      assert.ok(row.date >= snapshot.range.startDate && row.date <= snapshot.range.endDate);
      assert.ok(Object.values(row.values).every((value) => Number.isSafeInteger(value) && value >= 0));
    }
    await rejects("shop_data_snapshot", { expectedShopId: snapshot.shop.id === "1" ? "2" : "1" }, /与所选店铺不一致/);
    checked.add("shop_data_snapshot");
    console.log("真实查询业务成功 shop_data_snapshot（" + snapshot.history.length + "/30 天）");

    function skip(names, reason) {
      for (const name of names) skipped.add(name);
      console.log("跳过 " + names.join("、") + "（" + reason + "）");
    }

    function reportRows(name, rows) {
      console.log("真实查询业务成功 " + name + (rows.length ? "（返回样本）" : "（空列表）"));
    }

    function positiveId(value) {
      const id = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
      return Number.isSafeInteger(id) && id > 0 ? id : undefined;
    }

    function assertExcludedFields(value, excluded, name) {
      if (!value || typeof value !== "object") return;
      for (const [key, child] of Object.entries(value)) {
        assert.ok(!excluded.includes(key), name + " 不应返回字段 " + key);
        assertExcludedFields(child, excluded, name);
      }
    }

    const day = (offset) => new Date(Date.now() + 8 * 3600000 + offset * 86400000).toISOString().slice(0, 10);
    const range = { startDate: day(-7), endDate: day(-1) };
    const [categoryData, conversations, metrics] = await Promise.all([
      query("shop_categories", {}),
      query("im_conversations", {}),
      query("product_metrics", { statDate: day(-2), pageSize: 1 }),
    ]);
    const categories = categoryData ?? [];
    const products = metrics?.data ?? [];
    assert.ok(Array.isArray(categories), "shop_categories 应返回类目列表");
    assert.ok(Array.isArray(products), "product_metrics 应返回商品列表");
    reportRows("shop_categories", categories);
    reportRows("product_metrics", products);
    assert.ok(conversations.conversations.every((row) => row.sellerLoginId === conversations.selfLoginId));
    reportRows("im_conversations", conversations.conversations);
    const listedConversation = conversations.conversations.find((row) => row.conversationId);
    const cateId = categories.map((row) => positiveId(row?.id)).find(Boolean);
    const productId = products.map((row) => positiveId(row?.id)).find(Boolean);
    const productName = products.find((row) => typeof row?.prodName === "string" && row.prodName.trim())?.prodName.trim();
    const categoryName = products.find((row) => row?.cateName)?.cateName;
    const lookup = categoryName ? await query("category_lookup", { categoryDesc: categoryName }) : null;
    if (!categoryName) skip(["category_lookup"], "商品指标未返回类目名称");
    const category = positiveId(lookup?.[0]?.cateId) ?? products.map((row) => positiveId(row?.categoryId)).find(Boolean);
    if (category) {
      const [stores, selected] = await Promise.all([
        query("category_stores", { cateId: category }),
        query("category_products", { cateId: category }),
        query("industry_seller_profile", { cateId: category }),
      ]);
      const domains = new Set();
      for (const row of [...(selected || []), ...(stores || [])]) {
        if (!row.shopUrl) continue;
        const match = /^([a-z0-9-]+)\.(?:m\.)?en\.alibaba\.com$/i.exec(new URL(row.shopUrl).hostname);
        if (match) domains.add(match[1]);
      }
      const [domain] = domains;
      if (domain) {
        const peers = await query("peer_products", { domain, statDate: day(-2) });
        if (peers) {
          assert.ok(Array.isArray(peers.data) && peers.data.length <= 20);
          assert.equal(peers.sort.requested, "inquiries");
          const values = peers.data.map((row) => row[peers.sort.field]);
          const expected = values.length && values.every(Number.isFinite)
            ? values.every((value, i) => i === 0 || values[i - 1] >= value) : null;
          assert.equal(peers.sort.observedDescending, expected);
          reportRows("peer_products", peers.data);
        }
      } else skip(["peer_products"], "该类目未返回可核实的国际站店铺链接");
      console.log("行业样本中可核实的店铺", domains.size);
    } else skip(["category_stores", "category_products", "industry_seller_profile", "peer_products"], "未取得真实类目 ID");
    const queries = [
      ["shop_summary", range],
      ["shop_search_channel_trend", { startDate: day(-8), endDate: day(-2) }],
      ["shop_traffic", range],
      ["shop_region", { ...range, dimensionType: "shop_uv" }],
      ["shop_channel", range],
      ["visitor_destinations", {}],
      ["shop_trade_trend", { statisticsType: "30d" }],
      ["shop_reply_benchmark", { queryDate: day(-2), buyerType: 1 }],
      ["shop_visitors", { ...range, pageSize: 1 }],
      ["zero_effect_products", {}],
      ["low_score_products", { minScore: 0, maxScore: 3 }],
      ["rfq_quote_history", { pageSize: 1 }],
      ["rfq_quote_rights", {}],
      ["shop_violations", { limit: 1 }],
      ["logistics_orders", { pageSize: 1 }],
    ];
    const marketCategory = category ?? cateId;
    const diagnosis = await query("shop_diagnosis", {});
    assertExcludedFields(diagnosis, ["actionUrl", "planId", "receipt", "encryptedReportId"], "shop_diagnosis");
    if (diagnosis?.aiSalesWeekDiagnoseList != null) assert.ok(Array.isArray(diagnosis.aiSalesWeekDiagnoseList));
    console.log("真实查询业务成功 shop_diagnosis");
    const rating = await query("shop_star_rating", {});
    assertExcludedFields(rating, ["actionList", "link"], "shop_star_rating");
    if (rating?.trackList != null) {
      assert.ok(Array.isArray(rating.trackList));
      assert.ok(rating.trackList.every(track => Object.hasOwn(track, "star")));
    }
    console.log("真实查询业务成功 shop_star_rating");

    const searchTerms = await query("shop_search_terms", {});
    const termGroups = searchTerms ?? [];
    assert.ok(Array.isArray(termGroups) && termGroups.every(row =>
      row && (row.shop_keyword == null || (Array.isArray(row.shop_keyword) && row.shop_keyword.every(term =>
        (typeof term.queryRaw === "string" || typeof term.query === "string") && Number.isFinite(term.shopUv))))));
    reportRows("shop_search_terms", termGroups.flatMap(row => row.shop_keyword ?? []));

    const categoryRank = await query("industry_category_rank", { cateId: 202222801, orderModel: "asc" });
    assert.ok(Array.isArray(categoryRank) && categoryRank.length > 0, "升降平台应返回类目榜样本");
    assert.ok(categoryRank.every((row, i) => positiveId(row.cateId) && /^\d{4}-\d{2}-\d{2}$/.test(row.statDate)
      && Number.isFinite(Number(row.abCnt)) && (i === 0 || Number(categoryRank[i - 1].abCnt) <= Number(row.abCnt))));
    reportRows("industry_category_rank", categoryRank);

    const tierSummary = await query("product_tier_summary", {});
    assert.equal(tierSummary.levels.length, 5, "应返回五个商品层级");
    assert.equal(new Set(tierSummary.levels.map(row => row.level)).size, 5, "应返回五个商品层级");
    assert.ok(tierSummary.levels.every(row => Array.isArray(row.items) && row.items.every(item =>
      /^\d{8}$/.test(item.date) && typeof item.partitionAvailable === "boolean")));
    if (productId) {
      const tierChanges = await query("product_tier_changes", {
        productId, beforeDate: day(-3).replaceAll("-", ""), afterDate: day(-2).replaceAll("-", ""),
      });
      assert.ok(Array.isArray(tierChanges) && tierChanges.length <= 1 && tierChanges.every(row =>
        positiveId(row.prodId) === productId && typeof row.beforeSnapshotAvailable === "boolean"
        && typeof row.afterSnapshotAvailable === "boolean"));
      reportRows("product_tier_changes", tierChanges);
      const tariff = await queryEnvelope("product_tariff_estimate", {
        productId, originCountryCode: "CN", destinationCountryCode: "US",
      });
      assert.equal(tariff.originCountryCode, "CN");
      assert.equal(tariff.destinationCountryCode, "US");
      assert.equal(String(tariff.code), "200");
      if (tariff.data != null) {
        assert.ok(typeof tariff.data === "object" && !Array.isArray(tariff.data));
        assert.ok(Object.hasOwn(tariff.data, "classifiedHsCode") || Object.hasOwn(tariff.data, "tariffRate"));
      }
      console.log("真实查询业务成功 product_tariff_estimate");
    } else skip(["product_tier_changes", "product_tariff_estimate"], "商品指标未返回可用商品 ID");

    if (marketCategory) {
      const rank = await query("market_country_rank", { cateId: marketCategory, rankType: "1", orderBy: "abCnt" });
      assert.ok(rank == null || rank.every(row => !row || !Object.hasOwn(row, "prodInfoList")));
      queries.push(["industry_buyer_profile", { cateId: cateId ?? marketCategory, indexName: "visitor_country" }]);
    } else skip(["market_country_rank", "industry_buyer_profile"], "未取得真实类目 ID");
    const leafName = lookup?.[0]?.cateDesc ?? categoryName;
    if (leafName) {
      const scenes = await query("market_opportunities", { sceneName: leafName, leafCategoryName: leafName, countryId: "US", pageSize: 3 });
      assert.ok(scenes == null || scenes.every(row => row.countryId === "US"
        && row.cateLeafDesc.trim().toLowerCase() === leafName.trim().toLowerCase() && !Object.hasOwn(row, "needsIndexDayValue")));
    } else skip(["market_opportunities"], "未取得商品类目名称");
    const rfqs = await query("rfq_search", {
      ...(category ? { cateId: category } : { searchText: "lift" }),
      countryCode: "US", quantityMin: 1, excludeQuoReached: true, pageSize: 3,
    });
    assert.ok(Array.isArray(rfqs?.items) && rfqs.items.every(row =>
      row.countryCode === "US" && Number(row.quantity) >= 1 && Number(row.remainingQuota) > 0));
    reportRows("rfq_search", rfqs.items);
    if (cateId) queries.push(["market_detail", { cateId }], ["market_trend", { cateId }]);
    else skip(["market_detail", "market_trend"], "店铺未返回可用类目 ID");
    if (productId) queries.push(["product_detail", { productId }], ["product_score", { productId }], ["product_violations", { productId, limit: 1 }],
      ["product_workbench_metrics", { productId }], ["product_requirements", { productId, level: "GREAT" }]);
    else skip(["product_detail", "product_score", "product_violations", "product_workbench_metrics", "product_requirements"], "商品指标未返回可用商品 ID");
    if (productName) queries.push(["product_search", { productName }]);
    else skip(["product_search"], "商品指标未返回可用商品名称");
    if (listedConversation) queries.push(["im_history", { conversationId: listedConversation.conversationId, count: 1 }]);
    else skip(["im_history"], "当前账号没有可用卖家会话 ID");

    const trades = await query("trade_orders", { limit: 1 });
    assert.ok(Array.isArray(trades?.tradeList) && trades.tradeList.length <= 1, "trade_orders 应返回至多一条交易");
    assert.equal(trades.start, 0, "trade_orders 的起始偏移");
    assert.equal(trades.limit, 1, "trade_orders 的分页大小");
    assert.ok(trades.nextStart === null || trades.nextStart === 1, "trade_orders 的下一页偏移");
    assert.ok(trades.totalCount === null || (trades.nextStart === null && trades.totalCount === trades.tradeList.length), "trade_orders 的卖家交易总数");
    assert.ok(trades.tradeList.every((row) => /^[1-9]\d*$/.test(String(row?.seller?.aliId))), "每条交易必须包含有效卖家账号 ID");
    reportRows("trade_orders", trades.tradeList);
    const pending = await query("trade_orders", { limit: 5, pendingPaymentOnly: true });
    assert.ok(pending.tradeList.every(row => ["unpay", "relating"].includes(row?.status?.status)));
    reportRows("trade_orders 待付款", pending.tradeList);
    if (trades.tradeList.length) {
      const conversationSellerIds = new Set(conversations.conversations.map((row) => String(row.sellerAliId)));
      const matched = trades.tradeList.filter((row) => conversationSellerIds.has(String(row.seller.aliId))).length;
      console.log(matched ? "交易样本的卖家账号与卖家会话一致" : "卖家会话未覆盖交易样本的账号，无法通过会话交叉验证");
    }

    const failures = [];
    for (let start = 0; start < queries.length; start += 3) {
      const outcomes = await Promise.allSettled(queries.slice(start, start + 3).map(async ([name, args]) => {
        const data = await query(name, args);
        if (name === "shop_search_channel_trend" && data?.length) {
          for (const [metric, rows] of Object.entries(data[0])) {
            assert.ok(["shop_uv", "fb_mc_uv", "fb_uv", "visitor_to_fb_rate"].includes(metric));
            assert.ok(rows.every((row) => row.statDate >= args.startDate && row.statDate <= args.endDate));
          }
        }
        if (Array.isArray(data)) reportRows(name, data);
        else console.log("真实查询业务成功 " + name + (data == null ? "（未返回样本）" : ""));
      }));
      for (const outcome of outcomes) {
        if (outcome.status === "rejected") failures.push(outcome.reason.message);
      }
    }
    if (failures.length) throw new Error("实测通过 " + checked.size + " 项，跳过 " + skipped.size + " 项。\n" + failures.join("\n"));
    assert.deepEqual(new Set([...checked, ...skipped]), new Set(tools.map(tool => tool.definition.name)));
    console.log("通过真实免费会员业务查询 " + checked.size + " 项，跳过 " + skipped.size + " 项");
  } finally {
    manager.stopAll();
    await rm(root, { recursive: true, force: true, maxRetries: 5 });
  }
}

run().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
