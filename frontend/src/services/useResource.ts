// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Copyright (c) 2026 OpenWorkBuddy Contributors
import { useCallback, useEffect, useState } from 'react'
import { errorText } from './api'

type Resource<T> = { data?: T; error?: string; loading: boolean }

/** 切换页面、任务或手动刷新后，丢弃上一次请求的结果。 */
export function useResource<T>(load: (signal: AbortSignal) => Promise<T>) {
  const [state, setState] = useState<Resource<T>>({ loading: true })
  const [version, setVersion] = useState(0)
  const refresh = useCallback(() => setVersion(v => v + 1), [])
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    setState({ loading: true })
    load(signal).then(data => {
      if (!signal.aborted) setState({ loading: false, data })
    }).catch(error => {
      if (!signal.aborted) setState({ loading: false, error: errorText(error) })
    })
    return () => controller.abort()
  }, [load, version])
  return { ...state, refresh }
}
