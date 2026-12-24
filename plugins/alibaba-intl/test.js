"use strict";

const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { readFile, writeFile, copyFile, mkdir, mkdtemp, rm, rename, utimes, readdir } = require("node:fs/promises");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const os = require("node:os");
const path = require("node:path");
const { loadPlugin } = require("../../src/core/ext/plugins");
const { McpManager } = require("../../src/agent/mcp");
const { tools, shopHistoryMetrics } = require("./seller-tools");

async function offlineRefresh(root) {
  const SellerClient = require("./seller-client");
  const checkExpiry = SellerClient.checkAuthorizationExpiry;
  const savedFetch = global.fetch;
  const savedWarn = console.warn;
  const savedDir = process.env.PLUGIN_DATA;
  const threshold = "ALIBABA_TOKEN_REFRESH_THRESHOLD_MINUTES";
  const savedThreshold = process.env[threshold];
  const dir = await mkdtemp(path.join(root, "auth-"));
  const file = path.join(dir, "seller-session.json");
  const legacy = path.join(dir, "accio-token.json");
  const warnings = [];
  const seller = new SellerClient();
  const hour = 3600000;
  const fresh = () => ({
    accessToken: randomUUID(), refreshToken: randomUUID(), expiresAt: Date.now() + 6 * hour, sgcookie: randomUUID(),
  });
  const near = () => ({ ...fresh(), expiresAt: Date.now() + hour });
  const write = data => writeFile(file, JSON.stringify(data));
  const read = () => readFile(file, "utf8");
  const member = () => Response.json({ success: true, data: { userLevel: "freeMember" } });
  const calls = [];
  let reply;
  let userinfo = member;
  const count = () => calls.filter(call => call.url.endsWith("/refresh_token")).length;
  try {
    process.env.PLUGIN_DATA = dir;
    delete process.env[threshold];
    console.warn = (...args) => warnings.push(args.join(" "));
    global.fetch = async (url, options) => {
      const body = JSON.parse(options.body);
      calls.push({ url, body, method: options.method, redirect: options.redirect });
      if (url === "https://phoenix-gw.alibaba.com/api/auth/refresh_token") return reply();
      assert.equal(url, "https://phoenix-gw.alibaba.com/api/auth/userinfo");
      assert.deepEqual(Object.keys(body), ["accessToken"]);
      return userinfo();
    };
    const original = fresh();
    await write(original);
    assert.ok(await seller.isAuthorized());
    assert.equal(count(), 0);
    const old = near();
    const compat = { token: old.accessToken, refreshToken: old.refreshToken, sgcookie: old.sgcookie,
      expiresAt: Math.floor(old.expiresAt / 1000), note: "keep" };
    await write(compat);
    await rename(file, legacy);
    process.env[threshold] = "15";
    assert.ok(await seller.isAuthorized());
    assert.equal(count(), 0);
    delete process.env[threshold];
    const next = fresh();
    next.expiresAt = Math.floor(next.expiresAt / 1000);
    reply = () => Response.json({ success: true, data: next });
    calls.length = 0;
    assert.ok((await Promise.all(Array.from({ length: 12 }, () => new SellerClient().isAuthorized()))).every(Boolean));
    assert.equal(count(), 1);
    assert.equal(calls[0].method, "POST");
    assert.equal(calls[0].redirect, "error");
    assert.deepEqual(Object.keys(calls[0].body).sort(), ["accessToken", "refreshToken"]);
    assert.ok(calls[0].body.accessToken === old.accessToken && calls[0].body.refreshToken === old.refreshToken);
    assert.ok(calls.slice(1).every(call => call.body.accessToken === next.accessToken));
    assert.deepEqual(await readdir(dir), ["accio-token.json"]);
    await rename(legacy, file);
    const saved = JSON.parse(await read());
    assert.ok(saved.accessToken === next.accessToken && saved.token === next.accessToken
      && saved.refreshToken === next.refreshToken && saved.sgcookie === next.sgcookie);
    assert.equal(saved.note, "keep");
    assert.equal(saved.expiresAt, next.expiresAt * 1000);

    const expired = { ...near(), expiresAt: Date.now() - 1000 };
    await write(expired);
    const renewed = fresh();
    delete renewed.sgcookie;
    reply = () => Response.json(renewed);
    await writeFile(file + ".lock", "stale");
    const past = new Date(Date.now() - 90000);
    await utimes(file + ".lock", past, past);
    assert.ok(await seller.isAuthorized());
    const stored = JSON.parse(await read());
    assert.equal(stored.expiresAt, renewed.expiresAt);
    assert.ok(stored.sgcookie === expired.sgcookie && stored.accessToken === renewed.accessToken);

    const rejected = () => new Response("", { status: 401 });
    for (const denial of [rejected, () => Response.json({ success: false, code: "UNAUTHORIZED" }),
      () => Response.json({ success: false, data: { code: 401 } })]) {
      await write(fresh());
      calls.length = 0;
      const replacement = fresh();
      reply = () => Response.json(replacement);
      userinfo = () => calls.length === 1 ? denial() : member();
      assert.ok(await seller.isAuthorized());
      assert.equal(count(), 1);
      assert.equal(calls.length, 3);
      assert.ok(calls[2].body.accessToken === replacement.accessToken);
    }
    userinfo = rejected;
    reply = () => Response.json(fresh());
    calls.length = 0;
    await assert.rejects(seller.query("shop_categories"), /重新登录/);
    assert.equal(count(), 1);
    assert.equal(calls.length, 3);
    userinfo = member;

    const failing = near();
    const secrets = [failing.accessToken, failing.refreshToken, failing.sgcookie];
    const safe = text => secrets.every(secret => !text.includes(secret));
    await write(failing);
    calls.length = 0;
    reply = () => Response.json({ message: secrets.join(" ") }, { status: 503 });
    const realNow = Date.now;
    let now = realNow();
    try {
      Date.now = () => now;
      assert.ok(await seller.isAuthorized());
      assert.ok(await seller.isAuthorized());
      assert.equal(count(), 1);
      assert.ok(calls.at(-1).body.accessToken === failing.accessToken);
      assert.ok(await read() === JSON.stringify(failing));
      assert.equal(warnings.length, 1);
      for (const seconds of [5, 15, 30, 60, 60]) {
        const before = count();
        now += seconds * 1000 - 1;
        await checkExpiry();
        assert.equal(count(), before);
        now += 1;
        await checkExpiry();
        assert.equal(count(), before + 1);
      }
    } finally {
      Date.now = realNow;
    }
    userinfo = () => Response.json({ success: false, message: secrets.join(" ") }, { status: 503 });
    await assert.rejects(seller.query("shop_categories"), error => /HTTP 503/.test(error.message) && safe(error.message));
    userinfo = member;
    await write({ ...failing, expiresAt: Date.now() - 1000 });
    reply = () => { throw new Error(secrets.join(" ")); };
    const login = error => error.requiresLogin && /重新登录/.test(error.message) && safe(error.message);
    await assert.rejects(seller.query("shop_categories"), login);
    assert.ok(safe(warnings.join(" ")));
    calls.length = 0;
    await write({ ...expired, refreshToken: undefined });
    await assert.rejects(checkExpiry(), error => login(error) && /refreshToken/.test(error.message));
    assert.equal(count(), 0);
    for (const key of ["accessToken", "refreshToken", "expiresAt"]) {
      const bad = fresh();
      delete bad[key];
      reply = () => Response.json(bad);
      const input = { ...expired, accessToken: randomUUID() };
      await write(input);
      await assert.rejects(checkExpiry(), login);
      assert.ok(await read() === JSON.stringify(input));
    }
    assert.equal(count(), 3);
    await writeFile(file, "{");
    await assert.rejects(checkExpiry(), /JSON/);
    assert.equal(await read(), "{");
    const manual = fresh();
    await write(near());
    reply = async () => {
      await write(manual);
      return Response.json(fresh());
    };
    assert.ok(await seller.isAuthorized());
    assert.ok(calls.at(-1).body.accessToken === manual.accessToken);
    assert.ok(await read() === JSON.stringify(manual));
    assert.deepEqual(await readdir(dir), ["seller-session.json"]);

    // Separate Node processes share only the temporary file, never a network connection.
    await write(near());
    const child = `
      global.fetch = async () => {
        process.stdout.write("refresh");
        await new Promise(resolve => setTimeout(resolve, 250));
        return Response.json({accessToken: crypto.randomUUID(), refreshToken: crypto.randomUUID(), expiresAt: Date.now() + 86400000});
      };
      require("./seller-client").checkAuthorizationExpiry().catch(() => { process.exitCode = 1; });
    `;
    const launch = () => promisify(execFile)(process.execPath, ["-e", child], { cwd: __dirname, timeout: 15000 });
    const children = await Promise.all([launch(), launch(), launch()]);
    assert.equal(children.map(child => child.stdout).join(""), "refresh");
    assert.ok(children.every(child => !child.stderr));
    assert.ok(JSON.parse(await read()).expiresAt > Date.now() + 2 * hour);
    assert.deepEqual(await readdir(dir), ["seller-session.json"]);
    console.log("离线续期、写回、401 重试、退避、脱敏和跨进程互斥检查通过");
  } finally {
    global.fetch = savedFetch;
    console.warn = savedWarn;
    if (savedDir === undefined) delete process.env.PLUGIN_DATA;
    else process.env.PLUGIN_DATA = savedDir;
    if (savedThreshold === undefined) delete process.env[threshold];
    else process.env[threshold] = savedThreshold;
  }
}

