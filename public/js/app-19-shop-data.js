// @ts-check
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 开发者猫叔 (DeveloperCatUncle) · 商业使用需授权：COMMERCIAL-LICENSE.md
"use strict";

/** @typedef {{key:string,label:string,unit:string}} ShopMetric */
/** @typedef {{date:string,source:string,values:Record<string,number|string|null>}} ShopDay */
/** @typedef {{startedAt:string,finishedAt?:string|null,status:string,trigger:string,message?:string,coverage?:{availableDays:number,expectedDays:number,missingDates:string[],ignoredRows:number}}} ShopRun */
/** @typedef {{platform:string,shop:{id:string,name?:string}|null,metrics:ShopMetric[],history:ShopDay[],runs:ShopRun[],lastRun:ShopRun|null,running:boolean,schedule:{enabled:boolean,time:string,shopId?:string|null},timeZone:string}} ShopData */

/** @param {string} value */
function shopDataEscape(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

/** @param {string} source */
function shopDataSource(source) {
  return source === "shop_summary" ? "店铺经营概览" : source || "—";
}

const shopDataNumbers = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 6 });
const shopDataRunLabels = { success: "采集成功", ok: "采集成功", partial: "部分成功", empty: "未采集到数据", error: "采集失败", failed: "采集失败", running: "正在采集", interrupted: "采集中断" };
const shopDataTriggers = { manual: "手动采集", scheduled: "每日采集", schedule: "每日采集" };

/** @param {string|null} [value] @param {string} [timeZone] */
function shopDataTime(value, timeZone) {
  if (!value) return "—";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return shopDataEscape(value);
  const formatted = new Intl.DateTimeFormat("zh-CN", {
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", timeZone,
  }).format(date);
  return '<time datetime="' + shopDataEscape(value) + '">' + shopDataEscape(formatted) + '</time>';
}

/** @param {number|string|null|undefined} value */
function shopDataValue(value) {
  if (typeof value === "number" && Number.isFinite(value)) return shopDataNumbers.format(value);
  return typeof value === "string" && value.trim() ? shopDataEscape(value) : "—";
}

/** @param {ShopMetric} metric */
function shopDataMetricLabel(metric) {
  return shopDataEscape(metric.label) + (metric.unit ? "（" + shopDataEscape(metric.unit) + "）" : "");
}

/** @param {ShopDay[]} history @param {ShopMetric} metric @param {string} source */
function shopDataTrend(history, metric, source) {
  const latest = history[0]?.date;
  if (!latest) return "";
  const byDate = new Map(history.filter(day => day.source === source).map(day => [day.date, day.values[metric.key]]));
  const end = Date.parse(latest + "T00:00:00Z");
  const days = Array.from({ length: 30 }, (_, index) => {
    const date = new Date(end - (29 - index) * 86400000).toISOString().slice(0, 10);
    const raw = byDate.get(date);
    const value = typeof raw === "number" ? raw : typeof raw === "string" && /^-?\d+(?:\.\d+)?%?$/.test(raw)
      ? Number(raw.replace(/%$/, "")) : NaN;
    return { date, raw, value };
  });
  const numbers = days.map(day => day.value).filter(Number.isFinite);
  if (!numbers.length) return '<p class="shop-data-muted">最近 30 个业务日暂无可绘制的数值。</p>';
  const min = Math.min(0, ...numbers);
  const max = Math.max(0, ...numbers);
  const range = max - min || 1;
  const zero = -min / range * 100;
  const bars = days.map(({ date, raw, value }) => {
    const label = date + " · " + (Number.isFinite(value) ? String(raw) : "无数据");
    const className = !Number.isFinite(value) ? " missing" : "";
    const position = Number.isFinite(value) ? Math.min(zero, (value - min) / range * 100) : zero;
    const height = Number.isFinite(value) ? Math.abs(value) / range * 100 : 0;
    return '<span class="shop-data-bar' + className + '" title="' + shopDataEscape(label)
      + '" style="--bar-position:' + position + '%;--bar-height:' + height + '%"></span>';
  }).join("");
  return '<div class="shop-data-bars" role="img" aria-label="' + shopDataMetricLabel(metric)
    + '最近 30 个业务日图表，数值详见下表" style="--trend-zero:' + zero + '%">' + bars
    + '</div><div class="shop-data-trend-dates shop-data-muted"><span>' + days[0].date + '</span><span>'
    + latest + '</span></div><p class="shop-data-muted">实线表示 0，虚线表示无数据。来源 ' + shopDataEscape(shopDataSource(source)) + '。</p>';
}

