// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 OpenWorkBuddy Contributors
// Run with Node 24 from frontend: node --test test/service-contracts.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { callTool } from '../src/services/workctl.ts'
import { loadPlugins, loadSkills, loadTools } from '../src/services/catalog.ts'
import { changeSchedule, loadRuns, loadSchedules, saveSchedule } from '../src/services/schedules.ts'

function intercept(t, handler) {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.match(url, /^\/api\//)
    const data = handler(url, options)
    return data instanceof Response ? data : Response.json(data)
  })
}

test('空目录和空排期不生成示例条目', async t => {
  const responses = {
    '/api/plugins': { plugins: [], mcp: { connected: [], failures: [] } },
    '/api/tools': { tools: [] },
    '/api/skills': [],
    '/api/schedules': [],
    '/api/schedules/runs?limit=300': []
  }
  intercept(t, path => responses[path])
  assert.deepEqual((await loadPlugins()).plugins, [])
  assert.deepEqual(await loadTools(), [])
  assert.deepEqual(await loadSkills(), [])
  assert.deepEqual(await loadSchedules(), [])
  assert.deepEqual(await loadRuns('missing'), [])
})

test('保留插件错误、按需连接和连接失败，不推断授权', async t => {
  const plugins = [{ name: 'failed', ok: false, error: '插件无效', skills: [], mcp_servers: [] }]
  const mcp = {
    connected: [{ name: 'cache', tools: 2, lazy: true }],
    failures: [{ name: 'unavailable', error: '暂不可用' }]
  }
  intercept(t, () => ({ plugins, mcp }))
  assert.deepEqual(await loadPlugins(), { plugins, mcp })
})

test('运行记录严格按 task_id 筛选，保留失败、未结束和存疑状态', async t => {
  const run = { task_id: 'a', result: '', started_at: '2026-01-12T00:00:00Z' }
  const records = [
    { ...run, id: '1', ok: null },
    { ...run, id: '2', ok: false, result: '未授权' },
    { ...run, id: '3', ok: true, doubt: '需复核' }
  ]
  intercept(t, () => [{ ...run, task_id: 'b', id: '4', ok: true }, ...records])
  assert.deepEqual(await loadRuns('a'), records)
})

test('排期读写沿用主服务协议，暂停和启用传明确布尔值', async t => {
  const input = { task: '整理文件', name: '整理', cron: '0 9 * * *' }
  const schedule = { ...input, id: 'a/b', enabled: true, running: false }
  const calls = []
  intercept(t, (path, options) => {
    calls.push([options.method || 'GET', path, options.body && JSON.parse(options.body)])
    if (!options.method) return [schedule]
    return options.method === 'PATCH' || path === '/api/schedules' ? schedule : { ok: true }
  })
  assert.deepEqual(await loadSchedules(), [schedule])
  await saveSchedule(input)
  await saveSchedule(input, schedule.id)
  for (const action of ['pause', 'enable', 'run', 'delete']) await changeSchedule(schedule.id, action)
  assert.deepEqual(calls, [
    ['GET', '/api/schedules', undefined],
    ['POST', '/api/schedules', input],
    ['PATCH', '/api/schedules/a%2Fb', input],
    ['POST', '/api/schedules/a%2Fb/toggle', { enabled: false }],
    ['POST', '/api/schedules/a%2Fb/toggle', { enabled: true }],
    ['POST', '/api/schedules/a%2Fb/run', undefined],
    ['DELETE', '/api/schedules/a%2Fb', undefined]
  ])
})

test('HTTP 错误、登录页、异常结构和业务失败均不能冒充空数据或成功', async t => {
  const replies = [
    Response.json({ error: '未登录' }, { status: 401 }),
    new Response('<html></html>'), { plugins: [] }, [{}], { ok: true },
    { ok: false }, { success: false }, { error: '执行失败' }, {}
  ]
  intercept(t, () => replies.shift())
  await assert.rejects(loadSkills(), /未登录/)
  await assert.rejects(loadTools(), /JSON/)
  await assert.rejects(loadPlugins(), /格式异常/)
  await assert.rejects(loadSchedules(), /格式异常/)
  await assert.rejects(saveSchedule({ name: 'n', task: 't', cron: '*' }), /格式异常/)
  for (const action of ['enable', 'pause', 'run', 'delete']) {
    await assert.rejects(changeSchedule('a', action), /请求失败|执行失败|格式异常/)
  }
})

test('MCP 网关的 JSON、SSE 和工具错误都传递给调用方', async t => {
  const storage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: key => key === 'accio_gateway_token' ? 'offline' : null }
  })
  t.after(() => {
    if (storage) Object.defineProperty(globalThis, 'localStorage', storage)
    else delete globalThis.localStorage
  })
  const responses = [
    Response.json({ success: false, message: '未接入' }),
    new Response('data: {"success":false,"message":"失败"}\n\n'),
    Response.json({ success: true, data: { isError: true, content: [] } }),
    Response.json({ success: true, data: null }),
    Response.json({ success: true, data: { content: [{ type: 'text', text: 'ok' }] } })
  ]
  t.mock.method(globalThis, 'fetch', async () => responses.shift())
  for (const success of [false, false, false, false, true]) {
    assert.equal((await callTool('offline-check', {})).success, success)
  }
  assert.equal(responses.length, 0)
})
