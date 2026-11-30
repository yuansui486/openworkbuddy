// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 开发者猫叔 (DeveloperCatUncle) · 商业使用需授权：COMMERCIAL-LICENSE.md
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { createShopDataService } = require("../src/domains/shop-data");

const time = (hour, minute, day = 30) => new Date(2026, 10, day, hour, minute);
const shop = (id) => ({ id, name: `店铺 ${id}` });
const row = (values, source) => ({ date: "2026-11-28", source, values });

function fixture(t, collect, now = time(9, 0)) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "owb-shop-data-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const options = { dir, collect, clock: () => now };
  return {
    create: () => createShopDataService(options),
    setTime: (value) => { now = value; },
  };
}

test("店铺计划默认暂停，到点运行，重启去重且错过后不补跑", async (t) => {
  const expectedIds = [];
  const { create, setTime } = fixture(t, async ({ expectedShopId }) => {
    expectedIds.push(expectedShopId);
    return { shop: shop("a"), history: [row({ clicks: expectedIds.length })] };
  });
  const first = create();
  assert.deepEqual((await first.getState()).schedule, { enabled: false, time: "10:20", shopId: null });
  await assert.rejects(first.setSchedule({ enabled: true, time: "10:20" }), /先手动采集/);
  await assert.rejects(first.setSchedule({ enabled: false, time: "24:00" }), /有效的采集时间/);
  await first.runManual();
  assert.equal((await first.runManual()).history[0].values.clicks, 1);
  await first.setSchedule({ enabled: true, time: "10:20", shopId: "a" });
  setTime(time(10, 19));
  assert.equal(await first.tick(), null);
  setTime(time(10, 20));
  const scheduled = await first.tick();
  assert.equal(scheduled.lastRun.trigger, "scheduled");
  assert.deepEqual(expectedIds, [null, "a"]);
  assert.equal(await create().tick(), null);
  assert.equal((await create().runManual()).history[0].values.clicks, 2);
  setTime(time(10, 21, 29));
  assert.equal(await create().tick(), null);
  assert.deepEqual(expectedIds, [null, "a"]);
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
  assert.deepEqual(partial.lastRun.coverage, coverage);
  assert.deepEqual(partial.lastRun.range, range);
  assert.deepEqual(partial.history, [row({ clicks: 0, views: 5 }, "shop_summary"), row({ clicks: 7 }, "shop_traffic")]);
  setTime(time(9, 2));
  assert.equal((await service.runManual()).lastRun.status, "empty");
  setTime(time(9, 3));
  const failure = await service.runManual();
  assert.equal(failure.lastRun.message, "服务不可用");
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
