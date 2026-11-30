"use strict";

const { randomUUID } = require("node:crypto");
const { readFile } = require("node:fs/promises");
const path = require("node:path");
const { byName, validateInput, peerMetricFields, shopHistoryMetrics } = require("./seller-tools");

const GATEWAY = "https://phoenix-gw.alibaba.com";
const localAuthDir = path.join(__dirname, ".auth");
const shanghaiDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai", dateStyle: "short" });
const dayMs = 24 * 60 * 60 * 1000;
const categoryProductFields = ["prodName", "prodId", "supplierCnName", "statDate", "countryId", "cateName"];
const categoryRankIndices = ["abCntIndex", "prepayOrdCntIndex", "recOrdAmtIndex", "uvDetailIndex"];
const peerProductFields = ["id", "prodName", "subject", "categoryId", "cateName", "statDate",
  ...Object.values(peerMetricFields)];

// Keep diagnostic text and original measurement units. Upstream also returns navigation,
// report receipts and task controls that have no role in a read-only result.
const diagnosisFields = ["diagnoseTitle", "diagnoseSummary", "aiSalesWeekDiagnoseList", "scope", "beginDate",
  "endDate", "indicatorList", "name", "value", "valueVsAvg", "cycleCRC", "maTaskList", "title", "desc",
  "actionTips", "actionDesc", "status", "current", "target"];
const ratingFields = ["starRatingEnabled", "statDate", "finalStar", "displayLevelStar", "pageLevelStar",
  "directLevelStar", "directEnabled", "predictScoreHighestTrackType", "trackList", "trackType", "trackName",
  "star", "score", "scoreHighestTrack", "thresholdAllReached", "cateLv2BeatRate", "abilityList", "abilityName",
  "abilityCode", "indicatorList", "name", "indicatorName", "indicatorCode", "currentValue", "nextStarCateLv2Value",
  "thresholdList", "title", "completed", "relation", "thresholdValue", "value", "unitType", "unitName",
  "valueType", "displayText", "alert", "down", "description", "lastRatingValue", "scoreDelta"];

function authError(message) {
  return Object.assign(new Error(message), { code: "ACCIO_LOCAL_AUTH" });
}

async function readToken() {
  const directories = process.env.PLUGIN_DATA ? [process.env.PLUGIN_DATA, localAuthDir] : [localAuthDir];
  const files = directories.flatMap(directory =>
    ["seller-session.json", "accio-token.json"].map(name => path.join(directory, name)));

  for (const file of files) {
    let raw;
    try {
      raw = await readFile(file, "utf8");
    } catch (error) {
      if (error.code === "ENOENT") continue;
      throw authError("无法读取本机国际站卖家授权文件（" + error.code + "）");
    }

    let credential;
    try {
      credential = JSON.parse(raw.replace(/^\uFEFF/, ""));
    } catch {
      throw authError("本机国际站卖家授权文件不是有效的 JSON");
    }

    const token = credential?.accessToken || credential?.token;
    if (typeof token !== "string" || !token.trim()) throw authError("本机国际站卖家授权缺少 accessToken");
    const expiry = Number(credential.expiresAt);
    const expiresAt = expiry < 1e12 ? expiry * 1000 : expiry;
    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
      throw authError("本机国际站卖家授权已过期或有效期无效，请更新本机卖家授权文件");
    }
    return token;
  }
  throw authError("找不到本机国际站卖家授权文件 seller-session.json");
}

function redacted(value, token) {
  return String(value ?? "").replaceAll(token, "[REDACTED]");
}

function upstreamError(label, failure, token) {
  const nested = failure?.error ?? failure?.data?.error;
  const code = nested?.errorCode ?? nested?.code ?? failure?.errorCode ?? failure?.code ?? failure?.rc;
  const message = nested?.errorMsg ?? nested?.message ?? (typeof nested === "string" ? nested : undefined)
    ?? failure?.errorMsg ?? failure?.message ?? failure?.msg;
  const detail = [code, message].filter((part) => typeof part === "string" || typeof part === "number")
    .map((part) => redacted(part, token)).join(" · ");
  return new Error(label + (detail ? "（" + detail.slice(0, 500) + "）" : ""));
}

