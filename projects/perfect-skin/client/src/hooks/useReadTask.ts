import { useCallback, useEffect, useRef, useState } from 'react'
import { readRequest } from './read-request'

/** Read state for screens that also refresh an editable local view after a save. */
export function useReadTask(initialLoading = true) {
  const [loading, setLoading] = useState(initialLoading)
  const [error, setError] = useState<Error | null>(null)
  const active = useRef<AbortController | null>(null)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      const controller = active.current
      active.current = null
      controller?.abort()
    }
  }, [])

  const run = useCallback(async <T,>(
    load: (signal: AbortSignal) => Promise<T>,
    apply: (data: T) => void,
    onError?: (error: Error) => void,
  ) => {
    if (!mounted.current) return
    active.current?.abort()
    const controller = new AbortController()
    active.current = controller
    setLoading(true)
    setError(null)
    try {
      const data = await readRequest(load, controller)
      if (active.current === controller) apply(data)
    } catch (reason) {
      if (active.current === controller) {
        const failure = reason instanceof Error ? reason : new Error('Не удалось загрузить данные')
        onError?.(failure)
        setError(failure)
      }
      controller.abort()
    } finally {
      if (active.current === controller) {
        active.current = null
        setLoading(false)
      }
    }
  }, [])

  return { loading, error, run }
}
