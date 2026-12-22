import { fetchApi } from '@/lib/api'
import { useReadResource } from './useReadResource'
import type { CategoriesTreeResponse } from '@/types/api'

export function useCatalogTree() {
  return useReadResource<CategoriesTreeResponse[]>('/api/v1/categories/tree', signal => fetchApi('/api/v1/categories/tree', {signal}))
}
