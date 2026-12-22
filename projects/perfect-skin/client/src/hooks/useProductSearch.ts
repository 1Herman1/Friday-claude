import { useState } from 'react'
import { fetchApi } from '@/lib/api'
import { useReadResource } from './useReadResource'
import { useViewerReadScope } from './useViewerReadScope'
import type { ProductsListResponse } from '@/types/api'

function waitForSearchInput(signal: AbortSignal) {
  return new Promise<void>(resolve => {
    const finish = () => {
      clearTimeout(timer)
      signal.removeEventListener('abort', finish)
      resolve()
    }
    const timer = window.setTimeout(finish, 300)
    signal.addEventListener('abort', finish, { once: true })
    if (signal.aborted) finish()
  })
}

export function useProductSearch(open: boolean) {
  const [query, setQuery] = useState('')
  const scope = useViewerReadScope()
  const trimmedQuery = query.trim()
  const canSearch = trimmedQuery.length >= 2
  const viewer = open ? scope.viewerKey : null

  const search = useReadResource<ProductsListResponse>(
    viewer && canSearch ? JSON.stringify([viewer, trimmedQuery]) : null,
    async signal => {
      await waitForSearchInput(signal)
      signal.throwIfAborted()
      return fetchApi(`/api/v1/products?q=${encodeURIComponent(trimmedQuery)}&limit=6`, { signal })
    },
  )
  const popular = useReadResource<ProductsListResponse>(
    viewer && !trimmedQuery ? viewer : null,
    signal => fetchApi('/api/v1/products?sort=popular&limit=6', { signal }),
  )
  const active = trimmedQuery ? search : popular

  return {
    query,
    setQuery,
    results: search.data?.items ?? [],
    total: search.data?.total ?? 0,
    popular: popular.data?.items ?? [],
    isLoading: scope.isLoading || active.loading,
    error: scope.sessionError ?? active.error,
    showEmpty: canSearch && !search.loading && !search.error && search.data?.items.length === 0,
    retry: scope.sessionError ? scope.retrySession : active.retry,
    clear: () => setQuery(''),
  }
}