/** @param {ShopDay[]} history @param {ShopMetric[]} metrics */
function shopDataHistory(history, metrics) {
  if (!history.length) return '<p class="shop-data-muted">暂无经营数据。完成采集后可按业务日期比较指标。</p>';
  const columns = metrics.map(metric => '<th scope="col" class="shop-data-number">' + shopDataMetricLabel(metric) + '</th>').join("");
  const rows = history.map(day => {
    const values = metrics.map(metric => '<td class="shop-data-number">' + shopDataValue(day.values[metric.key]) + '</td>').join("");
    return '<tr><th scope="row"><time datetime="' + shopDataEscape(day.date) + '">' + shopDataEscape(day.date) +
      '</time></th>' + values + '<td>' + shopDataEscape(shopDataSource(day.source)) + '</td></tr>';
  }).join("");
  return '<p class="shop-data-muted">— 表示该指标没有可用值。</p>' +
    '<div class="shop-data-table-wrap" tabindex="0" role="region" aria-label="按业务日期查看指标">' +
    '<table class="shop-data-table"><thead><tr><th scope="col">业务日期</th>' + columns +
    '<th scope="col">数据来源</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
}

/** @param {ShopRun[]} runs @param {string} timeZone */
function shopDataRuns(runs, timeZone) {
  if (!runs.length) return '<p class="shop-data-muted">暂无采集记录。</p>';
  const rows = runs.map(run =>
    '<tr><td>' + shopDataTime(run.startedAt, timeZone) + '</td><td>' + shopDataTime(run.finishedAt, timeZone) +
    '</td><td class="shop-data-run-trigger">' + shopDataEscape(shopDataTriggers[run.trigger] || run.trigger || "—") +
    '</td><td class="shop-data-run-status">' + shopDataEscape(shopDataRunLabels[run.status] || run.status) +
    '</td><td class="shop-data-run-details">' + shopDataEscape(run.message || "—") + '</td></tr>'
  ).join("");
  return '<div class="shop-data-table-wrap" tabindex="0" role="region" aria-label="采集记录">' +
    '<table class="shop-data-table"><thead><tr><th scope="col">开始时间</th><th scope="col">完成时间</th>' +
    '<th scope="col">触发方式</th><th scope="col">结果</th><th scope="col">详情</th></tr></thead><tbody>' +
    rows + '</tbody></table></div>';
}

/** @param {string} [path] @param {RequestInit} [options] @returns {Promise<ShopData>} */
async function requestShopData(path = "", options) {
  const response = await fetch("/api/shop-data" + path, options);
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error || "请求失败（" + response.status + "）");
  return data;
}

function renderShopDataPage() {
  const page = document.getElementById("assist-page");
  if (page) mountShopDataPage(page);
}

