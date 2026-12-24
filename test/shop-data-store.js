// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 开发者猫叔 (DeveloperCatUncle) · 商业使用需授权：COMMERCIAL-LICENSE.md
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const express = require("express");
const { once } = require("node:events");
const { createShopDataService } = require("../src/domains/shop-data");
const { createSellerCollector, createShopDataRouter } = require("../src/server/routes/shop-data");

const time = (hour, minute, day = 30) => new Date(2026, 10, day, hour, minute);
const shop = (id) => ({ id, name: `店铺 ${id}` });
const row = (values, source) => ({ date: "2026-11-28", source, values });

function fixture(t, collect, now = time(9, 0)) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "owb-shop-data-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const options = { dir, collect, clock: () => now };
  return {
    file: path.join(dir, "shop-data.json"),
    create: () => createShopDataService(options),
    setTime: (value) => { now = value; },
  };
}

test("店铺计划默认暂停，到点运行，同一分钟手动及重启均去重", async (t) => {
  const expectedIds = [];
  const { create, setTime } = fixture(t, async ({ expectedShopId }) => {
    expectedIds.push(expectedShopId);
    return { shop: shop("a"), history: [row({ clicks: expectedIds.length })] };
  });
  const first = create();
  const initial = await first.getState();
  assert.deepEqual(initial.schedule, { enabled: false, time: "10:20", shopId: null });
  assert.equal(initial.lastRunStatus, "none");
  assert.equal(initial.lastCollectedAt, null);
  assert.equal(initial.nextRunAt, null);
  assert.equal(initial.dataAsOf, null);
  assert.equal(initial.missingDays.length, 30);
  assert.equal(initial.authExpired, false);
  assert.deepEqual(initial.errors, []);
  await assert.rejects(first.setSchedule({ enabled: true, time: "10:20" }), /先手动采集/);
  await assert.rejects(first.setSchedule({ enabled: false, time: "24:00" }), /有效的采集时间/);
  await first.runManual();
  assert.equal((await first.runManual()).history[0].values.clicks, 1);
  const enabled = await first.setSchedule({ enabled: true, time: "10:20", shopId: "a" });
  assert.equal(enabled.nextRunAt, time(10, 20).toISOString());
  setTime(time(10, 19));
  assert.equal(await first.tick(), null);
  setTime(time(10, 20));
  const scheduled = await first.tick();
  assert.equal(scheduled.lastRun.trigger, "scheduled");
  assert.equal(scheduled.nextRunAt, time(10, 20, 31).toISOString());
  assert.deepEqual(expectedIds, [null, "a"]);
  assert.equal(await create().tick(), null);
  assert.equal((await create().runManual()).history[0].values.clicks, 2);
  setTime(time(10, 21));
  assert.equal(await create().tick(), null);
  assert.deepEqual(expectedIds, [null, "a"]);
});

test("关机数日后启动只补当天一次，重复启动和并发手动共用，次日恢复定时", async (t) => {
  const expectedIds = [];
  const { create, setTime } = fixture(t, async ({ expectedShopId }) => {
    expectedIds.push(expectedShopId);
    return { shop: shop("a"), history: [row({ clicks: expectedIds.length })] };
  }, time(11, 30, 26));
  const first = create();
  await first.runManual();
  await first.setSchedule({ enabled: true, time: "10:20" });
  setTime(time(16, 45));
  const boot = create();
  boot.start();
  t.after(() => boot.stop());
  boot.start();
  const pending = boot.runManual();
  assert.equal((await boot.getState()).lastRunStatus, "running");
  assert.equal(await boot.tick(), null);
  const done = await pending;
  boot.stop();
  assert.equal(done.lastRun.trigger, "scheduled");
  assert.equal(done.lastCollectedAt, time(16, 45).toISOString());
  assert.equal(done.nextRunAt, time(10, 20, 31).toISOString());
  assert.equal((await create().runManual()).runs.length, 2);
  setTime(time(17, 0));
  const reopened = create();
  reopened.start();
  reopened.stop();
  assert.equal(await reopened.tick(), null);
  assert.deepEqual(expectedIds, [null, "a"]);
  assert.equal((await reopened.runManual()).lastRun.trigger, "manual");
  setTime(time(10, 20, 31));
  assert.equal((await reopened.tick()).lastRun.trigger, "scheduled");
  assert.deepEqual(expectedIds, [null, "a", null, "a"]);
});

