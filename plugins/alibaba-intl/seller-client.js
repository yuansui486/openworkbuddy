"use strict";

const { createHash, randomUUID } = require("node:crypto");
const { lstat, open, readFile, rename, unlink } = require("node:fs/promises");
const path = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");
const { byName, validateInput, peerMetricFields, shopHistoryMetrics } = require("./seller-tools");

const GATEWAY = "https://phoenix-gw.alibaba.com";
const localAuthDir = path.join(__dirname, ".auth");
const refreshBackoffMs = [5000, 15000, 30000, 60000];
const refreshInFlight = new Map();
const refreshFailures = new Map();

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

/** @param {string} message */
function authError(message) {
  return Object.assign(new Error(message), { code: "ACCIO_LOCAL_AUTH" });
}

/** @param {string} reason */
function loginRequired(reason) {
  return Object.assign(authError(reason + "，请重新登录并更新本机卖家授权文件 seller-session.json"), {
    requiresLogin: true,
  });
}

/** @param {unknown} value */
function nonempty(value) {
  return typeof value === "string" && value.trim().length > 0;
}

/** @param {unknown} value */
function expiryMs(value) {
  const n = typeof value === "number" || nonempty(value) ? Number(value) : NaN;
  const ms = n < 1e12 ? n * 1000 : n;
  if (!Number.isSafeInteger(ms) || ms <= 0 || ms > 8.64e15) throw loginRequired("本机卖家授权有效期无效");
  return ms;
}

/** @param {string} file */
async function loadCredential(file) {
  const raw = await readFile(file, "utf8");
  let fields;
  try {
    fields = JSON.parse(raw.replace(/^\uFEFF/, ""));
  } catch {
    throw authError("本机国际站卖家授权文件不是有效的 JSON");
  }
  const accessToken = fields?.accessToken || fields?.token;
  if (!nonempty(accessToken)) throw authError("本机国际站卖家授权缺少 accessToken");
  const version = createHash("sha256").update(raw).digest("hex");
  return { file, fields, accessToken, expiresAt: expiryMs(fields.expiresAt), version };
}

/** @typedef {Awaited<ReturnType<typeof loadCredential>>} Credential */

async function findCredential() {
  const directories = process.env.PLUGIN_DATA ? [process.env.PLUGIN_DATA, localAuthDir] : [localAuthDir];
  for (const directory of directories) {
    for (const name of ["seller-session.json", "accio-token.json"]) {
      try {
        return await loadCredential(path.resolve(directory, name));
      } catch (error) {
        if (error.code === "ENOENT") continue;
        if (error.code === "ACCIO_LOCAL_AUTH") throw error;
        throw authError("无法读取本机国际站卖家授权文件");
      }
    }
  }
  throw authError("找不到本机国际站卖家授权文件 seller-session.json");
}

/** @param {string} file */
async function acquireRefreshLock(file) {
  const lock = file + ".lock";
  const owner = randomUUID();
  const deadline = Date.now() + 12000;
  while (Date.now() < deadline) {
    try {
      const handle = await open(lock, "wx", 0o600);
      try { await handle.writeFile(owner); } finally { await handle.close(); }
      return async () => {
        if (await readFile(lock, "utf8") === owner) await unlink(lock);
      };
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      try {
        if (Date.now() - (await lstat(lock)).mtimeMs > 60000) await unlink(lock);
      } catch (checkError) {
        if (checkError.code !== "ENOENT") throw checkError;
      }
      await delay(100);
    }
  }
  throw authError("等待卖家授权续期超时");
}

/** @param {Credential} current */
async function requestRefresh(current) {
  const { fields, accessToken } = current;
  const response = await fetch(GATEWAY + "/api/auth/refresh_token", {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(10000),
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ accessToken, refreshToken: fields.refreshToken }),
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw authError("续期请求失败");
  }
  /** @type {Record<string, any>} */
  const payload = await response.json();
  const next = payload?.data ?? payload;
  if (payload?.success === false || payload?.error || next?.success === false || next?.error
    || !nonempty(next?.accessToken) || !nonempty(next?.refreshToken)) throw authError("续期响应无效");
  const expiresAt = expiryMs(next.expiresAt);
  if (expiresAt <= Date.now()) throw authError("续期响应已过期");
  const updated = { ...fields, accessToken: next.accessToken, refreshToken: next.refreshToken, expiresAt };
  if (Object.hasOwn(fields, "token")) updated.token = next.accessToken;
  if (nonempty(next.sgcookie)) updated.sgcookie = next.sgcookie;
  return updated;
}

