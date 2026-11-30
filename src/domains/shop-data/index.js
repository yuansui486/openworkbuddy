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
/** @typedef {{ range?: Record<string, string>, coverage?: Coverage }} CollectionDetails */
/** @typedef {CollectionDetails & { shop: Shop, history: HistoryRow[], metrics?: Metric[], source?: string, status?: "success" | "partial" | "empty", message?: string }} Collection */
/** @typedef {{ enabled: boolean, time: string, shopId: string | null }} Schedule */
/** @typedef {"manual" | "scheduled"} Trigger */
/** @typedef {"running" | "success" | "partial" | "empty" | "error"} Status */
/** @typedef {CollectionDetails & { shopId: string | null, status: Status, trigger: Trigger, startedAt: string, finishedAt: string | null, message: string }} Run */
/** @typedef {{ shopId: string | null, shops: { shop: Shop, metrics?: Metric[], history: HistoryRow[] }[], schedule: Schedule, runs: Run[], lastSlot: string | null, lastScheduledSlot: string | null }} Stored */

const TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** @param {number} value */
const pad = (value) => String(value).padStart(2, "0");

/** @param {Date} now */
function localMinute(now) {
  const time = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  return { time, slot: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${time}` };
}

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
  /** @type {Promise<ReturnType<typeof snapshot>> | null} */
  let inFlight = null;
  /** @type {ReturnType<typeof setInterval> | null} */
  let timer = null;

  /** @param {Stored} next */
  function save(next) {
    writeJsonAtomic(file, next, { mode: SECRET_MODE });
    state = next;
  }

  const [interrupted, ...previousRuns] = state.runs;
  if (interrupted?.status === "running") {
    save({
      ...state,
      runs: [{ ...interrupted, status: "error", finishedAt: clock().toISOString(), message: "上次采集因应用退出而中断。" }, ...previousRuns],
    });
  }

  /** @param {string | null} [shopId] */
  function snapshot(shopId = state.shopId) {
    const entry = state.shops.find(({ shop }) => shop.id === shopId);
    const runs = state.runs.filter((entry) => entry.shopId === shopId);
    return structuredClone({
      shop: entry?.shop || null,
      metrics: entry?.metrics || [],
      schedule: state.schedule,
      history: entry?.history || [],
      lastRun: runs[0] || null,
      runs: runs.slice(0, 20),
      running: state.runs[0]?.status === "running",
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

  /** @param {Collection} result @param {string | null} expectedShopId */
  function applyResult(result, expectedShopId) {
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
    const status = result.status === "partial" ? "partial" : usable ? "success" : "empty";
    /** @type {CollectionDetails} */
    const details = { range: result.range, coverage: result.coverage };
    return {
      next: { ...state, shopId: id, shops: [...state.shops.filter((item) => item.shop.id !== id), { shop, history, metrics: result.metrics || previous?.metrics || [] }], schedule },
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

  /** @param {Trigger} trigger @param {Date} now @param {string} slot */
  function run(trigger, now, slot) {
    const expectedShopId = trigger === "scheduled" ? state.schedule.shopId : null;
    /** @type {Run} */
    const runInfo = { shopId: state.shopId, status: "running", trigger, startedAt: now.toISOString(), finishedAt: null, message: "" };
    save({ ...state, runs: [runInfo, ...state.runs], lastSlot: slot, lastScheduledSlot: trigger === "scheduled" ? slot : state.lastScheduledSlot });
    inFlight = Promise.resolve().then(async () => {
      /** @type {ReturnType<typeof applyResult>} */
      let outcome;
      try {
        outcome = applyResult(await collect({ expectedShopId }), expectedShopId);
      } catch (error) {
        outcome = { next: state, status: "error", message: error instanceof Error ? error.message : "采集失败。", details: {} };
      }
      const finishedAt = clock().toISOString();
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
    const { slot, time } = localMinute(now);
    const { schedule } = state;
    if (!schedule.enabled || !schedule.shopId || schedule.time !== time || state.lastScheduledSlot === slot) return null;
    if (inFlight || state.lastSlot === slot) {
      save({ ...state, lastScheduledSlot: slot });
      return null;
    }
    return run("scheduled", now, slot);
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

module.exports = { createShopDataService };