test("当日已有手动记录不再补采，暂停的计划重启后不运行", async (t) => {
  let calls = 0;
  const { create, setTime } = fixture(t, async () => ({ shop: shop("a"), history: [row({ clicks: ++calls })] }));
  const service = create();
  await service.runManual();
  await service.setSchedule({ enabled: true, time: "09:35" });
  setTime(time(9, 36));
  assert.equal(await create().tick(), null);
  await create().setSchedule({ enabled: false, time: "09:35" });
  setTime(time(13, 0, 31));
  assert.equal(await create().tick(), null);
  assert.equal(calls, 1);
});

test("并发手动共享结果，采集占用计划分钟后不会补跑", async (t) => {
  let calls = 0;
  let unblock;
  const gate = new Promise((resolve) => { unblock = resolve; });
  const { create, setTime } = fixture(t, async () => {
    if (++calls === 2) await gate;
    return { shop: shop("a"), history: [row({ clicks: calls })] };
  });
  const service = create();
  await service.runManual();
  await service.setSchedule({ enabled: true, time: "10:20" });
  setTime(time(10, 19));
  const pending = service.runManual();
  const duplicate = service.runManual();
  assert.equal((await service.getState()).running, true);
  setTime(time(10, 20));
  assert.equal(await service.tick(), null);
  unblock();
  assert.deepEqual(await pending, await duplicate);
  assert.equal(await service.tick(), null);
  assert.equal(calls, 2);
});

test("同店同业务日按来源合并，部分记录、空结果与错误保留历史", async (t) => {
  const coverage = { availableDays: 1, expectedDays: 2, missingDates: ["2026-11-29"], ignoredRows: 0 };
  const range = { start: "2026-11-28", end: "2026-11-29" };
  const results = [
    [row({ clicks: 1, views: 5 }), row({ clicks: 7 }, "shop_traffic")],
    [row({ clicks: 0, views: null })],
    [],
  ];
  const { create, setTime } = fixture(t, async () => {
    const history = results.shift();
    if (!history) throw new Error("服务不可用");
    return { shop: shop("a"), history, ...(results.length === 1 ? { status: "partial", coverage, range } : {}) };
  });
  const service = create();
  await service.runManual();
  setTime(time(9, 1));
  const partial = await service.runManual();
  assert.equal(partial.lastRun.status, "partial");
  assert.equal(partial.lastRunStatus, "success");
  assert.equal(partial.lastRunError, null);
  assert.equal(partial.lastCollectedAt, time(9, 1).toISOString());
  assert.deepEqual(partial.lastRun.coverage, coverage);
  assert.deepEqual(partial.lastRun.range, range);
  assert.deepEqual(partial.history, [row({ clicks: 0, views: 5 }, "shop_summary"), row({ clicks: 7 }, "shop_traffic")]);
  setTime(time(9, 2));
  const empty = await service.runManual();
  assert.equal(empty.lastRun.status, "empty");
  assert.equal(empty.lastRunStatus, "failure");
  assert.equal(empty.lastCollectedAt, partial.lastCollectedAt);
  setTime(time(9, 3));
  const failure = await service.runManual();
  assert.equal(failure.lastRun.message, "服务不可用");
  assert.equal(failure.lastRunStatus, "failure");
  assert.equal(failure.lastCollectedAt, partial.lastCollectedAt);
  assert.deepEqual(failure.history, partial.history);
  assert.deepEqual((await create().getState()).runs.map((entry) => entry.status), ["error", "empty", "partial", "success"]);
});