/** @param {HTMLElement} page */
function mountShopDataPage(page) {
  const markup = document.createElement("template");
  markup.innerHTML = `
    <div class="shop-data-page">
      <header class="shop-data-header">
        <div><h1>店铺数据</h1><p class="shop-data-muted" data-shop="identity">正在读取店铺信息…</p></div>
        <div class="shop-data-actions">
          <button type="button" class="btn-plain" data-shop="refresh">刷新</button>
          <button type="button" class="btn-brand" data-shop="collect" disabled>立即采集</button>
        </div>
      </header>
      <div class="shop-data-feedback">
        <p class="shop-data-muted" data-shop="status" role="status"></p>
        <p class="shop-data-note shop-data-muted" data-shop="run-message"></p>
        <p class="shop-data-note shop-data-error" data-shop="error" role="alert"></p>
      </div>
      <section class="shop-data-panel" aria-labelledby="shop-data-metrics-title">
        <div class="shop-data-heading">
          <h2 id="shop-data-metrics-title">经营指标</h2>
          <p class="shop-data-muted" data-shop="business-date"></p>
        </div>
        <div data-shop="metrics"><p class="shop-data-muted">正在读取经营数据…</p></div>
      </section>
      <section class="shop-data-panel" aria-labelledby="shop-data-history-title">
        <div class="shop-data-heading">
          <h2 id="shop-data-history-title">经营趋势</h2>
          <p class="shop-data-muted" data-shop="coverage"></p>
        </div>
        <div data-shop="trend-controls" hidden>
          <label>近 30 个业务日 <select aria-label="选择趋势指标"></select></label>
          <div data-shop="trend"></div>
        </div>
        <p class="shop-data-note shop-data-muted" data-shop="missing"></p>
        <div data-shop="history"></div>
      </section>
      <section class="shop-data-panel" aria-labelledby="shop-data-schedule-title">
        <h2 id="shop-data-schedule-title">每日采集</h2>
        <p class="shop-data-muted" data-shop="schedule-description"></p>
        <form class="shop-data-schedule">
          <label><input type="checkbox" name="enabled" disabled> 启用每日采集</label>
          <label>每日时间 <input type="time" name="time" required disabled></label>
          <button type="submit" class="btn-plain" disabled>保存设置</button>
        </form>
        <p class="shop-data-note shop-data-muted" data-shop="saved" role="status"></p>
      </section>
      <section class="shop-data-panel" aria-labelledby="shop-data-runs-title">
        <h2 id="shop-data-runs-title">采集记录</h2>
        <div data-shop="runs"></div>
      </section>
    </div>`;
  const root = /** @type {HTMLElement} */ (markup.content.firstElementChild);
  page.replaceChildren(root);
  /** @param {string} name */
  const slot = name => /** @type {HTMLElement} */ (root.querySelector('[data-shop="' + name + '"]'));
  const trendSelect = /** @type {HTMLSelectElement} */ (root.querySelector("select"));
  const refresh = /** @type {HTMLButtonElement} */ (slot("refresh"));
  const collect = /** @type {HTMLButtonElement} */ (slot("collect"));
  const form = /** @type {HTMLFormElement} */ (root.querySelector("form"));
  const enabled = /** @type {HTMLInputElement} */ (form.elements.namedItem("enabled"));
  const time = /** @type {HTMLInputElement} */ (form.elements.namedItem("time"));
  const save = /** @type {HTMLButtonElement} */ (form.querySelector("button"));
  /** @type {ShopData|null} */
  let data = null;
  let pending = "";
  const reads = new AbortController();
  let dirty = false;
  /** @type {number|undefined} */
  let poll;

  function updateControls() {
    refresh.disabled = Boolean(pending);
    collect.disabled = !data || Boolean(pending) || data.running;
    collect.textContent = pending === "collect" || data?.running ? "正在采集…" : "立即采集";
    enabled.disabled = !data?.shop || pending === "schedule";
    time.disabled = enabled.disabled;
    save.disabled = enabled.disabled || Boolean(pending) || !dirty;
  }

  /** @param {ShopData} current */
  function paint(current) {
    if (data && data.shop?.id !== current.shop?.id) {
      dirty = false;
      slot("saved").textContent = "";
    }
    const unchanged = JSON.stringify(data) === JSON.stringify(current);
    data = current;
    if (unchanged) return;
    const { platform, shop, metrics, lastRun, schedule, timeZone } = current;
    const history = current.history.slice().sort((a, b) => b.date.localeCompare(a.date));
    const latest = history[0];
    slot("identity").textContent = platform + " · " + (shop?.name || shop?.id || "尚未绑定店铺");
    slot("business-date").textContent = latest ? "业务日期 " + latest.date : "";
    const latestRows = latest ? history.filter(day => day.date === latest.date) : [];
    slot("metrics").innerHTML = latestRows.length ? latestRows.map(day =>
      (day.source ? '<p class="shop-data-muted">数据来源 ' + shopDataEscape(shopDataSource(day.source)) + '</p>' : "") +
      '<dl class="shop-data-metrics">' + metrics.map(metric =>
        '<div class="shop-data-metric"><dt>' + shopDataMetricLabel(metric) + '</dt><dd>' +
        shopDataValue(day.values[metric.key]) + '</dd></div>'
      ).join("") + '</dl>'
    ).join("") : '<p class="shop-data-muted">尚未采集到经营数据。</p>';
    const previousMetric = trendSelect.value;
    trendSelect.replaceChildren(...metrics.map(metric => new Option(metric.label, metric.key)));
    if (metrics.some(metric => metric.key === previousMetric)) trendSelect.value = previousMetric;
    const drawTrend = () => {
      const metric = metrics.find(item => item.key === trendSelect.value);
      slot("trend").innerHTML = latest && metric ? shopDataTrend(history, metric, latest.source) : "";
    };
    slot("trend-controls").hidden = !latest || !metrics.length;
    trendSelect.onchange = drawTrend;
    drawTrend();
    slot("history").innerHTML = shopDataHistory(history, metrics);
    slot("runs").innerHTML = shopDataRuns(current.runs, timeZone);
    slot("status").textContent = current.running ? "正在采集…"
      : lastRun ? "最近一次 · " + (shopDataRunLabels[lastRun.status] || lastRun.status) : "尚未运行";
    const coverage = lastRun?.coverage;
    slot("coverage").textContent = coverage
      ? "最近一次采集覆盖 " + coverage.availableDays + " / " + coverage.expectedDays + " 个业务日期"
      : "";
    slot("missing").textContent = coverage?.missingDates?.length
      ? "缺少业务日期 " + coverage.missingDates.join("、") : "";
    slot("run-message").classList.toggle("shop-data-error", lastRun?.status === "error");
    slot("run-message").textContent = lastRun?.status === "error" || lastRun?.status === "partial" || lastRun?.status === "empty"
      ? lastRun.message || "" : "";
    slot("schedule-description").textContent = shop ? "应用运行时按服务设备时间执行 · " + timeZone
      : "先手动采集以绑定店铺，再设置每日采集时间。";
    if (!dirty) {
      enabled.checked = schedule.enabled;
      time.value = schedule.time || "";
    }
    updateControls();
  }

  /** @param {"refresh"|"collect"|"schedule"} [action] @param {RequestInit} [options] @param {boolean} [background] */
  async function load(action = "refresh", options, background = false) {
    if (!root.isConnected || pending) return;
    window.clearTimeout(poll);
    pending = action;
    if (!background) slot("error").textContent = "";
    if (action !== "refresh") slot("saved").textContent = "";
    updateControls();
    try {
      const current = await requestShopData(action === "refresh" ? "" : "/" + action,
        action === "refresh" ? { signal: reads.signal } : options);
      if (!root.isConnected) return;
      if (action === "schedule") {
        dirty = false;
        slot("saved").textContent = "每日采集设置已保存。";
      }
      paint(current);
    } catch (error) {
      if (!root.isConnected) return;
      const prefix = { refresh: "读取店铺数据失败", collect: "采集请求失败", schedule: "保存设置失败" };
      if (!background || !slot("error").textContent) {
        slot("error").textContent = prefix[action] + "：" + (error instanceof Error ? error.message : String(error));
      }
      if (!data) {
        slot("identity").textContent = "店铺信息暂不可用";
        slot("metrics").innerHTML = '<p class="shop-data-muted">请刷新后重试。</p>';
      }
    } finally {
      pending = "";
      if (root.isConnected) {
        updateControls();
        if (data) poll = window.setTimeout(() => load("refresh", undefined, true), data.running ? 2500 : 15000);
      }
    }
  }

  refresh.onclick = () => load();
  collect.onclick = () => load("collect", { method: "POST" });
  form.oninput = () => { dirty = true; slot("saved").textContent = ""; updateControls(); };
  form.onsubmit = event => {
    event.preventDefault();
    load("schedule", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: enabled.checked, time: time.value, shopId: data?.shop?.id }),
    });
  };
  load();
  return () => {
    window.clearTimeout(poll);
    root.remove();
    reads.abort();
  };
}

Object.assign(window, { mountShopDataPage });
