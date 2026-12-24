/** 同源主服务。HTTP 200 也可能是登录页或业务失败。 */
export async function request(path: string, options: RequestInit = {}): Promise<unknown> {
  const response = await fetch('/api/' + path, { cache: 'no-store', ...options })
  let data
  try {
    data = await response.json()
  } catch {
    throw new Error(`服务未返回 JSON（HTTP ${response.status}），请检查主服务和登录状态`)
  }
  if (!response.ok || data?.ok === false || data?.success === false || data?.error) {
    throw new Error(data?.error || data?.note || data?.message || (response.ok ? '请求失败，主服务未确认操作' : `请求失败（HTTP ${response.status}）`))
  }
  return data
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

export function invalidData(): never {
  throw new Error('主服务返回的数据格式异常，请刷新重试')
}

export function errorText(error: unknown) {
  return error instanceof Error ? error.message : '请求失败，请检查主服务'
}