test("发现登录店铺变化时拒绝定时写入，手动确认新店后旧计划停用", async (t) => {
  let id = "a";
  const { create, setTime } = fixture(t, async () => ({ shop: shop(id), history: [row({ clicks: id })] }));
  const service = create();
  await service.runManual();
  await service.setSchedule({ enabled: true, time: "10:20" });
  id = "b";
  setTime(time(10, 20));
  const rejected = await service.tick();
  assert.equal(rejected.lastRun.status, "error");
  assert.equal(rejected.authExpired, false);
  assert.equal(rejected.shop.id, "a");
  assert.equal(rejected.history[0].values.clicks, "a");
  setTime(time(10, 21));
  const confirmed = await service.runManual();
  assert.equal(confirmed.shop.id, "b");
  assert.deepEqual(confirmed.schedule, { enabled: false, time: "10:20", shopId: "b" });
  assert.deepEqual(confirmed.runs.map((entry) => entry.shopId), ["b"]);
  assert.equal((await service.getState({ shopId: "a" })).history[0].values.clicks, "a");
  await assert.rejects(service.setSchedule({ enabled: true, time: "10:20", shopId: "a" }), /店铺已变更/);
});

test("重启将尚未完成的记录标为中断并保留分钟占用", async (t) => {
  let calls = 0;
  const { create } = fixture(t, async () => {
    calls++;
    return new Promise(() => {});
  });
  const first = create();
  void first.runManual();
  await Promise.resolve();
  const reopened = create();
  const state = await reopened.runManual();
  assert.equal(state.running, false);
  assert.equal(state.lastRun.status, "error");
  assert.match(state.lastRun.message, /中断/);
  assert.equal(calls, 1);
});

test("补采中途退出，跨分钟重启时保留当天占用和上次成功数据", async (t) => {
  let calls = 0;
  const { create, setTime } = fixture(t, async () => {
    if (++calls > 1) return new Promise(() => {});
    return { shop: shop("a"), history: [row({ clicks: 3 })] };
  });
  const service = create();
  const success = await service.runManual();
  await service.setSchedule({ enabled: true, time: "10:20" });
  setTime(time(12, 0, 31));
  void service.tick();
  await Promise.resolve();
  setTime(time(12, 1, 31));
  const restarted = create();
  assert.equal(await restarted.tick(), null);
  const state = await restarted.getState();
  assert.equal(state.lastRunStatus, "failure");
  assert.match(state.lastRunError, /中断/);
  assert.equal(state.lastCollectedAt, success.lastCollectedAt);
  assert.deepEqual(state.history, success.history);
  assert.equal(calls, 2);
});

test("上海跨日时窗口滚动，数值零算已采集，空白、缺失和过期业务日不计入覆盖", async (t) => {
  const { create, setTime } = fixture(t, async () => ({
    shop: shop("a"),
    history: [
      { date: "2026-10-29", values: { clicks: 1 } },
      { date: "2026-10-30", values: { clicks: 0 } },
      { date: "2026-11-27", values: { clicks: null, views: " " } },
      row({ clicks: 0 }),
      row({ clicks: 5 }, "shop_traffic"),
    ],
  }), new Date("2026-11-29T16:00:00Z"));
  const service = create();
  const done = await service.runManual();
  assert.equal(done.history.length, 4);
  assert.equal(done.dataAsOf, "2026-11-28");
  assert.equal(done.missingDays.length, 28);
  assert.equal(done.missingDays[0], "2026-10-31");
  assert.equal(done.missingDays.at(-1), "2026-11-27");
  setTime(new Date("2026-11-30T16:00:00Z"));
  const next = await service.getState();
  assert.equal(next.missingDays.length, 29);
  assert.equal(next.missingDays.at(-1), "2026-11-29");
  assert.equal(next.dataAsOf, done.dataAsOf);
});