function parseGatewayPayload(raw, eventStream, id) {
  if (!eventStream) return JSON.parse(raw);

  for (const event of raw.split(/\r?\n\r?\n/)) {
    const data = event.split(/\r?\n/).filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).replace(/^ /, "")).join("\n");
    if (!data) continue;
    let value;
    try { value = JSON.parse(data); } catch { continue; }
    if ((id != null && (value?.id === id || value?.data?.id === id)) || value?.success === false) return value;
    if (value?.error && value.id == null) return value;
    if (id == null && typeof value?.success === "boolean") return value;
    if (/^event:[ \t]*error\r?$/m.test(event)) {
      return { ...value, ...value?.error, success: false };
    }
  }
  throw new Error("卖家连接器网关的响应流缺少对应的查询结果");
}

async function post(endpoint, body, token, signal, id) {
  const timeout = AbortSignal.timeout(18000);
  let response;
  let raw;
  try {
    response = await fetch(GATEWAY + endpoint, {
      method: "POST",
      redirect: "error",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "x-language": "zh-CN",
        "x-timezone": "Asia/Shanghai",
      },
      body: JSON.stringify({ accessToken: token, ...body }),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    raw = await response.text();
  } catch (error) {
    const detail = error.cause?.code || error.message;
    throw upstreamError("卖家连接器请求失败", { message: detail }, token);
  }

  let payload;
  try {
    payload = parseGatewayPayload(raw, response.headers.get("content-type")?.includes("text/event-stream"), id);
  } catch (error) {
    if (!response.ok) throw new Error("卖家连接器网关返回 HTTP " + response.status);
    if (error instanceof SyntaxError) throw new Error("卖家连接器网关返回了无效的 JSON");
    throw error;
  }
  if (!response.ok) {
    throw upstreamError("卖家连接器网关返回 HTTP " + response.status, payload, token);
  }
  if (payload?.success === false) throw upstreamError("卖家连接器网关拒绝请求", payload, token);
  if (payload?.error && payload.id == null) throw upstreamError("卖家连接器网关拒绝请求", payload, token);
  return payload;
}

async function requireFreeMember(token, signal) {
  const payload = await post("/api/auth/userinfo", {}, token, signal);
  const level = payload?.data?.userLevel;
  if (payload?.success !== true || typeof level !== "string") throw new Error("卖家连接器未返回可用的会员等级");
  if (level !== "freeMember") throw authError("此连接器要求使用免费会员账号（freeMember）");
}

async function queryGateway(name, args, token, signal) {
  const id = randomUUID();
  const payload = await post("/api/mcp/proxy", {
    requestId: id,
    request: { jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } },
  }, token, signal, id);
  const rpc = payload?.success === true ? payload.data : payload;
  if (rpc?.id !== id) throw new Error("卖家连接器 MCP 响应 ID 与请求不符");
  if (rpc.error) throw upstreamError("卖家连接器 MCP 查询失败", rpc.error, token);
  const result = rpc.result;
  const content = Array.isArray(result?.content)
    ? result.content.find((block) => block?.type === "text")?.text
    : undefined;
  let business = result?.structuredContent;
  if (business == null && typeof content === "string") {
    try { business = JSON.parse(content); } catch { /* Some tool errors are plain text. */ }
  }
  if (result?.isError || result?.success === false || result?.error) {
    const failure = business?.success === false ? business : {
      error: result.error ?? business?.error,
      errorCode: result.errorCode, errorMsg: result.errorMsg || content,
    };
    throw upstreamError("国际站查询失败", failure, token);
  }
  if (business?.success === false || business?.error) throw upstreamError("国际站查询失败", business, token);
  if (business?.success !== true) throw new Error("国际站未返回可确认的查询结果");
  return business;
}

function aliId(value) {
  if (Number.isSafeInteger(value) && value > 0) return String(value);
  if (typeof value === "string" && /^[1-9]\d*$/.test(value)) return value;
  return null;
}

