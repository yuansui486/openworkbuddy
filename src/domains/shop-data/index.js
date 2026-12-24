// @ts-check
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 开发者猫叔 (DeveloperCatUncle) · 商业使用需授权：COMMERCIAL-LICENSE.md
"use strict";

const path = require("path");
const { readJson, writeJsonAtomic, SECRET_MODE } = require("../../platform/store");

/** @typedef {{ id: string, name: string }} Shop */
/** @typedef {{ key: string, label: string, unit: string }} Metric */
/** @typedef {{ date: string, source?: string, values: Record<string, number | string | null> }} HistoryRow */
/** @typedef {{ availableDays: number, expectedDays: number, missingDates: string[], ignoredRows: number }} Coverage */
/** @typedef {{ range?: Record<string, string>, coverage?: Coverage, authExpired?: boolean }} CollectionDetails */
/** @typedef {CollectionDetails & { shop: Shop, history: HistoryRow[], metrics?: Metric[], source?: string, status?: "success" | "partial" | "empty", message?: string }} Collection */
/** @typedef {{ enabled: boolean, time: string, shopId: string | null }} Schedule */
/** @typedef {"manual" | "scheduled"} Trigger */
/** @typedef {"running" | "success" | "partial" | "empty" | "error"} Status */
/** @typedef {CollectionDetails & { shopId: string | null, status: Status, trigger: Trigger, startedAt: string, finishedAt: string | null, message: string }} Run */
/** @typedef {{ shopId: string | null, shops: { shop: Shop, metrics?: Metric[], history: HistoryRow[], lastCollectedAt?: string | null }[], schedule: Schedule, runs: Run[], lastSlot: string | null, lastScheduledSlot: string | null }} Stored */

const TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const shanghaiDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai", dateStyle: "short" });

// 与卖家插件的已发布日报窗口一致。先取上海日历日，再用 UTC 做日期运算，避开主机夏令时。
/** @param {Date} now */
function reportDays(now) {
  const today = Date.parse(shanghaiDate.format(now) + "T00:00:00Z");
  return Array.from({ length: 30 }, (_, i) => new Date(today - (31 - i) * 86400000).toISOString().slice(0, 10));
}

// 卖家插件通过 MCP 返回错误时只保留消息文本。
/** @param {unknown} error */
function collectionError(error) {
  const info = /** @type {{code?: string, status?: number, message?: string}} */ (error || {});
  const message = typeof error === "string" ? error : typeof info.message === "string" ? info.message : "";
  const detail = `${info.code ?? ""} ${info.status ?? ""} ${message}`;
  const authExpired = /ACCIO_LOCAL_AUTH|\b40[13]\b|unauthorized|未授权|未登录|卖家授权文件|卖家授权缺少|要求使用免费会员|重新授权/i.test(detail)
    || /(?:token|auth(?:orization)?|session|令牌|授权|登录).{0,16}(?:expired|invalid|过期|失效|无效|到期)/i.test(detail)
    || /(?:invalid|expired|missing)[_ -]?(?:access[_ -]?)?token/i.test(detail);
  return { message: message || "采集失败。", authExpired };
}

/** @param {number} value */
const pad = (value) => String(value).padStart(2, "0");

/** @param {Date} now */
function localMinute(now) {
  const time = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return { day, time, slot: `${day}T${time}` };
}

/** @param {Date} now @param {Stored} state */
function nextRunAt(now, { schedule, lastScheduledSlot }) {
  if (!schedule.enabled || !schedule.shopId) return null;
  const [hour, minute] = schedule.time.split(":").map(Number);
  const next = new Date(now);
  next.setHours(hour, minute, 0, 0);
  if (next < now || lastScheduledSlot?.startsWith(localMinute(now).day)) next.setDate(next.getDate() + 1);
  return next.toISOString();
}

/** @param {Status} status */
const collected = status => status === "success" || status === "partial";

/** @param {HistoryRow} row */
const rowKey = (row) => JSON.stringify([row.date, row.source]);

/** @param {HistoryRow[]} history @param {HistoryRow[]} incoming @param {string} defaultSource */
function mergeHistory(history, incoming, defaultSource) {
  const rows = new Map(history.map((row) => [rowKey(row), row]));
  let usable = 0;
  for (const row of incoming) {
    if (!row || !DATE.test(row.date) || !row.values || typeof row.values !== "object" || Array.isArray(row.values)) {
      throw new Error("采集结果中的业务日期或指标格式无效。");
    }
    const date = new Date(`${row.date}T00:00:00.000Z`);
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== row.date) {
      throw new Error("采集结果中的业务日期无效。");
    }
    const entries = Object.entries(row.values).filter(([, value]) => Number.isFinite(value) || (typeof value === "string" && value.trim() !== ""));
    if (!entries.length) continue;
    const next = { date: row.date, source: row.source?.trim() || defaultSource, values: Object.fromEntries(entries) };
    const key = rowKey(next);
    rows.set(key, { ...next, values: { ...rows.get(key)?.values, ...next.values } });
    usable++;
  }
  return { history: [...rows.values()].sort((a, b) => a.date.localeCompare(b.date)), usable };
}

