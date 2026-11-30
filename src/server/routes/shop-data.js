// @ts-check
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 开发者猫叔 (DeveloperCatUncle) · 商业使用需授权：COMMERCIAL-LICENSE.md
"use strict";

const express = require("express");
const { explicitOf } = require("../../core/ext/mcp-policy");

const sellerServer = "alibaba-international__seller";

/**
 * @param {{
 *   getManager: () => import("../../agent/mcp").McpManager,
 *   waitReady?: () => Promise<unknown>,
 *   readPolicy?: () => unknown
 * }} options
 */
function createSellerCollector({ getManager, waitReady, readPolicy }) {
  /** @param {{ expectedShopId?: string | null }} [options] */
  return async ({ expectedShopId = null } = {}) => {
    await waitReady?.();
    const manager = getManager();
    const client = manager.clients.get(sellerServer);
    if (client?.plugin !== "alibaba-international" || manager.disabled.has(sellerServer)) {
      throw new Error("请在插件和连接器中启用阿里巴巴国际站卖家插件。");
    }
    const policy = readPolicy?.();
    for (const tool of ["shop_data_snapshot", "shop_summary"]) {
      const setting = explicitOf(policy, sellerServer, tool);
      if (setting === "deny") throw new Error("店铺经营查询已在连接器权限中停用。");
      if (expectedShopId && setting === "ask") throw new Error("此查询设置为逐次确认，请在店铺数据页手动采集。");
    }
    if (!client.tools.some(tool => tool.name === "shop_data_snapshot")) {
      throw new Error("当前连接器没有经营历史工具，请更新国际站插件并重新连接。");
    }
    const result = await manager.call("mcp__" + sellerServer + "__shop_data_snapshot", expectedShopId ? { expectedShopId } : {});
    if (result.isError) throw new Error(result.content);
    const data = JSON.parse(result.content);
    const coverage = data.coverage;
    if (!Array.isArray(data.metrics) || !data.metrics.length || !Array.isArray(data.history) ||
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

/** @typedef {ReturnType<import("../../domains/shop-data").createShopDataService>} ShopDataService */
/** @param {Awaited<ReturnType<ShopDataService["getState"]>>} state */
const shopDataView = state => ({
  ...state,
  platform: "阿里巴巴国际站",
  timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
});

/** @param {{getService: () => ShopDataService, isPlatformOwner: (req: express.Request) => boolean}} deps */
function createShopDataRouter({ getService, isPlatformOwner }) {
  const router = express.Router();
  router.use("/api/shop-data", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (!isPlatformOwner(req)) return res.status(403).json({ error: "店铺经营数据仅限本机主人或平台管理员查看。" });
    next();
  });
  router.get("/api/shop-data", async (_req, res, next) => {
    try { res.json(shopDataView(await getService().getState())); } catch (e) { next(e); }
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