async function queryShopAccounts(token, signal) {
  const { data } = await queryGateway("subaccount_query", {}, token, signal);
  if (!Array.isArray(data)) throw new Error("国际站未返回有效的店铺账号列表");
  const self = data.filter((account) => account?.self === true);
  const selfAliId = self.length === 1 && aliId(self[0].aliId);
  if (!selfAliId) throw new Error("无法确认当前登录的国际站卖家账号");
  return data;
}

async function queryShopIdentity(token, signal, expectedShopId) {
  const accounts = await queryShopAccounts(token, signal);
  const admins = accounts.filter((account) => account?.admin === true);
  const adminId = admins.length === 1 ? Number(aliId(admins[0].aliId)) : 0;
  if (!Number.isSafeInteger(adminId) || adminId <= 0) throw new Error("无法确认当前店铺的主账号");

  const { data, businessSuccess } = await queryGateway("ai_minisite_get_company_info", {
    request: { aliId: adminId, dataType: "all", language: "zh_CN" },
  }, token, signal);
  const id = aliId(data?.companyId);
  if (businessSuccess !== true || !id) throw new Error("无法确认当前授权店铺的公司 ID");
  if (expectedShopId !== undefined && id !== expectedShopId) {
    throw Object.assign(new Error("当前授权店铺与所选店铺不一致"), { code: "ACCIO_SHOP_MISMATCH" });
  }

  let name = "";
  try {
    const url = new URL(data.ossUrl);
    if (url.origin !== "https://skill.accio.com" || url.username || url.password || !url.pathname.endsWith(".json")) {
      throw new Error("无效的店铺资料地址");
    }
    const timeout = AbortSignal.timeout(5000);
    const response = await fetch(url, {
      redirect: "error",
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      throw new Error("店铺资料查询失败");
    }
    const chunks = [];
    let bytes = 0;
    for await (const chunk of response.body) {
      bytes += chunk.byteLength;
      if (bytes > 1024 * 1024) throw new Error("店铺资料响应超过限制");
      chunks.push(chunk);
    }
    const info = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    const companyName = info?.companyBasicInfo?.companyBasicInfo?.companyName;
    if (typeof companyName === "string" && !companyName.includes(token)) name = companyName.trim();
  } catch {
    signal?.throwIfAborted();
  }
  signal?.throwIfAborted();
  return { id, name };
}

function dayTimestamp(value) {
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && !value.startsWith("0000") && date.toISOString().slice(0, 10) === value
    ? date.getTime() : NaN;
}

function scopeSearchTrend({ data }, { startDate, endDate }) {
  if (data === null) return { success: true, data: null };
  if (Array.isArray(data) && data.length === 0) return { success: true, data: [] };
  if (!Array.isArray(data) || data.length !== 1 || !data[0] || typeof data[0] !== "object" || Array.isArray(data[0])) {
    throw new Error("国际站未返回有效的搜索渠道趋势");
  }
  const fields = {
    shop_uv: "detailUv",
    fb_mc_uv: "fbUv",
    fb_uv: "tmUv",
    visitor_to_fb_rate: "uvAbRate",
  };
  const series = {};
  for (const [key, field] of Object.entries(fields)) {
    if (!Array.isArray(data[0][key])) continue;
    series[key] = data[0][key]
      .filter((row) => typeof row?.statDate === "string" && Number.isFinite(dayTimestamp(row.statDate))
        && row.statDate >= startDate && row.statDate <= endDate)
      .map((row) => pickScalars(row, ["statDate", field, field + "RivalAvg", field + "RivalGood"]));
  }
  return { success: true, data: [series] };
}

function shopHistory(data, dates) {
  if (data !== null && !Array.isArray(data)) throw new Error("国际站未返回有效的店铺经营日报");
  const datesInRange = new Set(dates);
  const rowsByDate = new Map();
  const seenDates = new Set();
  let ignoredRows = 0;
  for (const row of data ?? []) {
    if (!datesInRange.has(row?.statDate) || row.statisticsType !== "day") {
      ignoredRows++;
      continue;
    }
    const date = row.statDate;
    if (seenDates.has(date)) {
      ignoredRows += rowsByDate.delete(date) ? 2 : 1;
      continue;
    }
    seenDates.add(date);
    const values = {};
    for (const key of Object.keys(shopHistoryMetrics)) {
      const raw = row[key];
      const value = typeof raw === "string" && /^\d+$/.test(raw) ? Number(raw) : raw;
      if (Number.isSafeInteger(value) && value >= 0) values[key] = value;
    }
    if (!Object.keys(values).length) {
      ignoredRows++;
      continue;
    }
    rowsByDate.set(date, { date, source: "shop_summary", values });
  }
  const missingDates = dates.filter((date) => !rowsByDate.has(date));
  return {
    history: dates.filter((date) => rowsByDate.has(date)).map((date) => rowsByDate.get(date)),
    coverage: { expectedDays: dates.length, availableDays: rowsByDate.size, missingDates, ignoredRows },
  };
}

async function verifyProduct(productId, token, signal) {
  const result = await queryGateway("query_product_basic_info", { query: { prodIds: [productId] } }, token, signal);
  if (!Array.isArray(result.value) || !result.value.some((product) => aliId(product?.prodId) === String(productId))) {
    throw new Error("无法确认该商品属于当前店铺");
  }
}

function scopeTradeOrders(result, sellerAliIds) {
  const { start, limit, totalCount } = result.data ?? {};
  const tradeList = totalCount === 0 && result.data.tradeList === null ? [] : result.data?.tradeList;
  if (!Array.isArray(tradeList) || !Number.isSafeInteger(start) || start < 0
    || !Number.isSafeInteger(limit) || limit < 1 || !Number.isSafeInteger(totalCount) || totalCount < 0
    || tradeList.length > limit || (tradeList.length && start + tradeList.length > totalCount)) {
    throw new Error("国际站未返回可确认的交易分页结果");
  }
  const sellerOrders = tradeList.filter((order) => sellerAliIds.has(aliId(order?.seller?.aliId)));
  const end = start + tradeList.length;
  if (!tradeList.length && end < totalCount) throw new Error("国际站交易分页结果无法继续查询");
  const fullScope = start === 0 && end === totalCount && tradeList.every((order) => aliId(order?.seller?.aliId));
  return { ...result, data: {
    tradeList: sellerOrders,
    start,
    limit,
    nextStart: end < totalCount ? end : null,
    totalCount: fullScope ? sellerOrders.length : null,
  } };
}

function validatePeerDates({ statDate, statisticsType }) {
  if (statisticsType === "week") {
    if (statDate !== undefined) throw new Error("按周查询同行商品时请省略统计日期");
    return;
  }
  if (statDate === undefined) throw new Error("按日或按月查询同行商品须提供统计日期");
  const date = new Date(statDate + "T00:00:00Z");
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== statDate) {
    throw new Error("同行商品统计日期无效");
  }
  const today = Date.parse(shanghaiDate.format(new Date()) + "T00:00:00Z");
  const age = today - date.getTime();
  if (age < 0 || age > 90 * dayMs) throw new Error("同行商品统计日期须在近 90 天内");
  if (statisticsType === "month" && date.getUTCDate() !== 1) throw new Error("按月查询同行商品须提供该月 1 日");
}