// Exercise the real client with a temporary, isolated authorization directory and no network.
async function offlineGateway(root) {
  const SellerClient = require("./seller-client");
  const seller = new SellerClient();
  const savedFetch = global.fetch;
  const savedDir = process.env.PLUGIN_DATA;
  const calls = [];
  const sessionFile = path.join(root, "seller-session.json");
  async function rotate() {
    await writeFile(sessionFile, JSON.stringify({ accessToken: randomUUID(), expiresAt: Date.now() + 60000 }));
  }
  const conversationId = "own";
  const rows = [
    { conversationId, sellerLoginId: "me", sellerAliId: 11, contactAliId: 22 },
    { conversationId: "foreign", sellerLoginId: "someone", sellerAliId: 33, contactAliId: 44 },
  ];
  const card = { cardTypeValue: 2, paramsMap: { productId: "8" } };
  const solution = { name: "A", orderUrl: "omitted", discountFreight: { amount: "7", currency: "USD" }, transportTime: { minDays: 1 } };
  const results = new Map([
    ["rfq-quote-history-search", { data: { list: [{ rfqId: 7, quoteId: 9 }] } }],
    ["rfq-detail-search", { data: { items: [{ rfqId: 7 }] } }],
    ["rfq-detail-search-batch", { data: { successMap: { ID1abc: {} } } }],
    ["rfq-quote-detail", { data: { quoteId: 9 } }],
    ["rfq-quote-detail-batch", { data: { failedMap: { 9: "unavailable" } } }],
    ["query_recent_conversation", { data: { selfLoginId: "me", conversations: rows } }],
    ["query_conversation_msg_timeRange", { data: { messages: [{ timestamp: 123, senderAliId: 22, cardInfo: card }] } }],
    ["query_im_card_info", { data: { description: "card" } }],
    ["get_buyer_basic_info", { data: JSON.stringify({ buyer_level: "L1" }) }],
    ["query_seller_knowledge", { data: JSON.stringify({ knowledge: "policy" }) }],
    ["subaccount_query", { data: [{ self: true, admin: false, aliId: 11 }, { admin: true, aliId: 33 }] }],
    ["query_product_basic_info", { value: [{ prodId: 8 }] }],
    ["query_valid_orders", { value: [] }],
    ["query_products_by_metric_condition", { value: Array.from({ length: 501 }, (_, i) => i + 1) }],
    ["icbu_seller_query_lg_solution", { data: { expressSolutions: Array(4).fill(solution) } }],
    ["supplier_verification_recall", { payload: { candidates: [{ company_id: "123", extra: "omit" }] } }],
    ["supplier_verification_detail", { payload: { res: [{ company_id: "123" }] } }],
    ["global_hot_selling_products", { payload: { result: [{ title: "sample" }] } }],
  ]);
  try {
    process.env.PLUGIN_DATA = root;
    const query = (name, args) => seller.query(name, args);
    const secret = randomUUID();
    const expired = JSON.stringify({ accessToken: randomUUID(), expiresAt: Date.now() - 1000 });
    await writeFile(sessionFile, expired);
    let requests = 0;
    global.fetch = async () => {
      requests++;
      return new Response("sgcookie=" + secret, { status: 401 });
    };
    const requiresLogin = error => error.code === "ACCIO_LOCAL_AUTH" && error.requiresLogin === true
      && /重新登录.*seller-session\.json/.test(error.message) && !error.message.includes(secret);
    await assert.rejects(query("shop_categories"), requiresLogin);
    assert.equal(await seller.isAuthorized(), false);
    assert.equal(requests, 0);
    assert.equal(await readFile(sessionFile, "utf8"), expired);

    const legacy = JSON.stringify({
      token: randomUUID(), expiresAt: Math.floor(Date.now() / 1000) + 600, sgcookie: secret,
    });
    await writeFile(sessionFile, legacy);
    await assert.rejects(query("shop_categories"), requiresLogin);
    assert.equal(await seller.isAuthorized(), false);
    assert.equal(requests, 2);
    global.fetch = async () => Response.json({ success: false, message: "refresh_token=" + secret }, { status: 503 });
    await assert.rejects(query("shop_categories"), error =>
      /HTTP 503/.test(error.message) && !error.requiresLogin && !error.message.includes(secret));
    assert.equal(await readFile(sessionFile, "utf8"), legacy);

    results.set("rfq-aw-search", {
      data: { items: [], refreshToken: secret, refresh_token: secret, sgcookie: secret, "Set-Cookie": secret },
    });
    global.fetch = async (url, options) => {
      assert.ok(!options.body.includes(secret));
      const { accessToken, request } = JSON.parse(options.body);
      if (url === "https://phoenix-gw.alibaba.com/api/auth/userinfo") {
        return Response.json({ success: true, data: { userLevel: "freeMember" } });
      }
      assert.equal(url, "https://phoenix-gw.alibaba.com/api/mcp/proxy");
      assert.equal(request.method, "tools/call");
      const { name, arguments: args } = request.params;
      calls.push([name, args]);
      if (name === "diagnosis_list_recommend_products") {
        return Response.json({ id: request.id, error: { code: -32601, message: "Unknown tool " + accessToken } });
      }
      if (name === "list_risk_brand_name") return new Response("denied", { status: 403 });
      if (name === "data_advisor_shop_service_score") {
        return Response.json({ id: request.id, result: { isError: true, content: [{ type: "text", text: "Permission denied" }] } });
      }
      assert.ok(results.has(name), name);
      const business = { success: true, ...results.get(name) };
      const structuredContent = business.payload ? { result: JSON.stringify(business) } : business;
      const rpc = { id: request.id, result: { structuredContent } };
      if (name === "get_buyer_basic_info") {
        return new Response("data: " + JSON.stringify(rpc) + "\n\n", { headers: { "Content-Type": "text/event-stream" } });
      }
      return Response.json({ success: true, data: rpc });
    };
    assert.deepEqual((await query("rfq_search", { searchText: "lift" })).data, { items: [] });
    assert.equal(await readFile(sessionFile, "utf8"), legacy);
    results.set("rfq-aw-search", { data: { items: [{ rfqId: "ID1abc" }, { rfqId: 7 }] } });
    calls.length = 0;
    await rotate();
    console.log("离线授权过期、秒和毫秒有效期、重新登录提示及敏感字段过滤检查通过");
    await assert.rejects(query("rfq_detail", { rfqId: 7 }), /rfq_search/);
    await assert.rejects(query("supplier_verification_detail", { comp_id_list: ["123"] }), /recall/);
    await assert.rejects(query("get_buyer_basic_info", { conversationId }), /im_conversations/);
    await assert.rejects(query("query_valid_orders", { productId: 8, orderId: "345" }), /trade_orders/);
    assert.equal(calls.length, 0);
    await query("rfq_search", { searchText: "lift" });
    await query("rfq_detail", { rfqId: 7 });
    await query("rfq_detail_batch", { encRfqIds: ["ID1abc"] });
    assert.deepEqual(calls.at(-1), ["rfq-detail-search-batch", { encRfqIds: ["ID1abc"] }]);
    await assert.rejects(query("rfq_detail_batch", { rfqIds: [7, 8] }), /rfq_search/);
    await assert.rejects(query("rfq_quote_detail", { quoteId: 7 }), /rfq_quote_history/);
    await query("rfq_quote_history", {});
    await query("rfq_quote_detail", { quoteId: 9 });
    assert.ok((await query("rfq_quote_detail_batch", { quoteIds: [9] })).data.failedMap["9"]);
    const recall = await query("supplier_verification_recall", { supplier_name: "Sample" });
    assert.deepEqual(recall.data.candidates, [{ company_id: "123" }]);
    assert.equal(calls.at(-1)[1].candidates_only, true);
    await query("supplier_verification_detail", { comp_id_list: ["123"] });
    await assert.rejects(query("supplier_verification_detail", { comp_id_list: ["123", "456"] }), /recall/);
    results.set("supplier_verification_detail", { payload: { res: [{ comp_id: "999" }] } });
    await assert.rejects(query("supplier_verification_detail", { comp_id_list: ["123"] }), /核对/);
    assert.equal((await query("im_conversations", {})).data.conversations.length, 1);
    await assert.rejects(query("get_buyer_basic_info", { conversationId: "foreign" }), /im_conversations/);
    assert.equal((await query("get_buyer_basic_info", { conversationId, productId: 8 })).data.buyer_level, "L1");
    assert.deepEqual(calls.at(-1), ["get_buyer_basic_info", { selfAliId: 11, contactAliId: 22, prod_id: "8" }]);
    await assert.rejects(query("get_buyer_basic_info", { conversationId, productId: 99 }), /属于当前店铺/);
    const range = { startTime: Date.now() - 1000, endTime: Date.now() };
    await assert.rejects(query("im_history_range", { ...range, conversationId: "foreign" }), /im_conversations/);
    await assert.rejects(query("query_im_card_info", { conversationId, timestamp: 123 }), /结构化卡片/);
    await query("im_history_range", { ...range, conversationId });
    assert.deepEqual(calls.at(-1)[1], { ...range, conversationId, domain: "icbu", selfAliId: 11 });
    await query("query_im_card_info", { conversationId, timestamp: 123 });
    const { aliId, baseRequest } = calls.at(-1)[1];
    assert.equal(aliId, 11);
    assert.equal(baseRequest.fromAliId, 22);
    assert.equal(baseRequest.toAliId, 11);
    assert.equal(baseRequest.useAgentDescription, true);
    await query("query_seller_knowledge", { query: "MOQ?" });
    assert.deepEqual(calls.at(-1)[1], { query: "MOQ?", selfAliId: 11 });
    await assert.rejects(query("account_reply_diagnosis", { queryDate: "2025-01-01" }), /仅登录主账号/);
    await assert.rejects(query("query_valid_orders", { productId: 99 }), /属于当前店铺/);
    await query("query_valid_orders", { productId: 8 });
    assert.deepEqual(calls.at(-1)[1], { query: { prodId: 8 } });
    const before = calls.length;
    const condition = { metric: "PB", conditionType: "THRESHOLD_GAP", gap: 0, targetLevel: "GREAT" };
    assert.equal((await query("products_by_metric", condition)).value.length, 500);
    assert.deepEqual(calls.slice(before), [["query_products_by_metric_condition", { query: condition }]]);
    const routes = await query("logistics_solutions", { destinationCountryCode: "US", packageWeight: 1.2 });
    assert.equal(routes.data.expressSolutions.length, 3);
    assert.equal(routes.data.expressSolutions[0].discountFreight.currency, "USD");
    assert.ok(!JSON.stringify(routes).includes("orderUrl"));
    assert.equal(calls.at(-1)[1].querySolutionDTO.originCountryCode, "CN");
    assert.deepEqual((await query("global_hot_selling_products", { query: "lift" })).data, [{ title: "sample" }]);
    await assert.rejects(query("recommended_products", {}), error =>
      error.code === "TOOL_UNAVAILABLE" && /Unknown tool \[REDACTED\]/.test(error.message));
    await assert.rejects(query("list_risk_brand_name", { catIdList: [1] }), /TOOL_UNAVAILABLE/);
    await assert.rejects(query("shop_service_score", { statDate: "2025-01-01" }), /TOOL_UNAVAILABLE/);
    await rotate();
    await assert.rejects(query("get_buyer_basic_info", { conversationId }), /im_conversations/);
    await assert.rejects(query("rfq_quote_detail", { quoteId: 9 }), /rfq_quote_history/);
    await assert.rejects(query("rfq_detail", { rfqId: 7 }), /rfq_search/);
    await assert.rejects(query("supplier_verification_detail", { comp_id_list: ["123"] }), /recall/);
    console.log("离线网关契约、归属、换号隔离、结果裁剪和不可用错误检查通过");
  } finally {
    global.fetch = savedFetch;
    if (savedDir === undefined) delete process.env.PLUGIN_DATA;
    else process.env.PLUGIN_DATA = savedDir;
  }
}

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
      const env = process.env.PLUGIN_DATA ? { ...cfg.env, PLUGIN_DATA: process.env.PLUGIN_DATA } : cfg.env;
      await manager.startAll([{ ...cfg, env }]);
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
    const Plugin = require("./index");
    assert.deepEqual(new Plugin({}).capabilities, tools.map(tool => tool.definition.name));
    const upstream = new Set(tools.map(tool => tool.upstream));
    for (const name of [
      "rfq-detail-search", "rfq-quote-detail", "rfq-detail-search-batch", "rfq-quote-detail-batch",
      "get_buyer_basic_info", "query_seller_knowledge", "supplier_verification_recall", "supplier_verification_detail",
      "query_seller_chat_quality_check_detail", "query_seller_acct_dim_diag_data", "query_im_card_info",
      "query_conversation_msg_timeRange", "query_products_by_metric_condition", "diagnosis_list_recommend_products",
      "list_risk_brand_name", "query_valid_orders", "icbu_seller_query_lg_solution", "data_advisor_industry_buyer_channel",
      "data_advisor_industry_crowd_insight", "data_advisor_shop_flow_profile", "data_advisor_shop_service_score",
      "global_hot_selling_products",
    ]) assert.ok(upstream.has(name), name);
    assert.ok(definitions.every((item) => /^[\w-]{1,64}$/.test(item.name)));
    assert.deepEqual(definitions.map((item) => item.input_schema), tools.map(({ definition }) => definition.inputSchema));
    for (const definition of manager.clients.get(cfg.name).tools) {
      assert.match(definition.title, /[\u4e00-\u9fff]/, definition.name);
      assert.equal(definition.inputSchema.additionalProperties, false, definition.name);
      assert.equal(definition.annotations.idempotentHint, true, definition.name);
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
    await rejects("bgcheck_judge", {}, /不提供/);
    await rejects("rfq_search", { searchText: "lift", gmtOpenFrom: "2025-02-29 00:00:00" }, /日期/);
    await rejects("rfq_detail", {}, /一种/);
    await rejects("rfq_quote_detail", { rfqId: 1, quoteId: 2 }, /一种/);
    await rejects("rfq_detail", { rfqUrl: "https://example.com" }, /不受支持/);
    await rejects("rfq_detail_batch", { rfqIds: Array.from({ length: 21 }, (_, i) => i + 1) }, /无效/);
    await rejects("rfq_quote_detail_batch", { quoteIds: Array.from({ length: 11 }, (_, i) => i + 1) }, /无效/);
    await rejects("rfq_detail_batch", { encRfqIds: ["plain"] }, /无效/);
    await rejects("rfq_quote_detail_batch", { quoteIds: [1, 1] }, /无效/);
    await rejects("get_buyer_basic_info", {}, /缺少查询参数 conversationId/);
    await rejects("get_buyer_basic_info", { conversationId: "x", contactAliId: 1 }, /不受支持/);
    await rejects("query_seller_knowledge", { selfAliId: 3, query: "x" }, /不受支持/);
    await rejects("supplier_verification_recall", { supplier_name: "x", top_k: 101 }, /无效/);
    await rejects("supplier_verification_detail", { comp_id_list: [] }, /无效/);
    await rejects("query_im_card_info", { conversationId: "x", timestamp: 1, baseRequest: {} }, /不受支持/);
    await rejects("im_history_range", { conversationId: "x", startTime: 123, endTime: 456 }, /最近 30 天/);
    await rejects("account_reply_diagnosis", { queryDate: "2025-01-01", aliId: 1 }, /不受支持/);
    await rejects("chat_quality_detail", { queryDate: "2999-01-01" }, /前两天/);
    const rangeArgs = { metric: "FB", conditionType: "RANGE", compareType: "BETWEEN", compareValue: 2 };
    await rejects("products_by_metric", rangeArgs, /BETWEEN/);
    await rejects("products_by_metric", { ...rangeArgs, compareValueUpper: 1 }, /BETWEEN/);
    await rejects("products_by_metric", { ...rangeArgs, conditionType: "THRESHOLD_GAP", gap: 2 }, /THRESHOLD_GAP/);
    await rejects("list_risk_brand_name", { catIdList: [1, "2"] }, /无效/);
    await rejects("query_valid_orders", { orderId: "1" }, /缺少查询参数 productId/);
    await rejects("logistics_solutions", { destinationCountryCode: "US", packageWeight: 0 }, /无效/);
    await rejects("industry_buyer_channel", {}, /缺少查询参数 cateId/);
    await rejects("industry_crowd_insight", { nd: "1m", statDate: "2026-01-02" }, /月/);
    await rejects("shop_flow_profile", { startDate: "2026-01-01", endDate: "2026-01-02", indexName: "unknown" }, /无效/);
    await rejects("shop_service_score", { statDate: "2026-02-30" }, /日期无效/);
    await rejects("global_hot_selling_products", { query: "lift", platform: "other" }, /无效/);
    console.log("MCP 注册、Schema 与只读限制检查通过（" + definitions.length + " 个工具）");

    if (!live) {
      await rejects("shop_categories", {}, /找不到本机国际站卖家授权文件/);
      await rejects("shop_data_snapshot", {}, /找不到本机国际站卖家授权文件/);
      console.log("隔离环境中的缺失授权检查通过");
      await offlineRefresh(root);
      await offlineGateway(root);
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
    queries.push(
      ["chat_quality_detail", { queryDate: day(-2) }],
      ["account_reply_diagnosis", { queryDate: day(-2) }],
      ["query_seller_knowledge", { query: "What is the minimum order quantity?" }],
      ["products_by_metric", { conditionType: "RANGE", metric: "DUV", compareType: "LE", compareValue: 1 }],
      ["recommended_products", {}],
      ["logistics_solutions", { packageWeight: 1, destinationCountryCode: "US" }],
      ["industry_crowd_insight", { industryId: String(marketCategory ?? "TOTAL") }],
      ["shop_flow_profile", { startDate: day(-8), endDate: day(-2), indexName: "channel_total" }],
      ["shop_service_score", { statDate: day(-2) }],
      ["global_hot_selling_products", { query: "scissor lift" }],
    );
    if (marketCategory) queries.push(["industry_buyer_channel", { cateId: marketCategory }],
      ["list_risk_brand_name", { catIdList: [marketCategory] }]);
    else skip(["industry_buyer_channel", "list_risk_brand_name"], "未取得类目 ID");
    if (productId) queries.push(["query_valid_orders", { productId }]);
    else skip(["query_valid_orders"], "缺少本店商品 ID");
    const suppliers = await query("supplier_verification_recall", { supplier_name: "Qingdao Etrip Smart Home", top_k: 1 });
    if (suppliers.candidates.length) {
      queries.push(["supplier_verification_detail", { comp_id_list: [suppliers.candidates[0].company_id] }]);
    } else skip(["supplier_verification_detail"], "未返回供应商候选");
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
    const rfq = rfqs.items.find(row => positiveId(row.rfqId) || /^ID1/.test(row.rfqId));
    if (rfq) {
      const numeric = positiveId(rfq.rfqId);
      const single = numeric ? { rfqId: numeric } : { encRfqId: rfq.rfqId };
      const batch = numeric ? { rfqIds: [numeric] } : { encRfqIds: [rfq.rfqId] };
      queries.push(["rfq_detail", single], ["rfq_detail_batch", batch], ["rfq_quote_detail", single], ["rfq_quote_detail_batch", batch]);
    } else skip(["rfq_detail", "rfq_detail_batch", "rfq_quote_detail", "rfq_quote_detail_batch"], "未返回 RFQ ID");
    if (listedConversation) {
      const { conversationId } = listedConversation;
      const history = await query("im_history", { conversationId, count: 10 });
      const card = history.messages?.find(row => row.cardInfo || row.baseRequest);
      if (card) queries.push(["query_im_card_info", { conversationId, timestamp: Number(card.timestamp) }]);
      else skip(["query_im_card_info"], "会话历史未返回结构化卡片参数");
      queries.push(["im_history_range", { conversationId, startTime: Date.now() - 7 * 86400000, endTime: Date.now() }]);
      if (listedConversation.contactAliId) queries.push(["get_buyer_basic_info", { conversationId }]);
      else skip(["get_buyer_basic_info"], "会话未提供买家 ID");
    } else skip(["im_history", "im_history_range", "query_im_card_info", "get_buyer_basic_info"], "当前账号没有可用卖家会话 ID");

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
        if (name === "logistics_solutions") {
          assert.ok(data.expressSolutions.length <= 3);
          assertExcludedFields(data, ["orderUrl", "solutionChargeId"], name);
        }
        if (name === "products_by_metric") assert.ok(Array.isArray(data) && data.length <= 500);
        if (name === "rfq_detail_batch" || name === "rfq_quote_detail_batch") {
          console.log(name, "明细成功数", Object.keys(data.successMap ?? {}).length, "失败数", Object.keys(data.failedMap ?? {}).length);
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
