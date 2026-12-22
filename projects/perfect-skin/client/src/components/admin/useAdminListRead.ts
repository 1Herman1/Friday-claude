import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useReadTask } from '@/hooks/useReadTask'
import { readSnapshot, type ReadSnapshot } from '@/hooks/read-request'
import { useReadExpiry } from '@/hooks/useReadExpiry'
import { ApiError } from '@/lib/api'

/** Binds editable rows and their local updates to the selected filter and page. */
export function useAdminListRead<T>(key: string, load: (signal: AbortSignal) => Promise<T>) {
  const [snapshot, setSnapshot] = useState<({ key: string } & ReadSnapshot<T>) | null>(null)
  const [requestedKey, setRequestedKey] = useState<string | null>(null)
  const currentRead = useRef<{ key: string; load: typeof load } | null>(null)
  const { loading, error, run } = useReadTask()

  useLayoutEffect(() => {
    currentRead.current = { key, load }
    return () => { currentRead.current = null }
  }, [key, load])

  const retry = useCallback(() => {
    const current = currentRead.current
    if (!current) return
    setRequestedKey(current.key)
    return run(current.load, data => {
      if (currentRead.current?.key === current.key) setSnapshot({ key: current.key, ...readSnapshot(data) })
    }, failure => {
      if (failure instanceof ApiError && (failure.status === 401 || failure.status === 403)) {
        setSnapshot(previous => previous?.key === current.key ? null : previous)
      }
    })
  }, [run])
  useEffect(() => { void retry() }, [key, retry])

  const update = (apply: (data: T) => T) => {
    if (currentRead.current?.key !== key) {
      void retry()
      return
    }
    setSnapshot(previous => previous?.key === key
      ? { ...previous, data: apply(previous.data) }
      : previous)
  }

  const current = snapshot?.key === key ? snapshot : null
  const pending = requestedKey !== key || loading
  const failure = requestedKey === key ? error : null
  const expired = useReadExpiry(pending || failure ? current?.expiresAt : undefined)
  return {
    data: expired ? null : current?.data ?? null,
    loading: pending,
    error: failure,
    retry,
    update,
  }
}
