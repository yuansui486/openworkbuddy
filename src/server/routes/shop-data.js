// @ts-check
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 开发者猫叔 (DeveloperCatUncle) · 商业使用需授权：COMMERCIAL-LICENSE.md
"use strict";

const express = require("express");
const { explicitOf } = require("../../core/ext/mcp-policy");
const { collectionError, reportDays } = require("../../domains/shop-data");

const sellerServer = "alibaba-international__seller";

/**
 * @typedef {{
 *   getManager: () => import("../../agent/mcp").McpManager,
 *   waitReady?: () => Promise<unknown>,
 *   readPolicy?: () => unknown
 * }} SellerOptions
 */

/** @param {string} message */
const configurationError = message => Object.assign(new Error(message), { retryable: false });

/** @param {SellerOptions} options @param {string} name @param {object} args @param {boolean} [manual] */
async function sellerQuery({ getManager, waitReady, readPolicy }, name, args, manual = false) {
  await waitReady?.();
  const manager = getManager();
  const client = manager.clients.get(sellerServer);
  if (client?.plugin !== "alibaba-international" || manager.disabled.has(sellerServer)) {
    throw configurationError("请在插件和连接器中启用阿里巴巴国际站卖家插件。");
  }
  const policy = readPolicy?.();
  for (const tool of name === "shop_data_snapshot" ? [name, "shop_summary"] : [name]) {
    const setting = explicitOf(policy, sellerServer, tool);
    if (setting === "deny") throw configurationError("店铺经营查询已在连接器权限中停用。");
    if (!manual && setting === "ask") throw configurationError("此查询设置为逐次确认，不能自动执行。");
  }
  if (!client.tools.some(tool => tool.name === name)) {
    throw configurationError("当前连接器没有此查询工具，请更新国际站插件并重新连接。");
  }
  const result = await manager.call("mcp__" + sellerServer + "__" + name, args);
  if (result.isError) throw new Error(result.content);
  try { return JSON.parse(result.content); }
  catch { throw new Error("国际站插件返回的查询结果不是有效的 JSON。"); }
}

/** @param {SellerOptions} options */
function createSellerCollector(options) {
  /** @param {{ expectedShopId?: string | null }} [options] */
  return async ({ expectedShopId = null } = {}) => {
    const data = await sellerQuery(options, "shop_data_snapshot", expectedShopId ? { expectedShopId } : {}, !expectedShopId);
    const coverage = data?.coverage;
    if (!Array.isArray(data?.metrics) || !data.metrics.length || !Array.isArray(data.history) ||
        !Number.isInteger(coverage?.expectedDays) || !Number.isInteger(coverage?.availableDays) ||
        coverage.availableDays !== data.history.length || coverage.expectedDays < coverage.availableDays) {
      throw new Error("国际站插件返回的指标或日期覆盖信息不完整，请更新插件后重试。");
    }
    if (!coverage.availableDays) return { ...data, status: "empty", message: "所选期间没有可用的已发布经营数据。" };
    if (coverage.availableDays < coverage.expectedDays || coverage.ignoredRows) {
      return { ...data, status: "partial", message: `已取得 ${coverage.availableDays} / ${coverage.expectedDays} 天的经营数据，忽略 ${coverage.ignoredRows} 行无效记录。` };
    }
    return data;
  };
}

// 这四个工具只能查当前授权店铺，不接受 shopId。先用插件支持的快照校验身份，结果不写日报。
/** @param {SellerOptions} options @param {string | undefined} shopId */
async function readInsights(options, shopId) {
  const days = reportDays(new Date());
  const queries = {
    shop_diagnosis: {},
    shop_star_rating: {},
    shop_violations: { limit: 10 },
    shop_search_channel_trend: { startDate: days[0], endDate: days.at(-1) },
  };
  try {
    if (!shopId) throw new Error("请先手动采集，确认当前店铺。");
    const snapshot = await sellerQuery(options, "shop_data_snapshot", { expectedShopId: shopId });
    if (snapshot?.shop?.id !== shopId) throw new Error("当前授权店铺与所选店铺不一致。");
  } catch (error) {
    const failure = collectionError(error);
    return { shopId: shopId ?? null, data: {}, errors: [{ tool: "shop_data_snapshot", ...failure }], authExpired: failure.authExpired };
  }
  const results = await Promise.all(Object.entries(queries).map(async ([tool, args]) => {
    try {
      const result = await sellerQuery(options, tool, args);
      if (result?.success !== true) throw new Error("国际站未返回可确认的查询结果。");
      return { tool, data: result.data ?? result.value ?? null };
    } catch (error) {
      return { tool, data: null, error: { tool, ...collectionError(error) } };
    }
  }));
  const errors = results.flatMap(item => item.error ? [item.error] : []);
  const data = Object.fromEntries(results.map(item => [item.tool, item.data]));
  return { shopId, data, errors, authExpired: errors.some(error => error.authExpired) };
}

/** @typedef {ReturnType<import("../../domains/shop-data").createShopDataService>} ShopDataService */
/** @param {Awaited<ReturnType<ShopDataService["getState"]>>} state */
const shopDataView = state => ({
  ...state,
  platform: "阿里巴巴国际站",
  timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
});

/** @param {{getService: () => ShopDataService, isPlatformOwner: (req: express.Request) => boolean, seller?: SellerOptions}} deps */
function createShopDataRouter({ getService, isPlatformOwner, seller }) {
  const router = express.Router();
  router.use("/api/shop-data", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (!isPlatformOwner(req)) return res.status(403).json({ error: "店铺经营数据仅限本机主人或平台管理员查看。" });
    next();
  });
  router.get("/api/shop-data", async (_req, res, next) => {
    try { res.json(shopDataView(await getService().getState())); } catch (e) { next(e); }
  });
  router.get("/api/shop-data/insights", async (_req, res, next) => {
    if (!seller) return res.status(503).json({ error: "未配置卖家连接器。" });
    try {
      const { shop } = await getService().getState();
      res.json(await readInsights(seller, shop?.id));
    } catch (e) { next(e); }
  });
  router.post("/api/shop-data/collect", async (req, res, next) => {
    if (Object.keys(req.body || {}).length) return res.status(400).json({ error: "手动采集仅使用当前登录店铺。" });
    try { res.json(shopDataView(await getService().runManual())); } catch (e) { next(e); }
  });
  router.put("/api/shop-data/schedule", async (req, res) => {
    const input = req.body || {};
    if (Object.keys(input).some(key => !["enabled", "time", "shopId"].includes(key))) {
      return res.status(400).json({ error: "每日采集设置包含未知参数。" });
    }
    try { res.json(shopDataView(await getService().setSchedule(input))); }
    catch (e) { res.status(e.code ? 500 : 400).json({ error: e.message }); }
  });
  return router;
}

module.exports = { createShopDataRouter, createSellerCollector };