function pickScalars(row, fields) {
  const picked = {};
  for (const field of fields) {
    if (!Object.hasOwn(row, field)) continue;
    const value = row[field];
    if (value === null || typeof value === "string" || typeof value === "number") picked[field] = value;
  }
  return picked;
}

function copyAlibabaLinks(target, row, fields) {
  for (const field of fields) {
    const value = row[field];
    if (value === null) target[field] = null;
    if (typeof value !== "string") continue;
    let url;
    try { url = new URL(value.startsWith("//") ? "https:" + value : value); } catch { continue; }
    if (!["https:", "http:"].includes(url.protocol) || (url.hostname !== "alibaba.com" && !url.hostname.endsWith(".alibaba.com"))
      || url.username || url.password || url.port) continue;
    target[field] = url.origin + url.pathname;
  }
}

function latestIndex(index) {
  let latest;
  let latestDate = "";
  for (const point of index) {
    if (typeof point?.ds !== "string" && typeof point?.ds !== "number") continue;
    const date = String(point.ds).replaceAll("-", "");
    if (!/^\d{8}$/.test(date) || date <= latestDate) continue;
    latest = point;
    latestDate = date;
  }
  return latest ? [pickScalars(latest, ["tagValue", "ds"])] : [];
}

function copyRankIndices(target, row) {
  for (const field of categoryRankIndices) {
    if (Array.isArray(row[field])) target[field] = latestIndex(row[field]);
    if (row[field] === null) target[field] = null;
  }
}

