import { fetchApi } from '@/lib/api'
import { useViewerReadScope } from './useViewerReadScope'
import { useReadResource } from './useReadResource'
import type { ProductsListResponse } from '@/types/api'

export interface CatalogFilters {
  category?: string
  brand?: string[]
  line?: string[]
  need?: string[]
  skin?: string[]
  active?: string[]
  minPrice?: number
  maxPrice?: number
  pro?: boolean
  q?: string
  sort?: 'newest' | 'price_asc' | 'price_desc' | 'popular'
  limit?: number
  offset?: number
}

export function useCatalogList(filters: CatalogFilters) {
  const { viewerKey, sessionError, retrySession } = useViewerReadScope()
  const params = new URLSearchParams()

  if (filters.category) params.append('category', filters.category)
  if (filters.brand?.length) {
    filters.brand.forEach(b => params.append('brand', b))
  }
  if (filters.line?.length) {
    filters.line.forEach(l => params.append('line', l))
  }
  if (filters.need?.length) {
    filters.need.forEach(n => params.append('need', n))
  }
  if (filters.skin?.length) {
    filters.skin.forEach(s => params.append('skin', s))
  }
  filters.active?.forEach(value => params.append('active', value))
  if (filters.minPrice !== undefined) params.append('minPrice', String(filters.minPrice))
  if (filters.maxPrice !== undefined) params.append('maxPrice', String(filters.maxPrice))
  if (filters.pro) params.append('pro', '1')
  if (filters.q) params.append('q', filters.q)
  if (filters.sort) params.append('sort', filters.sort)
  if (filters.limit) params.append('limit', String(filters.limit))
  if (filters.offset !== undefined) params.append('offset', String(filters.offset))

  const path = `/api/v1/products?${params.toString()}`
  const key = viewerKey === null ? null : JSON.stringify([viewerKey, path])
  const result = useReadResource<ProductsListResponse>(key, signal => fetchApi(path, { signal }), undefined, viewerKey, true)
  return {
    ...result,
    loading: (viewerKey === null && !sessionError) || result.loading,
    error: sessionError ?? result.error,
    retry: sessionError ? retrySession : result.retry,
  }
}