/**
 * @param {{
 *   dir: string,
 *   collect: (options: { expectedShopId: string | null }) => Promise<Collection>,
 *   clock?: () => Date
 * }} options
 */
function createShopDataService({ dir, collect, clock = () => new Date() }) {
  const file = path.join(dir, "shop-data.json");
  /** @type {Stored} */
  const initial = {
    shopId: null,
    shops: [],
    schedule: { enabled: false, time: "10:20", shopId: null },
    runs: [],
    lastSlot: null,
    lastScheduledSlot: null,
  };
  /** @type {Stored} */
  let state = readJson(file, initial);
  // 旧文件只有运行记录。成功时间要独立保存，以免连续失败把上次成功挤出最近 20 条。
  for (const entry of state.shops) {
    entry.lastCollectedAt ??= state.runs.find(run => run.shopId === entry.shop.id && collected(run.status))?.finishedAt ?? null;
  }
  /** @type {Promise<ReturnType<typeof snapshot>> | null} */
  let inFlight = null;
  /** @type {ReturnType<typeof setInterval> | null} */
  let timer = null;

  /** @param {Stored} next */
  function save(next) {
    writeJsonAtomic(file, next, { mode: SECRET_MODE });
    state = next;
  }

  const [interrupted] = state.runs;
  if (interrupted?.status === "running") {
    save({
      ...state,
      runs: replaceRunning({ ...interrupted, status: "error", finishedAt: clock().toISOString(), message: "上次采集因应用退出而中断。" }),
    });
  }

  /** @param {string | null} [shopId] */
  function snapshot(shopId = state.shopId) {
    const entry = state.shops.find(({ shop }) => shop.id === shopId);
    const runs = state.runs.filter((entry) => entry.shopId === shopId);
    const now = clock();
    const history = entry?.history || [];
    const dates = new Set(history.map(row => row.date));
    const lastRun = runs[0] || null;
    const lastRunStatus = !lastRun ? "none" : lastRun.status === "running" ? "running" : collected(lastRun.status) ? "success" : "failure";
    const lastRunError = lastRunStatus === "failure" ? lastRun.message || "没有可用的经营数据。" : null;
    const authExpired = lastRun?.status === "error" && (lastRun.authExpired ?? collectionError(lastRun.message).authExpired);
    return structuredClone({
      shop: entry?.shop || null,
      metrics: entry?.metrics || [],
      schedule: state.schedule,
      history,
      lastRun,
      runs: runs.slice(0, 20),
      running: state.runs[0]?.status === "running",
      lastCollectedAt: entry?.lastCollectedAt ?? null,
      lastRunStatus,
      lastRunError,
      nextRunAt: nextRunAt(now, state),
      missingDays: reportDays(now).filter(date => !dates.has(date)),
      dataAsOf: history.at(-1)?.date ?? null,
      authExpired,
      errors: lastRunError ? [{ message: lastRunError, authExpired }] : [],
    });
  }

  /** @param {{shopId?: string}} [options] */
  async function getState(options = {}) {
    return snapshot(options.shopId);
  }

  /** @param {{enabled: boolean, time: string, shopId?: string}} input */
  async function setSchedule({ enabled, time, shopId }) {
    if (typeof enabled !== "boolean" || typeof time !== "string" || !TIME.test(time)) {
      throw new Error("请选择有效的采集时间（HH:mm）。");
    }
    if (shopId !== undefined && shopId !== state.shopId) {
      throw new Error("当前店铺已变更，请刷新后重新保存。");
    }
    if (enabled && !state.shopId) {
      throw new Error("请先手动采集，确认当前店铺后再开启定时采集。");
    }
    save({ ...state, schedule: { enabled, time, shopId: state.shopId } });
    return snapshot();
  }

  /** @param {Collection} result @param {string | null} expectedShopId @param {string} finishedAt */
  function applyResult(result, expectedShopId, finishedAt) {
    const id = typeof result?.shop?.id === "string" ? result.shop.id.trim() : "";
    if (!id) throw new Error("未能确认本次采集的店铺。");
    if (expectedShopId && id !== expectedShopId) throw new Error("当前登录店铺与定时计划绑定的店铺不同。");
    if (!Array.isArray(result.history)) throw new Error("采集结果中的历史数据格式无效。");
    const previous = state.shops.find(({ shop }) => shop.id === id);
    const shop = { id, name: result.shop.name?.trim() || previous?.shop.name || id };
    const { history, usable } = mergeHistory(previous?.history || [], result.history, result.source?.trim() || "shop_summary");
    const schedule = state.schedule.shopId && state.schedule.shopId !== id
      ? { enabled: false, time: "10:20", shopId: id }
      : { ...state.schedule, shopId: id };
    /** @type {Status} */
    const status = !usable ? "empty" : result.status === "partial" ? "partial" : "success";
    const lastCollectedAt = usable ? finishedAt : previous?.lastCollectedAt ?? null;
    /** @type {CollectionDetails} */
    const details = { range: result.range, coverage: result.coverage };
    return {
      next: { ...state, shopId: id, shops: [...state.shops.filter((item) => item.shop.id !== id), { shop, history, lastCollectedAt, metrics: result.metrics || previous?.metrics || [] }], schedule },
      status,
      message: result.message || "",
      details,
    };
  }

  /** @param {Run} finished */
  function replaceRunning(finished) {
    let remaining = 19;
    return [finished, ...state.runs.slice(1).filter((previous) => previous.shopId !== finished.shopId || remaining-- > 0)];
  }

  /** @param {string | null} expectedShopId */
  async function collectWithRetry(expectedShopId) {
    try {
      return await collect({ expectedShopId });
    } catch (error) {
      const { message, authExpired } = collectionError(error);
      if (authExpired || error?.retryable === false || /店铺不一致|店铺不同/.test(message)) throw error;
      return collect({ expectedShopId });
    }
  }

  /** @param {Trigger} trigger @param {Date} now @param {string} slot @param {string | null} [scheduledSlot] */
  function run(trigger, now, slot, scheduledSlot = state.lastScheduledSlot) {
    const expectedShopId = trigger === "scheduled" ? state.schedule.shopId : null;
    /** @type {Run} */
    const runInfo = { shopId: state.shopId, status: "running", trigger, startedAt: now.toISOString(), finishedAt: null, message: "" };
    save({ ...state, runs: [runInfo, ...state.runs], lastSlot: slot, lastScheduledSlot: scheduledSlot });
    inFlight = Promise.resolve().then(async () => {
      /** @type {{ next: Stored, status: Status, details: CollectionDetails, message: string }} */
      let outcome;
      let finishedAt;
      try {
        const result = await collectWithRetry(expectedShopId);
        finishedAt = clock().toISOString();
        outcome = applyResult(result, expectedShopId, finishedAt);
      } catch (error) {
        const { message, authExpired } = collectionError(error);
        finishedAt = clock().toISOString();
        outcome = { next: state, status: "error", message, details: { authExpired } };
      }
      const finished = { ...runInfo, ...outcome.details, shopId: outcome.next.shopId, status: outcome.status, finishedAt, message: outcome.message };
      try {
        save({ ...outcome.next, runs: replaceRunning(finished) });
      } catch {
        state = { ...state, runs: replaceRunning({ ...runInfo, status: "error", finishedAt, message: "采集结果保存失败。" }) };
      }
      return snapshot();
    }).finally(() => { inFlight = null; });
    return inFlight;
  }

  async function runManual() {
    if (inFlight) return inFlight;
    const now = clock();
    const { slot } = localMinute(now);
    if (state.lastSlot === slot || state.lastScheduledSlot === slot) return snapshot();
    return run("manual", now, slot);
  }

  async function tick() {
    const now = clock();
    const { day, slot, time } = localMinute(now);
    const { schedule } = state;
    if (!schedule.enabled || !schedule.shopId || time < schedule.time || state.lastScheduledSlot?.startsWith(day)) return null;
    // 到点仍按原规则执行。错过后只补今天没有采集记录的计划，先落盘占用再请求上游。
    const scheduledSlot = `${day}T${schedule.time}`;
    if (inFlight || state.lastSlot === slot || (time > schedule.time && state.lastSlot?.startsWith(day))) {
      save({ ...state, lastScheduledSlot: scheduledSlot });
      return null;
    }
    return run("scheduled", now, slot, scheduledSlot);
  }

  function start() {
    if (timer) return;
    const poll = () => {
      tick().catch((error) => console.error("[shop-data] 定时采集状态保存失败", error));
    };
    timer = setInterval(poll, 1000);
    timer.unref();
    poll();
  }

  function stop() {
    if (timer) clearInterval(timer);
    timer = null;
  }

  return { getState, setSchedule, runManual, tick, start, stop };
}

module.exports = { createShopDataService, collectionError, reportDays };