function peerSort(rows, requested) {
  const field = peerMetricFields[requested];
  const values = rows.map((row) => row[field]);
  const comparable = values.length > 0 && values.every(Number.isFinite);
  return {
    requested,
    field,
    observedDescending: comparable ? values.every((value, index) => index === 0 || value <= values[index - 1]) : null,
    allTied: comparable ? values.every((value) => value === values[0]) : null,
  };
}

function scopeRankedProducts(result, name, orderBy) {
  if (result.data === null) return { success: true, data: null };
  const peer = name === "peer_products";
  const rows = peer ? result.data?.data : result.data;
  if (!Array.isArray(rows) || rows.some((row) => !row || typeof row !== "object" || Array.isArray(row))) {
    throw new Error("国际站未返回可确认的商品列表");
  }
  const data = rows.map((row) => {
    const picked = pickScalars(row, peer ? peerProductFields : categoryProductFields);
    copyAlibabaLinks(picked, row, peer ? ["detailUrl"] : ["shopUrl", "detailUrl"]);
    if (!peer) copyRankIndices(picked, row);
    return picked;
  });
  return { success: true, data: peer ? { ...pickScalars(result.data, ["recordCount"]), data, sort: peerSort(rows, orderBy) } : data };
}

function scopeCategoryStores(result) {
  if (result.data === null) return { success: true, data: null };
  if (!Array.isArray(result.data) || result.data.some((row) => !row || typeof row !== "object" || Array.isArray(row))) {
    throw new Error("国际站未返回可确认的行业店铺列表，可通过 category_products 查找候选店铺");
  }
  const data = result.data.map((row) => {
    const picked = pickScalars(row, ["supplierCnName", "supplierEnName", "company_name_cn", "company_name_en",
      "companyId", "domainId", "countryId", "sellerScore", "statDate", "ab_cnt", "prepay_ord_cnt", "rec_ord_amt",
      "uv_detail", "abCnt", "prepayOrdCnt", "recOrdAmt", "uvDetail"]);
    copyAlibabaLinks(picked, row, ["shopUrl", "company_minisite_url"]);
    copyRankIndices(picked, row);
    return picked;
  });
  return { success: true, data };
}

function scopeMarketOpportunities(result, input, currentPage) {
  if (result.data === null) return result;
  if (!Array.isArray(result.data)) throw new Error("国际站未返回可确认的细分市场列表");
  const leafName = input.leafCategoryName?.trim().toLowerCase();
  const data = result.data.filter(row => row && typeof row === "object" && !Array.isArray(row)
    && (!input.countryId || row.countryId === input.countryId)
    && (!leafName || (typeof row.cateLeafDesc === "string" && row.cateLeafDesc.trim().toLowerCase() === leafName)));
  if (!input.includeDailyTrend) {
    for (const row of data) {
      delete row.needsIndexDayValue;
      delete row.supplyIndexDayValue;
      delete row.supplyNeedsRateDayValue;
      delete row.busProdRateDayValue;
    }
  }
  return { ...result, data, coverage: { currentPage, sourceRows: result.data.length, matchedRows: data.length } };
}

class SellerClient {
  constructor() {
    this.sessionToken = null;
    this.sellerConversations = new Set();
  }

  async isAuthorized() {
    try {
      await requireFreeMember(await readToken());
      return true;
    } catch (error) {
      if (error.code === "ACCIO_LOCAL_AUTH") return false;
      throw error;
    }
  }

