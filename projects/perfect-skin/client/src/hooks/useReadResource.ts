import { useEffect, useMemo, useRef, useState, useCallback } from 'react'
import { ApiError } from '@/lib/api'
import { createReadCache, readRequest, remainingReadAge, type ReadSnapshot } from './read-request'
import { useReadExpiry } from './useReadExpiry'

/** Local cache only: never share professional prices or account data between viewers. */
export function useReadResource<T>(key: string | null, load: (signal: AbortSignal) => Promise<T>, canonicalKey?: (data: T) => string, cacheScope?: string | null, retainAcrossKeys = false) {
  const loader = useRef(load)
  loader.current = load
  const getCanonicalKey = useRef(canonicalKey)
  getCanonicalKey.current = canonicalKey
  const store = useMemo(() => createReadCache<T>(), [cacheScope])
  useEffect(() => () => {
    store.cache.clear()
    store.handoff = null
  }, [store])
  const [revision, setRevision] = useState(0)
  const [state, setState] = useState<{key: string | null; data: ReadSnapshot<T> | null; loading: boolean; error: ApiError | null; store: typeof store}>({store, key, data:null,loading:!!key,error:null})
  const retry = useCallback(() => setRevision(v=>v+1), [])
  const canonicalTransition = state.store === store && !!key && store.handoff?.from === state.key &&
    store.handoff?.to === key && store.handoff?.revision === revision &&
    remainingReadAge(store.cache.get(key)?.expiresAt ?? -Infinity) > 0
  useEffect(() => {
    const redirect = store.handoff
    store.handoff = null
    if (!key) {
      setState({store, key, data: null, loading: false, error: null})
      return
    }
    const cached = store.cache.get(key)
    if (redirect?.to === key && redirect.revision === revision && cached !== undefined && remainingReadAge(cached.expiresAt) > 0) {
      setState({store, key, data: cached, loading: false, error: null })
      return
    }
    const loadForKey = loader.current
    const canonicalForKey = getCanonicalKey.current
    const controller = new AbortController()
    let active = true
    setState(previous => ({store, key, data: store.cache.get(key) ??
      (retainAcrossKeys && previous.store === store && remainingReadAge(previous.data?.expiresAt ?? -Infinity) > 0 ? previous.data : null), loading:true, error:null}))
    const run = async () => {
      try {
        const data = await readRequest(loadForKey, controller)
        if (!active) return
        store.remember(key, data, canonicalForKey?.(data), revision)
        setState({store, key,data:store.cache.get(key) ?? null,loading:false,error:null})
      } catch (error) {
        if (!active) return
        const failure = error instanceof ApiError
          ? error
          : new ApiError(0, 'READ_ERROR', error instanceof Error ? error.message : 'Не удалось загрузить')
        if (failure.status === 401 || failure.status === 403 || (cacheScope != null && failure.status === 404)) {
          store.cache.clear()
          store.handoff = null
        }
        const denied = failure.status === 401 || failure.status === 403 || (cacheScope != null && failure.status === 404)
        setState(previous => ({ store, key, data: denied ? null : store.cache.get(key) ??
          (retainAcrossKeys && previous.store === store && remainingReadAge(previous.data?.expiresAt ?? -Infinity) > 0 ? previous.data : null), loading: false, error: failure }))
      }
    }
    void run()
    return () => { active = false; controller.abort() }
  }, [cacheScope, key, revision, store, retainAcrossKeys])
  const sameKey = state.store === store && state.key === key
  const cached = !key ? null : sameKey ? state.data : store.cache.get(key) ??
    (retainAcrossKeys && state.store === store && remainingReadAge(state.data?.expiresAt ?? -Infinity) > 0 ? state.data : null)
  const loading = !!key && !canonicalTransition && (!sameKey || state.loading)
  const error = sameKey ? state.error : null
  const expired = useReadExpiry(loading || error || !sameKey ? cached?.expiresAt : undefined)
  return {
    data: expired ? null : cached?.data ?? null,
    loading,
    error,
    retry,
  }
}