test("瞬时错误只重试一次，补采重试耗尽后不重跑，保留成功日报和完成时间", async (t) => {
  const ids = [];
  const { create, setTime } = fixture(t, async ({ expectedShopId }) => {
    ids.push(expectedShopId);
    if (ids.length !== 2) throw new Error("上游 HTTP 503");
    setTime(time(9, 1));
    return { shop: shop("a"), history: [row({ clicks: 0 })] };
  });
  const first = create();
  const initial = await first.runManual();
  assert.deepEqual(ids, [null, null]);
  assert.equal(initial.runs.length, 1);
  assert.equal(initial.lastCollectedAt, time(9, 1).toISOString());
  await first.setSchedule({ enabled: true, time: "10:20" });
  setTime(time(15, 0, 31));
  const failed = await create().tick();
  assert.equal(failed.lastRunStatus, "failure");
  assert.equal(failed.lastRunError, "上游 HTTP 503");
  assert.equal(failed.authExpired, false);
  assert.equal(failed.errors[0].authExpired, false);
  assert.equal(failed.lastCollectedAt, initial.lastCollectedAt);
  assert.deepEqual(failed.history, initial.history);
  assert.equal(failed.runs.length, 2);
  setTime(time(16, 0, 31));
  assert.equal(await create().tick(), null);
  assert.deepEqual(ids, [null, null, "a", "a"]);
});

test("旧存档从运行记录恢复成功时间，连续失败超过 20 条仍能读取", async (t) => {
  let failure = false;
  const { file, create, setTime } = fixture(t, async () => {
    if (failure) throw new Error("本机国际站卖家授权已过期或有效期无效，请更新本机卖家授权文件");
    return { shop: shop("a"), history: [row({ clicks: 1 })] };
  });
  const initial = await create().runManual();
  const stored = JSON.parse(fs.readFileSync(file, "utf8"));
  delete stored.shops[0].lastCollectedAt;
  fs.writeFileSync(file, JSON.stringify(stored));
  failure = true;
  const reopened = create();
  for (let minute = 1; minute <= 21; minute++) {
    setTime(time(9, minute));
    await reopened.runManual();
  }
  const state = await create().getState();
  assert.equal(state.runs.length, 20);
  assert.equal(state.authExpired, true);
  assert.equal(state.lastCollectedAt, initial.lastCollectedAt);
});

test("未授权类错误不重试，换店错误与授权过期区分，成功后清除提示", async (t) => {
  const failures = [
    new Error("卖家连接器网关返回 HTTP 401"),
    new Error("国际站查询失败（INVALID_ACCESS_TOKEN）"),
    new Error("找不到本机国际站卖家授权文件 seller-session.json"),
    new Error("未授权"),
    Object.assign(new Error("登录状态异常"), { code: "ACCIO_LOCAL_AUTH" }),
    { status: 403, message: "拒绝访问" },
    new Error("当前授权店铺与所选店铺不一致"),
  ];
  let calls = 0;
  const { create, setTime } = fixture(t, async () => {
    const error = failures[calls++];
    if (error) throw error;
    return { shop: shop("a"), history: [row({ clicks: 1 })] };
  });
  const service = create();
  for (const [minute, error] of failures.entries()) {
    setTime(time(9, minute));
    const result = await service.runManual();
    assert.equal(calls, minute + 1);
    assert.equal(result.lastRunStatus, "failure");
    assert.equal(result.lastRunError, error.message);
    assert.equal(result.authExpired, minute !== failures.length - 1);
    assert.equal(result.errors[0].authExpired, result.authExpired);
    assert.equal(result.lastRun.authExpired, result.authExpired);
    assert.equal((await create().getState()).authExpired, result.authExpired);
  }
  setTime(time(10, 0));
  const recovered = await service.runManual();
  assert.equal(recovered.lastRunError, null);
  assert.equal(recovered.authExpired, false);
  assert.deepEqual(recovered.errors, []);
});