/** @param {Credential} current */
async function rotateCredential(current) {
  const { file, version } = current;
  const release = await acquireRefreshLock(file);
  try {
    // Another process may have rotated both tokens while we waited.
    const latest = await loadCredential(file);
    if (latest.version !== version) return latest;
    const stat = await lstat(file);
    if (!stat.isFile() || !(stat.mode & 0o200)) throw authError("卖家授权文件不可写");
    const temp = file + "." + randomUUID() + ".tmp";
    const handle = await open(temp, "wx", stat.mode & 0o600);
    try {
      try {
        const updated = await requestRefresh(current);
        await handle.writeFile(JSON.stringify(updated, null, 2) + "\n");
        await handle.sync();
      } finally {
        await handle.close();
      }
      // A manual login is independent of the plugin's lock. Never overwrite it.
      const beforeWrite = await loadCredential(file);
      if (beforeWrite.version !== version) return beforeWrite;
      await rename(temp, file);
    } finally {
      await unlink(temp).catch(() => {});
    }
    return await loadCredential(file);
  } finally {
    await release().catch(() => {});
  }
}

/** @param {Credential} current */
async function refresh(current) {
  const { file, version } = current;
  if (refreshInFlight.has(file)) return refreshInFlight.get(file);
  const previous = refreshFailures.get(file);
  const attempt = previous?.version === version ? previous.attempt : 0;
  if (attempt && previous.retryAt > Date.now()) return current;
  const task = rotateCredential(current).then(result => {
    refreshFailures.delete(file);
    return result;
  }).catch(() => {
    // Never propagate response bodies, parser diagnostics or request details.
    const retryAt = Date.now() + refreshBackoffMs[Math.min(attempt, refreshBackoffMs.length - 1)];
    refreshFailures.set(file, { version, retryAt, attempt: attempt + 1 });
    console.warn("国际站卖家授权自动续期失败，已保留原文件");
    return current;
  }).finally(() => refreshInFlight.delete(file));
  refreshInFlight.set(file, task);
  return task;
}

/** @param {Credential} [rejected] Credential rejected by userinfo, if any. */
async function readCredential(rejected) {
  const current = rejected ?? await findCredential();
  const minutes = Number(process.env.ALIBABA_TOKEN_REFRESH_THRESHOLD_MINUTES?.trim() || 120);
  const threshold = Number.isFinite(minutes) && minutes >= 0 ? minutes : 120;
  const expired = current.expiresAt <= Date.now();
  if (!rejected && !expired && current.expiresAt - Date.now() >= threshold * 60000) return current;
  if (!nonempty(current.fields.refreshToken)) {
    if (expired || rejected) throw loginRequired("卖家授权已过期或失效且缺少 refreshToken");
    return current;
  }
  const result = await refresh(current);
  if (result.expiresAt <= Date.now() || (rejected && result.version === rejected.version)) {
    throw loginRequired("卖家授权已过期或失效且续期失败");
  }
  return result;
}

