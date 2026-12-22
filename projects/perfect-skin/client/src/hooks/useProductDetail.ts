import { fetchApi } from '@/lib/api'
import { useViewerReadScope } from './useViewerReadScope'
import { useReadResource } from './useReadResource'
import type { ProductCardExtended } from '@/types/api'

export function useProductDetail(slug: string | undefined) {
  const { viewerKey, sessionError, retrySession } = useViewerReadScope()
  const keyFor = (value: string) => JSON.stringify([viewerKey, value])
  const result = useReadResource<ProductCardExtended>(
    slug && viewerKey !== null ? keyFor(slug) : null,
    signal => fetchApi(`/api/v1/products/${encodeURIComponent(slug!)}`, { signal }),
    product => keyFor(product.slug),
    viewerKey,
  )
  return {
    ...result,
    loading: (!!slug && viewerKey === null && !sessionError) || result.loading,
    error: slug ? sessionError ?? result.error : null,
    retry: sessionError ? retrySession : result.retry,
    loadedSlug: result.data ? slug ?? null : null,
  }
}