test("店铺接口保留原字段，摘要遵守主人鉴权、工具权限、店铺校验和逐项失败隔离", async (t) => {
  const serverName = "alibaba-international__seller";
  const names = ["shop_data_snapshot", "shop_diagnosis", "shop_star_rating", "shop_violations", "shop_search_channel_trend"];
  const calls = [];
  let currentId = "1";
  let expired = false;
  const manager = {
    clients: new Map([[serverName, { plugin: "alibaba-international", tools: names.map(name => ({ name })) }]]),
    disabled: new Set(),
    async call(fullName, args) {
      const name = fullName.split("__").at(-1);
      calls.push({ name, args });
      if (expired) return { isError: true, content: "卖家连接器网关返回 HTTP 401" };
      if (name === "shop_data_snapshot") return { content: JSON.stringify({
        shop: shop(currentId), metrics: [{ key: "clicks" }], history: [row({ clicks: 0 })],
        coverage: { availableDays: 1, expectedDays: 30, ignoredRows: 0 },
      }) };
      if (name === "shop_violations") return { isError: true, content: "查询超时" };
      if (name === "shop_star_rating") return { content: JSON.stringify({ success: true, value: { finalStar: 0 } }) };
      return { content: JSON.stringify({ success: true, data: [] }) };
    },
  };
  const policy = { [serverName]: { tools: { shop_diagnosis: "ask" } } };
  const seller = { getManager: () => manager, readPolicy: () => policy };
  const { create, setTime } = fixture(t, createSellerCollector(seller));
  const service = create();
  const app = express();
  let owner = false;
  app.use(createShopDataRouter({ getService: () => service, isPlatformOwner: () => owner, seller }));
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const request = (suffix = "", method = "GET") => fetch(`http://127.0.0.1:${server.address().port}/api/shop-data${suffix}`, { method });
  assert.equal((await request("/insights")).status, 403);
  assert.equal((await request()).status, 403);
  owner = true;
  assert.deepEqual((await (await request("/insights")).json()).data, {});
  assert.equal(calls.length, 0);
  await request("/collect", "POST");
  const response = await request();
  assert.equal(response.headers.get("cache-control"), "no-store");
  const view = await response.json();
  assert.equal(view.shop.id, "1");
  assert.equal(view.lastRun.status, "partial");
  assert.equal(view.lastRunStatus, "success");
  assert.equal(view.lastRunError, null);
  assert.equal(view.lastCollectedAt, time(9, 0).toISOString());
  assert.equal(view.nextRunAt, null);
  assert.equal(view.dataAsOf, "2026-11-28");
  assert.equal(view.authExpired, false);
  assert.ok(Array.isArray(view.missingDays));
  assert.equal(calls.length, 1);
  const insights = await (await request("/insights")).json();
  assert.equal(insights.shopId, "1");
  assert.deepEqual(calls[1], { name: "shop_data_snapshot", args: { expectedShopId: "1" } });
  assert.equal(calls.some(call => call.name === "shop_diagnosis"), false);
  assert.deepEqual(insights.errors.map(item => item.tool), ["shop_diagnosis", "shop_violations"]);
  assert.equal(insights.data.shop_star_rating.finalStar, 0);
  assert.equal(insights.data.shop_violations, null);
  assert.deepEqual(insights.data.shop_search_channel_trend, []);
  const { startDate, endDate } = calls.find(call => call.name === "shop_search_channel_trend").args;
  assert.equal(Date.parse(endDate) - Date.parse(startDate), 29 * 86400000);
  currentId = "2";
  const beforeMismatch = calls.length;
  const mismatch = await (await request("/insights")).json();
  assert.deepEqual(mismatch.data, {});
  assert.equal(mismatch.authExpired, false);
  assert.equal(calls.length, beforeMismatch + 1);
  policy[serverName].tools.shop_summary = "deny";
  assert.deepEqual((await (await request("/insights")).json()).data, {});
  assert.equal(calls.length, beforeMismatch + 1);
  assert.deepEqual(await (await request()).json(), view);
  delete policy[serverName].tools.shop_summary;
  expired = true;
  setTime(time(9, 1));
  const failure = await (await request("/collect", "POST")).json();
  assert.equal(failure.authExpired, true);
  assert.equal(failure.errors[0].authExpired, true);
  assert.equal(failure.lastRunStatus, "failure");
  assert.deepEqual(failure.history, view.history);
  assert.equal(calls.length, beforeMismatch + 2);
});