function redacted(value, credential) {
  let text = String(value ?? "");
  const { accessToken, fields } = credential;
  for (const secret of [accessToken, fields.token, fields.refreshToken, fields.sgcookie]) {
    if (typeof secret === "string" && secret) text = text.replaceAll(secret, "[REDACTED]");
  }
  // Gateway errors can contain a serialized request or full cookie header.
  if (/(?:access[_-]?token|refresh[_-]?token|\btoken|sgcookie|cookie|authorization)["']?\s*[:=]|\bBearer\s+\S/i.test(text)) {
    return "[REDACTED]";
  }
  return text;
}

function unavailable(message) {
  return Object.assign(new Error("TOOL_UNAVAILABLE · " + message), { code: "TOOL_UNAVAILABLE" });
}

function upstreamError(label, failure, credential) {
  const nested = failure?.error ?? failure?.data?.error;
  const code = nested?.errorCode ?? nested?.code ?? failure?.errorCode ?? failure?.code ?? failure?.rc;
  const message = nested?.errorMsg ?? nested?.message ?? (typeof nested === "string" ? nested : undefined)
    ?? failure?.errorMsg ?? failure?.message ?? failure?.msg;
  const detail = [code, message].filter((part) => typeof part === "string" || typeof part === "number")
    .map((part) => redacted(part, credential)).join(" · ");
  const summary = label + (detail ? "（" + detail.slice(0, 500) + "）" : "");
  const missing = /-32601|(?:unknown|no such)[ _-]*tool|tool.*(?:not[ _-]*(?:found|exist|available)|unavailable|does not exist)|method not found|工具.*(?:不存在|不可用|未找到)/i;
  const denied = /forbidden|unauthori[sz]ed|permission|(?:tool|access)[ _-]*denied|not allowed|no .*credential is connected|无权|权限|未授权|\b(?:401|403|404)\b/i;
  if (missing.test(summary) || denied.test(summary)) {
    return unavailable(summary);
  }
  return new Error(summary);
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

async function post(endpoint, body, credential, signal, id) {
  // A product-wide order check can scan 500 days. Stay inside the host's 60 s tool deadline.
  const timeout = AbortSignal.timeout(body.request?.params?.name === "query_valid_orders" ? 40000 : 18000);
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
      body: JSON.stringify({ accessToken: credential.accessToken, ...body }),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    raw = await response.text();
  } catch (error) {
    const detail = error.cause?.code || error.message;
    throw upstreamError("卖家连接器请求失败", { message: detail }, credential);
  }

  if (endpoint === "/api/auth/userinfo" && response.status === 401) {
    throw loginRequired("卖家连接器拒绝当前授权（HTTP 401）");
  }
  let payload;
  try {
    payload = parseGatewayPayload(raw, response.headers.get("content-type")?.includes("text/event-stream"), id);
  } catch (error) {
    if (!response.ok) throw upstreamError("卖家连接器网关返回 HTTP " + response.status, {}, credential);
    if (error instanceof SyntaxError) throw new Error("卖家连接器网关返回了无效的 JSON");
    throw error;
  }
  if (endpoint === "/api/auth/userinfo") {
    const denied = [payload, payload?.error, payload?.data, payload?.data?.error].some(item => {
      const code = item?.errorCode ?? item?.code ?? item?.rc;
      const message = typeof item === "string" ? item : item?.errorMsg ?? item?.message ?? item?.msg;
      return Number(code) === 401 || /unauthori[sz]ed|未授权/i.test(String(code) + " " + String(message));
    });
    if (denied) {
      throw loginRequired("卖家连接器拒绝当前授权");
    }
  }
  if (!response.ok) {
    throw upstreamError("卖家连接器网关返回 HTTP " + response.status, payload, credential);
  }
  if (payload?.success === false) throw upstreamError("卖家连接器网关拒绝请求", payload, credential);
  if (payload?.error && payload.id == null) throw upstreamError("卖家连接器网关拒绝请求", payload, credential);
  return payload;
}

async function requireFreeMember(signal) {
  signal?.throwIfAborted();
  let credential = await readCredential();
  let payload;
  try {
    payload = await post("/api/auth/userinfo", {}, credential, signal);
  } catch (error) {
    if (!error.requiresLogin) throw error;
    signal?.throwIfAborted();
    credential = await readCredential(credential);
    payload = await post("/api/auth/userinfo", {}, credential, signal);
  }
  const level = payload?.data?.userLevel;
  if (payload?.success !== true || typeof level !== "string") throw new Error("卖家连接器未返回可用的会员等级");
  if (level !== "freeMember") throw authError("此连接器要求使用免费会员账号（freeMember）");
  return credential;
}

async function queryGateway(name, args, credential, signal) {
  const id = randomUUID();
  const payload = await post("/api/mcp/proxy", {
    requestId: id,
    request: { jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } },
  }, credential, signal, id);
  const rpc = payload?.success === true ? payload.data : payload;
  if (rpc?.id !== id) throw new Error("卖家连接器 MCP 响应 ID 与请求不符");
  if (rpc.error) throw upstreamError("卖家连接器 MCP 查询失败", rpc.error, credential);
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
    throw upstreamError("国际站查询失败", failure, credential);
  }
  if (business?.success === undefined && typeof business?.result === "string"
    && ["supplier_verification_recall", "supplier_verification_detail", "global_hot_selling_products"].includes(name)) {
    try { business = JSON.parse(business.result); } catch {
      throw upstreamError("国际站返回无效的结果", { message: business.result }, credential);
    }
  }
  if (business?.success === false || business?.error) throw upstreamError("国际站查询失败", business, credential);
  if (business?.success !== true) throw upstreamError("国际站未返回可确认的查询结果", business ?? { message: content }, credential);
  return business;
}

