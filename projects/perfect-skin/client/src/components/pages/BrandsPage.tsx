import { LoadError } from '@/components/loading/LoadingState'
import { BrandCountSkeleton, BrandsLayout } from '@/components/loading/BrandsLayout'
import { useCatalogFacets } from '@/hooks/useCatalogFacets'
import { pluralize } from '@/lib/format'
import { metaForStatic } from '@ps/shared'
import { usePageMeta } from '@/hooks/usePageMeta'

// Стабильная ссылка: инлайновый {} перезапускал бы эффект каждый рендер.
const EMPTY_FILTERS = {}

export function BrandsPage() {
  const seo = metaForStatic('/brands')
  usePageMeta({ title: seo.title, description: seo.description, path: '/brands' })
  const facets = useCatalogFacets(EMPTY_FILTERS)
  const facetLines = facets.data?.lines || []

  // Создаём карту для быстрого поиска счётчиков
  const lineCountMap = new Map(facetLines.map((line) => [line.value, line.count]))

  return <BrandsLayout
    loading={facets.loading}
    error={facets.error && <LoadError error={facets.error} retry={facets.retry} />}
    renderCount={(slug) => {
      const count = lineCountMap.get(slug) ?? 0
      return !facets.data ? facets.loading ? <BrandCountSkeleton /> : 'Количество недоступно' : `${count} ${pluralize(count, ['товар', 'товара', 'товаров'])}`
    }}
  />
}