  async collectShopData({ expectedShopId, signal } = {}) {
    signal?.throwIfAborted();
    const input = expectedShopId === undefined ? {} : { expectedShopId };
    validateInput(input, byName.get("shop_data_snapshot").definition.inputSchema);
    const token = await readToken();
    await requireFreeMember(token, signal);
    const shop = await queryShopIdentity(token, signal, expectedShopId);
    const today = Date.parse(shanghaiDate.format(new Date()) + "T00:00:00Z");
    const dates = Array.from({ length: 30 }, (_, index) =>
      new Date(today - (31 - index) * dayMs).toISOString().slice(0, 10));
    const range = { startDate: dates[0], endDate: dates.at(-1) };
    const { upstream, wrapper, defaults } = byName.get("shop_summary");
    const { data } = await queryGateway(upstream, { [wrapper]: { ...defaults, ...range } }, token, signal);
    signal?.throwIfAborted();
    const metrics = Object.entries(shopHistoryMetrics).map(([key, metadata]) => ({ key, ...metadata }));
    return { shop, range, metrics, ...shopHistory(data, dates) };
  }

  async query(name, input = {}, { signal } = {}) {
    if (name === "customer_detail") throw new Error("当前免费会员连接器的 CRM 客户资料查询已不可用");
    const tool = byName.get(name);
    if (!tool) throw new Error("此插件不提供所请求的工具");
    validateInput(input, tool.definition.inputSchema);
    if (name === "shop_data_snapshot") return this.collectShopData({ ...input, signal });
    if (input.startDate && input.endDate && input.startDate > input.endDate) {
      throw new Error("开始日期晚于结束日期");
    }
    if (input.minScore > input.maxScore) throw new Error("最低分高于最高分");
    if (name === "product_tier_summary" || name === "product_tier_changes") {
      const dates = name === "product_tier_summary"
        ? [input.startDate, input.endDate]
        : [input.beforeDate, input.afterDate];
      for (const value of dates) {
        if (value === undefined) continue;
        const dateText = value.replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3");
        const date = new Date(dateText + "T00:00:00Z");
        if (dateText.startsWith("0000") || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== dateText) {
          throw new Error("查询日期无效");
        }
      }
      if (name === "product_tier_changes" && input.beforeDate >= input.afterDate) {
        throw new Error("对比目标日期须晚于基准日期");
      }
    }
    const args = { ...tool.defaults, ...input };
    if (name === "shop_search_channel_trend") {
      const start = dayTimestamp(args.startDate);
      const end = dayTimestamp(args.endDate);
      const today = dayTimestamp(shanghaiDate.format(new Date()));
      if (!Number.isFinite(start) || !Number.isFinite(end)) throw new Error("查询日期无效");
      if (end > today - 2 * dayMs) throw new Error("结束日期最晚为北京时间前两天");
      if (end - start >= 30 * dayMs) throw new Error("查询范围最长为 30 天");
    }
    if (name === "peer_products") validatePeerDates(args);
    if (args.queryDate && (name === "product_workbench_metrics" || name === "shop_reply_benchmark")) {
      const dateText = name === "product_workbench_metrics"
        ? args.queryDate.replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3")
        : args.queryDate;
      const date = new Date(dateText + "T00:00:00Z");
      if (dateText.startsWith("0000") || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== dateText) {
        throw new Error("查询日期无效");
      }
      if (name === "shop_reply_benchmark") {
        const today = Date.parse(shanghaiDate.format(new Date()) + "T00:00:00Z");
        if (today - date.getTime() < 2 * dayMs) throw new Error("回复对标日期最晚为北京时间前两天");
      }
    }
    if (name === "rfq_search") {
      if (!args.searchText && !args.cateId) throw new Error("查询 RFQ 需要英文关键词或类目 ID");
      if (args.cateId) args.categoryIds = [args.cateId];
      if (args.countryCode) args.countryCodes = [args.countryCode];
      delete args.cateId;
      delete args.countryCode;
    }
    if (name === "trade_orders") {
      if (args.pendingPaymentOnly) args.statusList = ["unpay", "relating"];
      delete args.pendingPaymentOnly;
    }
    if (name === "market_country_rank") delete args.includeProductExamples;
    if (name === "market_opportunities") {
      delete args.includeDailyTrend;
      delete args.leafCategoryName;
    }

    const token = await readToken();
    if (token !== this.sessionToken) {
      this.sessionToken = token;
      this.sellerConversations.clear();
    }

    if (name === "im_conversations" || name === "im_history") {
      args.domain = "icbu";
      args.limitTimeStamp ??= Date.now();
    }
    if (name === "im_history" && !this.sellerConversations.has(input.conversationId)) {
      throw new Error("请先用 im_conversations 查询本人作为卖家的会话，并使用返回的会话 ID");
    }

    await requireFreeMember(token, signal);
    if (Object.hasOwn(args, "productId")) await verifyProduct(args.productId, token, signal);
    const isWorkbenchQuery = name === "product_workbench_metrics" || name === "product_requirements";
    if (isWorkbenchQuery || name === "product_tier_changes") {
      args.prodIds = [args.productId];
      delete args.productId;
    }
    let shopAccounts;
    if (name === "trade_orders") {
      const accounts = await queryShopAccounts(token, signal);
      shopAccounts = new Set(accounts.map((account) => aliId(account?.aliId)).filter(Boolean));
    }

    let result = await queryGateway(tool.upstream, tool.wrapper ? { [tool.wrapper]: args } : args, token, signal);
    if (name === "product_tier_changes" && (
      !Array.isArray(result.value) || result.value.length > 1 || result.value.some((row) =>
        aliId(row?.prodId) !== String(input.productId) || typeof row.beforeSnapshotAvailable !== "boolean"
        || typeof row.afterSnapshotAvailable !== "boolean")
    )) {
      throw new Error("国际站未返回可确认的本店商品层级变化结果");
    }
    if (isWorkbenchQuery) {
      if (!Array.isArray(result.value) || result.value.length > 1 || result.value.some((row) =>
        aliId(row?.prodId) !== String(input.productId) || typeof row.date !== "string" || !row.date.trim()
        || (name === "product_workbench_metrics"
          ? !row.metrics || typeof row.metrics !== "object" || Array.isArray(row.metrics)
          : row.level !== input.level)
      )) {
        throw new Error("国际站未返回可确认的本店商品工作台结果");
      }
    }
    if (name === "im_conversations") result = this.scopeConversations(result, token);
    if (name === "trade_orders") result = scopeTradeOrders(result, shopAccounts);
    if (name === "category_products" || name === "peer_products") result = scopeRankedProducts(result, name, args.orderBy);
    if (name === "category_stores") result = scopeCategoryStores(result);
    if (name === "shop_search_channel_trend") result = scopeSearchTrend(result, args);
    if (name === "shop_star_rating" || name === "shop_diagnosis") {
      const fields = name === "shop_star_rating" ? ratingFields : diagnosisFields;
      if (result.data !== null && (!result.data || typeof result.data !== "object" || Array.isArray(result.data))) {
        throw new Error("国际站未返回有效的店铺报告");
      }
      result = { success: true, data: JSON.parse(JSON.stringify(result.data, fields)) };
    }
    if (name === "product_tariff_estimate") {
      if (String(result.code) !== "200") throw upstreamError("国际站关税查询失败", result, token);
      result = { ...result, originCountryCode: input.originCountryCode, destinationCountryCode: input.destinationCountryCode };
    }
    if (name === "market_opportunities") result = scopeMarketOpportunities(result, input, args.currentPage);
    if (name === "market_country_rank" && !input.includeProductExamples && Array.isArray(result.data)) {
      for (const row of result.data) if (row) delete row.prodInfoList;
    }
    return JSON.parse(JSON.stringify(result, (_, value) => typeof value === "string" ? redacted(value, token) : value));
  }

  scopeConversations(result, token) {
    const data = result.data;
    if (!Array.isArray(data?.conversations)) throw new Error("国际站未返回有效的会话列表");
    const rows = data.selfLoginId
      ? data.conversations.filter((row) => row?.sellerLoginId === data.selfLoginId)
      : [];
    if (this.sessionToken === token && rows.length) {
      for (const row of rows) {
        if (typeof row.conversationId === "string") this.sellerConversations.add(row.conversationId);
      }
    }
    return { ...result, data: { ...data, conversations: rows } };
  }
}

module.exports = SellerClient;