function aliId(value) {
  if (Number.isSafeInteger(value) && value > 0) return String(value);
  if (typeof value === "string" && /^[1-9]\d*$/.test(value)) return value;
  return null;
}

async function queryShopAccounts(credential, signal) {
  const { data } = await queryGateway("subaccount_query", {}, credential, signal);
  if (!Array.isArray(data)) throw new Error("国际站未返回有效的店铺账号列表");
  const self = data.filter((account) => account?.self === true);
  const selfAliId = self.length === 1 && aliId(self[0].aliId);
  if (!selfAliId) throw new Error("无法确认当前登录的国际站卖家账号");
  return data;
}

async function queryShopIdentity(credential, signal, expectedShopId) {
  const accounts = await queryShopAccounts(credential, signal);
  const admins = accounts.filter((account) => account?.admin === true);
  const adminId = admins.length === 1 ? Number(aliId(admins[0].aliId)) : 0;
  if (!Number.isSafeInteger(adminId) || adminId <= 0) throw new Error("无法确认当前店铺的主账号");

  const { data, businessSuccess } = await queryGateway("ai_minisite_get_company_info", {
    request: { aliId: adminId, dataType: "all", language: "zh_CN" },
  }, credential, signal);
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
    if (typeof companyName === "string" && redacted(companyName, credential) === companyName) name = companyName.trim();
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

async function verifyProduct(productId, credential, signal) {
  const result = await queryGateway("query_product_basic_info", { query: { prodIds: [productId] } }, credential, signal);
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

function validateMetric(args) {
  const { conditionType, compareType, compareValue, compareValueUpper, targetLevel, gap } = args;
  if (conditionType === "THRESHOLD_GAP") {
    if (!targetLevel || gap === undefined || compareType || compareValue !== undefined || compareValueUpper !== undefined) {
      throw new Error("THRESHOLD_GAP 须传 targetLevel、gap，不能混用范围条件");
    }
  } else if (!compareType || compareValue === undefined || gap !== undefined || targetLevel
    || (compareType === "BETWEEN") !== (compareValueUpper !== undefined) || compareValueUpper < compareValue) {
    throw new Error("RANGE 须提供 compareType、compareValue，仅 BETWEEN 须提供不小于下界的 compareValueUpper");
  }
}

function validateWindow(from, to) {
  for (const time of [from, to]) {
    if (time && (!Number.isFinite(dayTimestamp(time.slice(0, 10))) || !/^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(time.slice(11)))) {
      throw new Error("查询日期或时间无效");
    }
  }
  if (from > to) throw new Error("开始时间晚于结束时间");
}

function detailIds(name, args) {
  if (!["rfq_detail", "rfq_detail_batch", "rfq_quote_detail", "rfq_quote_detail_batch"].includes(name)) return;
  const keys = Object.keys(args).filter(key => key !== "language");
  if (keys.length !== 1) throw new Error("必须且只能传一种 RFQ ID 或报价 ID");
  const key = keys[0];
  return { quote: key.startsWith("quote"), ids: [args[key]].flat().map(String) };
}

function rememberIds(session, name, result) {
  if (name === "rfq_search" || name === "rfq_quote_history") {
    const rows = name === "rfq_search" ? result.data?.items : result.data?.list;
    if (!Array.isArray(rows)) return;
    for (const row of rows) {
      for (const id of [row?.rfqId, row?.encRfqId]) {
        if (aliId(id) || (typeof id === "string" && /^ID1\S+$/.test(id))) session.rfqs.add(String(id));
      }
      if (name === "rfq_quote_history" && aliId(row?.quoteId)) session.quotes.add(String(row.quoteId));
    }
  }
  if (name === "trade_orders") {
    for (const row of result.data.tradeList) if (aliId(row.id)) session.orders.add(String(row.id));
  }
}

function accountId(value) {
  const id = Number(aliId(value));
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error("无法确认有效的国际站账号 ID");
  return id;
}

function scopeConversations(result, session) {
  const data = result.data;
  if (!Array.isArray(data?.conversations)) throw new Error("国际站未返回有效的会话列表");
  const rows = typeof data.selfLoginId === "string" && data.selfLoginId.trim()
    ? data.conversations.filter(row => row?.sellerLoginId === data.selfLoginId)
    : [];
  for (const row of rows) {
    if (typeof row.conversationId !== "string" || !row.conversationId.trim()) continue;
    const previous = session.conversations.get(row.conversationId);
    const { sellerAliId, contactAliId, sellerLoginId, contactLoginId } = row;
    const cards = previous && previous.sellerAliId === sellerAliId && previous.contactAliId === contactAliId
      ? previous.cards : new Map();
    session.conversations.set(row.conversationId, { sellerAliId, contactAliId, sellerLoginId, contactLoginId, cards });
  }
  return { ...result, data: { ...data, conversations: rows } };
}

// Card parameters must come from structured message metadata, never from message text or the caller.
function rememberCards(conversation, result) {
  if (!Array.isArray(result.data?.messages)) return;
  for (const message of result.data.messages) {
    const card = message?.baseRequest ?? message?.cardInfo;
    const timestamp = Number(message?.timestamp);
    if (!Number.isSafeInteger(timestamp) || !Number.isSafeInteger(card?.cardTypeValue)
      || !card.paramsMap || typeof card.paramsMap !== "object" || Array.isArray(card.paramsMap)) continue;
    const from = aliId(message.senderAliId);
    const seller = aliId(conversation.sellerAliId);
    const buyer = aliId(conversation.contactAliId);
    if (!seller || !buyer || ![seller, buyer].includes(from)) continue;
    const outgoing = from === seller;
    conversation.cards.set(timestamp, {
      cardTypeValue: card.cardTypeValue, paramsMap: card.paramsMap, useAgentDescription: true,
      fromAliId: accountId(from), toAliId: accountId(outgoing ? buyer : seller),
      fromLoginId: outgoing ? conversation.sellerLoginId : conversation.contactLoginId,
      toLoginId: outgoing ? conversation.contactLoginId : conversation.sellerLoginId,
    });
  }
}

function scopeSuppliers(result, session, args) {
  if (args.comp_id_list) {
    const rows = result.payload?.res;
    if (!Array.isArray(rows) || rows.some(row => !args.comp_id_list.includes(aliId(row?.company_id ?? row?.comp_id)))) {
      throw new Error("国际站未返回可核对候选 ID 的供应商详情");
    }
    return { success: true, data: { res: rows } };
  }
  const candidates = result.payload?.candidates;
  if (!Array.isArray(candidates)) throw new Error("国际站未返回有效的供应商候选列表");
  const rows = candidates.slice(0, args.top_k).filter(row => aliId(row?.company_id)).map(row => {
    const picked = pickScalars(row, ["company_name_en", "company_name_cn", "seller_score"]);
    copyAlibabaLinks(picked, row, ["company_minisite_url"]);
    picked.company_id = String(row.company_id);
    session.suppliers.add(picked.company_id);
    return picked;
  });
  return { success: true, data: { candidates: rows } };
}

function scopeSolutions(result) {
  const rows = result.data?.expressSolutions;
  if (!Array.isArray(rows)) throw new Error("国际站未返回有效的物流方案列表");
  const expressSolutions = rows.slice(0, 3).map(row => {
    if (!row || !row.discountFreight || !row.transportTime) throw new Error("物流方案缺少运费或时效信息");
    return {
      ...pickScalars(row, ["code", "name", "logisticsType", "minPackageSize", "maxPackageSize"]),
      ...(typeof row.includeTariff === "boolean" ? { includeTariff: row.includeTariff } : {}),
      discountFreight: pickScalars(row.discountFreight, ["amount", "currency", "exchangeRateCNY", "exchangeRateUSD"]),
      transportTime: pickScalars(row.transportTime, ["deliveryByTransportTime", "minDays", "maxDays", "transitTimeMeasure"]),
    };
  });
  return { success: true, data: { expressSolutions } };
}

class SellerClient {
  constructor() {
    this.session = null;
  }

  static async checkAuthorizationExpiry() {
    await readCredential();
  }

  async isAuthorized() {
    try {
      await requireFreeMember();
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
    const credential = await requireFreeMember(signal);
    const shop = await queryShopIdentity(credential, signal, expectedShopId);
    const today = Date.parse(shanghaiDate.format(new Date()) + "T00:00:00Z");
    const dates = Array.from({ length: 30 }, (_, index) =>
      new Date(today - (31 - index) * dayMs).toISOString().slice(0, 10));
    const range = { startDate: dates[0], endDate: dates.at(-1) };
    const { upstream, wrapper, defaults } = byName.get("shop_summary");
    const { data } = await queryGateway(upstream, { [wrapper]: { ...defaults, ...range } }, credential, signal);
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
    const detail = detailIds(name, args);
    if (name === "products_by_metric") validateMetric(args);
    if (name === "rfq_search") validateWindow(args.gmtOpenFrom, args.gmtOpenTo);
    if (name === "rfq_quote_history") validateWindow(args.gmtCreateFrom, args.gmtCreateTo);
    if (name === "im_history_range") {
      const now = Date.now();
      if (args.startTime >= args.endTime || args.startTime < now - 30 * dayMs || args.endTime > now) {
        throw new Error("请提供最近 30 天内按时间递增的毫秒时间戳");
      }
    }
    if (name === "industry_crowd_insight" && args.nd === "1m" && !args.statDate?.endsWith("-01")) {
      throw new Error("按自然月查询须提供该月 1 日");
    }
    if (name === "shop_flow_profile" || name === "shop_service_score" || name === "industry_crowd_insight") {
      for (const value of [args.startDate, args.endDate, args.statDate]) {
        if (value && !Number.isFinite(dayTimestamp(value))) throw new Error("查询日期无效");
      }
    }
    if (name === "shop_search_channel_trend") {
      const start = dayTimestamp(args.startDate);
      const end = dayTimestamp(args.endDate);
      const today = dayTimestamp(shanghaiDate.format(new Date()));
      if (!Number.isFinite(start) || !Number.isFinite(end)) throw new Error("查询日期无效");
      if (end > today - 2 * dayMs) throw new Error("结束日期最晚为北京时间前两天");
      if (end - start >= 30 * dayMs) throw new Error("查询范围最长为 30 天");
    }
    if (name === "peer_products") validatePeerDates(args);
    if (args.queryDate) {
      const dateText = name === "product_workbench_metrics"
        ? args.queryDate.replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3")
        : args.queryDate;
      const date = new Date(dateText + "T00:00:00Z");
      if (dateText.startsWith("0000") || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== dateText) {
        throw new Error("查询日期无效");
      }
      if (name !== "product_workbench_metrics") {
        const today = Date.parse(shanghaiDate.format(new Date()) + "T00:00:00Z");
        if (today - date.getTime() < 2 * dayMs) throw new Error("客服统计日期最晚为北京时间前两天");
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

    const credential = await requireFreeMember(signal);
    // Capture the session per request. Late results from a previous login cannot seed the new session.
    if (credential.accessToken !== this.session?.token) {
      this.session = { token: credential.accessToken, conversations: new Map(), rfqs: new Set(), quotes: new Set(), suppliers: new Set(), orders: new Set() };
    }
    const session = this.session;
    if (detail && detail.ids.some(id => !(detail.quote ? session.quotes : session.rfqs).has(id))) {
      throw new Error("请先用 rfq_search 或 rfq_quote_history 获取对应的 RFQ ID 或报价 ID");
    }
    if (name === "supplier_verification_detail" && args.comp_id_list.some(id => !session.suppliers.has(id))) {
      throw new Error("请先用 supplier_verification_recall 取得候选 company_id");
    }
    if (name === "query_valid_orders" && args.orderId && !session.orders.has(args.orderId)) {
      throw new Error("请先用 trade_orders 获取本店订单 ID");
    }
    const conversation = session.conversations.get(args.conversationId);
    if (args.conversationId && !conversation) {
      throw new Error("请先用 im_conversations 查询本人作为卖家的会话，并使用返回的会话 ID");
    }
    if (name === "im_conversations" || name === "im_history") {
      args.domain = "icbu";
      args.limitTimeStamp ??= Date.now();
    }
    if (name === "im_history_range") {
      args.domain = "icbu";
      args.selfAliId = accountId(conversation.sellerAliId);
    }
    if (name === "get_buyer_basic_info") {
      args.selfAliId = accountId(conversation.sellerAliId);
      args.contactAliId = accountId(conversation.contactAliId);
      delete args.conversationId;
    }
    if (name === "query_im_card_info") {
      const card = conversation.cards.get(args.timestamp);
      if (!card) throw unavailable("请先查询本人 im_history，须有对应的结构化卡片参数");
      args.baseRequest = card;
      args.aliId = accountId(conversation.sellerAliId);
      delete args.timestamp;
      delete args.conversationId;
    }

    if (name === "account_reply_diagnosis" || name === "query_seller_knowledge") {
      const self = (await queryShopAccounts(credential, signal)).find(account => account?.self === true);
      if (name === "account_reply_diagnosis") {
        if (self.admin !== true) throw unavailable("仅登录主账号可查询账号诊断，子账号请用 shop_reply_benchmark");
        args.aliId = accountId(self.aliId);
      } else args.selfAliId = accountId(self.aliId);
    }
    if (Object.hasOwn(args, "productId")) await verifyProduct(args.productId, credential, signal);
    if ((name === "get_buyer_basic_info" || name === "query_seller_knowledge") && args.productId) {
      args.prod_id = String(args.productId);
      delete args.productId;
    }
    if (name === "query_valid_orders") {
      args.prodId = args.productId;
      delete args.productId;
    }
    const isWorkbenchQuery = name === "product_workbench_metrics" || name === "product_requirements";
    if (isWorkbenchQuery || name === "product_tier_changes") {
      args.prodIds = [args.productId];
      delete args.productId;
    }
    let shopAccounts;
    if (name === "trade_orders") {
      const accounts = await queryShopAccounts(credential, signal);
      shopAccounts = new Set(accounts.map((account) => aliId(account?.aliId)).filter(Boolean));
    }

    let result = await queryGateway(tool.upstream, tool.wrapper ? { [tool.wrapper]: args } : args, credential, signal);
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
    if (name === "im_conversations") result = scopeConversations(result, session);
    if ((name === "get_buyer_basic_info" || name === "query_seller_knowledge") && typeof result.data === "string") {
      try {
        const data = JSON.parse(result.data);
        if (data && typeof data === "object") result.data = data;
      } catch { /* Plain text is also a valid knowledge response. */ }
      if (result.data?.success === false || result.data?.error) throw upstreamError("国际站查询失败", result.data, credential);
    }
    if (name === "im_history" || name === "im_history_range") rememberCards(conversation, result);
    if (name === "supplier_verification_recall" || name === "supplier_verification_detail") {
      result = scopeSuppliers(result, session, args);
    }
    if (name === "global_hot_selling_products") {
      if (!Array.isArray(result.payload?.result)) throw new Error("国际站未返回有效的跨平台热销样本");
      result = { success: true, data: result.payload.result.map(row => pickScalars(row,
        ["source", "title", "title_en", "prod_id", "price", "sales_cnt_30d", "rating_score", "review_cnt"])) };
    }
    if (name === "products_by_metric") {
      if (!Array.isArray(result.value) || result.value.some(id => !aliId(id))) throw new Error("国际站未返回有效的圈选商品 ID");
      result = { success: true, value: result.value.slice(0, 500) };
    }
    if (name === "logistics_solutions") result = scopeSolutions(result);
    if (name === "trade_orders") result = scopeTradeOrders(result, shopAccounts);
    rememberIds(session, name, result);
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
      if (String(result.code) !== "200") throw upstreamError("国际站关税查询失败", result, credential);
      const fields = ["classifiedHsCode", "hscode", "description", "descriptionCn", "descriptionEn", "digit",
        "tariffRate", "tariffFormula", "childTariffRateList", "hasUseDefaultRule", "preThresholdTariffRate",
        "tariffCalculateType", "useDefaultRuleReason", "regulatoryCertificateInfo", "rules", "currency", "unit"];
      result = { success: true, code: result.code, data: JSON.parse(JSON.stringify(result.data ?? null, fields)),
        originCountryCode: input.originCountryCode, destinationCountryCode: input.destinationCountryCode };
    }
    if (name === "market_opportunities") result = scopeMarketOpportunities(result, input, args.currentPage);
    if (name === "market_country_rank" && !input.includeProductExamples && Array.isArray(result.data)) {
      for (const row of result.data) if (row) delete row.prodInfoList;
    }
    return JSON.parse(JSON.stringify(result, (key, value) => {
      if (/^((?:access|refresh|chat)[_-]?token|token|authorization|(?:sg|set-)?cookie)$/i.test(key)) return undefined;
      return typeof value === "string" ? redacted(value, credential) : value;
    }));
  }
}

module.exports = SellerClient;
