import type { ReactNode } from 'react'
import { CatalogHeading } from '../catalog/CatalogHeading'
import { SkinFilters } from '../catalog/SkinFilters'
import { LoadingState, Skeleton } from './LoadingState'

interface CategoryListingLayoutProps {
  header: ReactNode
  error?: ReactNode
  mobileFilters: ReactNode
  desktopFilters: ReactNode
  counter?: string
  sort: string
  onSortChange?: (sort: string) => void
  busy: boolean
  children: ReactNode
}

function CategorySort({ mobile, sort, onSortChange }: {
  mobile?: boolean
  sort: string
  onSortChange?: (sort: string) => void
}) {
  return (
    <select
      value={sort}
      onChange={onSortChange && (event => onSortChange(event.target.value))}
      disabled={!onSortChange || undefined}
      aria-hidden={!onSortChange || undefined}
      className={`${mobile ? 'flex-1 ' : ''}px-3 py-2 border border-border-strong rounded text-sm text-foreground bg-card min-h-11`}
    >
      <option value="newest">Новинки</option>
      <option value="price_asc">Цена: возрастание</option>
      <option value="price_desc">Цена: убывание</option>
      <option value="popular">Популярные</option>
    </select>
  )
}

export function CategoryListingLayout({
  header, error, mobileFilters, desktopFilters, counter, sort, onSortChange, busy, children,
}: CategoryListingLayoutProps) {
  const pendingCounter = busy && !counter
  const counterPlaceholder = pendingCounter &&
    <span aria-hidden="true" className="absolute left-0 top-1/2 h-2 w-24 -translate-y-1/2 rounded-media bg-muted" />

  return (
    <div className="container-app py-12 md:py-24 catalog-listing">
      <div className="mb-6">{header}</div>
      {error}
      <div className="lg:hidden flex items-center gap-3 mb-4">
        {mobileFilters}
        <CategorySort mobile sort={sort} onSortChange={onSortChange} />
      </div>
      <p className={`lg:hidden text-xs text-muted-foreground mb-4 min-h-4${pendingCounter ? ' relative' : ''}`}>
        {counter ?? ''}{counterPlaceholder}
      </p>
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-2">
        <div className="hidden lg:block lg:col-span-1">{desktopFilters}</div>
        <div className="lg:col-span-3 min-h-[70vh]" aria-busy={busy}>
          <div className="hidden lg:flex lg:items-center lg:justify-between lg:mb-6">
            <p className={`text-sm text-muted-foreground${pendingCounter ? ' relative min-h-4' : ''}`}>
              {counter ?? ''}{counterPlaceholder}
            </p>
            <CategorySort sort={sort} onSortChange={onSortChange} />
          </div>
          {children}
        </div>
      </div>
    </div>
  )
}

export function CategoryListingGridSkeleton() {
  return (
    <LoadingState label="Загрузка товаров">
      <div
        data-category-layout="grid"
        className="grid grid-cols-2 lg:grid-cols-3 gap-3 md:gap-6 lg:gap-2 lg:bg-[#F4F2EC] lg:p-[8px] lg:rounded-block"
      >
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="bg-card rounded-block overflow-hidden">
            <Skeleton className="w-full aspect-[3/4] lg:aspect-[4/3]" />
            <div className="p-3 md:p-5 lg:p-4">
              <Skeleton className="h-4 w-1/2 mb-2" />
              <Skeleton className="h-12 mb-3" />
              <Skeleton className="h-7 w-1/3 mb-4" />
              <Skeleton className="h-12 rounded-pill" />
            </div>
          </div>
        ))}
      </div>
    </LoadingState>
  )
}

export function CategoryListingSkeleton({ slug, search }: { slug?: string; search: string }) {
  const params = new URLSearchParams(search)
  const hasCategory = Boolean(slug && slug !== 'all')
  const query = params.get('q')
  const pro = params.get('pro') === '1'
  const knownTitle = pro ? 'Для кабинета'
    : query ? `Результаты поиска: „${query}“`
    : hasCategory ? undefined : 'Все средства'
  const activeFilters = Number(hasCategory || Boolean(params.get('category'))) +
    ['brand', 'line', 'need', 'skin', 'active'].reduce((count, key) => count + params.getAll(key).length, 0) +
    Number(Boolean(parseInt(params.get('minPrice') || ''))) +
    Number(Boolean(parseInt(params.get('maxPrice') || ''))) +
    Number(pro)

  return (
    <CategoryListingLayout
      header={<div aria-hidden="true">
        {hasCategory && <div className="h-5 mb-4" data-category-layout="breadcrumbs">
          <Skeleton className="h-full w-1/2" />
        </div>}
        {knownTitle ? <CatalogHeading mobileTitle={knownTitle} title={hasCategory || query || pro ? knownTitle : undefined} /> : (
          <h1 className="text-display font-heading font-bold lg:font-light mb-2 md:mb-3 catalog-heading relative min-h-[2lh] md:min-h-0">
            {'\u00a0'}
            <span className="absolute inset-y-2 left-0 w-2/3 rounded-media bg-muted lg:left-1/4 lg:w-1/2" />
          </h1>
        )}
        {query && <button
          disabled
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-pill bg-muted text-sm font-semibold text-foreground"
        >
          Сбросить поиск
          <span className="text-lg leading-none">×</span>
        </button>}
        <div {...{ inert: '' }}>
          <SkinFilters facets={null} loading error={null} retry={() => {}} onChange={() => {}}
            filters={{ skin: params.getAll('skin'), need: params.getAll('need'), active: params.getAll('active') }} />
        </div>
      </div>}
      mobileFilters={<button
        disabled
        aria-hidden="true"
        className="w-full flex items-center gap-2 px-4 py-3 bg-card border border-border-strong rounded-block font-semibold text-foreground min-h-11 mb-4"
      >
        <span>Фильтры</span>
        {activeFilters > 0 && <span className="ml-auto bg-primary text-primary-foreground text-xs rounded-full w-6 h-6 flex items-center justify-center">
          {activeFilters}
        </span>}
      </button>}
      desktopFilters={<div aria-hidden="true" className="bg-white rounded-lg p-6 space-y-4">
        <Skeleton className="h-5 w-1/2" />
        <Skeleton className="h-32" />
        <Skeleton className="h-32" />
      </div>}
      sort={params.get('sort') || 'newest'}
      busy
    >
      <CategoryListingGridSkeleton />
    </CategoryListingLayout>
  )
}
