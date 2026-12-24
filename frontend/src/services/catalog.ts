// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 OpenWorkBuddy Contributors
import { invalidData, isRecord, request } from './api.ts'

export interface Skill {
  name: string
  description?: string
  plugin?: string
}

export interface Tool extends Skill {
  source: 'builtin' | 'mcp'
  server: string
  title?: string
}

export interface Plugin {
  name: string
  ok: boolean
  version?: string
  description?: string
  error?: string
  warnings?: string[]
  skills: Skill[]
  mcp_servers: { name: string; transport?: string }[]
}

export interface PluginCatalog {
  plugins: Plugin[]
  mcp: {
    connected: { name: string; tools: number; lazy?: boolean; plugin?: string }[]
    failures: { name: string; error: string }[]
  }
}

function named(value: unknown): value is Record<string, unknown> & { name: string } {
  return isRecord(value) && typeof value.name === 'string' && !!value.name
}

function textFields(item: Record<string, unknown>, ...keys: string[]) {
  return keys.every(key => item[key] == null || typeof item[key] === 'string')
}

function skills(data: unknown): data is Skill[] {
  return Array.isArray(data) && data.every(item => named(item) && textFields(item, 'description', 'plugin'))
}

export async function loadSkills(signal?: AbortSignal) {
  const data = await request('skills', { signal })
  if (!skills(data)) invalidData()
  return data
}

export async function loadTools(signal?: AbortSignal): Promise<Tool[]> {
  const data = await request('tools', { signal })
  if (!isRecord(data) || !Array.isArray(data.tools) || !data.tools.every(t =>
    named(t) && textFields(t, 'description', 'title') && (t.source === 'builtin' || t.source === 'mcp')
    && typeof t.server === 'string'
  )) invalidData()
  return data.tools
}

export async function loadPlugins(signal?: AbortSignal): Promise<PluginCatalog> {
  const data = await request('plugins', { signal })
  if (!isRecord(data) || !Array.isArray(data.plugins) || !data.plugins.every(p =>
    named(p) && typeof p.ok === 'boolean' && textFields(p, 'description', 'error', 'version')
    && skills(p.skills) && Array.isArray(p.mcp_servers) && p.mcp_servers.every(named)
    && (p.warnings == null || (Array.isArray(p.warnings) && p.warnings.every(w => typeof w === 'string')))
  )) invalidData()
  const mcp = data.mcp
  if (!isRecord(mcp) || !Array.isArray(mcp.connected) || !Array.isArray(mcp.failures)
    || !mcp.connected.every(c => named(c) && typeof c.tools === 'number' && Number.isInteger(c.tools) && c.tools >= 0
      && textFields(c, 'plugin') && (c.lazy == null || typeof c.lazy === 'boolean'))
    || !mcp.failures.every(f => named(f) && typeof f.error === 'string')) invalidData()
  return { plugins: data.plugins, mcp: { connected: mcp.connected, failures: mcp.failures } }
}
