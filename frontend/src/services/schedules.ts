// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 OpenWorkBuddy Contributors
import { invalidData, isRecord, request } from './api.ts'

export interface ScheduleInput {
  name: string
  task: string
  cron?: string
  at?: string
}

export interface ScheduledTask extends ScheduleInput {
  id: string
  enabled: boolean
  running?: boolean
  last_run?: string | null
  last_result?: string | null
  disabled_reason?: string
  fired_at?: string
}

export interface ScheduleRun {
  id: string
  task_id: string
  started_at: string
  ended_at: string | null
  ok: boolean | null
  result: string
  trigger?: string
  doubt?: string
  hint?: string
}

function validTask(data: unknown): data is ScheduledTask {
  return isRecord(data) && typeof data.id === 'string' && !!data.id && typeof data.enabled === 'boolean'
    && typeof data.name === 'string' && typeof data.task === 'string'
    && ['at', 'cron', 'last_run', 'last_result', 'disabled_reason', 'fired_at'].every(
      key => data[key] == null || typeof data[key] === 'string')
    && (data.at ? Number.isFinite(Date.parse(String(data.at))) : !!data.cron)
}

export async function loadSchedules(signal?: AbortSignal): Promise<ScheduledTask[]> {
  const data = await request('schedules', { signal })
  if (!Array.isArray(data) || !data.every(t => validTask(t) && typeof t.running === 'boolean')) invalidData()
  return data
}

export async function loadRuns(taskId: string, signal?: AbortSignal): Promise<ScheduleRun[]> {
  const data = await request('schedules/runs?limit=300', { signal })
  if (!Array.isArray(data) || !data.every(r => isRecord(r) && typeof r.id === 'string'
    && typeof r.task_id === 'string' && typeof r.started_at === 'string' && typeof r.result === 'string'
    && (r.ok === null || typeof r.ok === 'boolean')
    && ['ended_at', 'doubt', 'hint', 'trigger'].every(key => r[key] == null || typeof r[key] === 'string')
  )) invalidData()
  return data.filter(r => r.task_id === taskId)
}

function send(path: string, method: string, body?: object) {
  return request('schedules' + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  })
}

export async function saveSchedule(input: ScheduleInput, id?: string) {
  const data = await send(id ? '/' + encodeURIComponent(id) : '', id ? 'PATCH' : 'POST', input)
  if (!validTask(data) || (id && data.id !== id)) invalidData()
  return data
}

export type ScheduleAction = 'enable' | 'pause' | 'run' | 'delete'

export async function changeSchedule(id: string, action: ScheduleAction) {
  const path = '/' + encodeURIComponent(id)
  const data = action === 'delete' ? await send(path, 'DELETE')
    : action === 'run' ? await send(path + '/run', 'POST')
    : await send(path + '/toggle', 'POST', { enabled: action === 'enable' })
  if (!isRecord(data) || data.ok !== true) invalidData()
}
