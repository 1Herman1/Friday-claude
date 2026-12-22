import { fetchApi } from '@/lib/api'
import { useViewerReadScope } from './useViewerReadScope'
import { useReadResource } from './useReadResource'
import type { Facets } from '@/types/api'
import type { CatalogFilters } from './useCatalogList'

export function useCatalogFacets(filters: Omit<CatalogFilters, 'sort' | 'limit' | 'offset'>) {
  const { viewerKey, isLoading, sessionError, retrySession } = useViewerReadScope()
  const params = new URLSearchParams()
  if (filters.category) params.append('category', filters.category)
  for (const name of ['brand','line','need','skin','active'] as const) {
    filters[name]?.forEach(value => params.append(name, value))
  }
  if (filters.minPrice !== undefined) params.append('minPrice', String(filters.minPrice))
  if (filters.maxPrice !== undefined) params.append('maxPrice', String(filters.maxPrice))
  if (filters.q) params.append('q', filters.q)
  if (filters.pro) params.append('pro', '1')
  const path = `/api/v1/products/facets?${params}`
  const key = viewerKey === null ? null : JSON.stringify([viewerKey, path])
  const result = useReadResource<Facets>(key, signal => fetchApi(path, { signal }), undefined, viewerKey, true)
  return { ...result, loading: isLoading || result.loading, error: sessionError ?? result.error,
    retry: sessionError ? retrySession : result.retry }
}
