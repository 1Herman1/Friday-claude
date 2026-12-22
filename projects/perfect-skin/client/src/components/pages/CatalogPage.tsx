import { useParams, useSearchParams, useNavigate } from 'react-router-dom'
import { useMemo, useEffect } from 'react'
import { LoadError } from '@/components/loading/LoadingState'
import { CategoryListingGridSkeleton, CategoryListingLayout } from '@/components/loading/CategoryListingLayout'
import { CatalogIndexSkeleton } from '@/components/loading/CatalogIndexSkeleton'
import { useAuth, STAFF_ROLES } from '@/context/AuthContext'
import { CatalogGrid } from '@/components/catalog/CatalogGrid'
import { CatalogHeading } from '@/components/catalog/CatalogHeading'
import { ProductGrid } from '@/components/catalog/ProductGrid'
import { Filters } from '@/components/catalog/Filters'
import { SkinFilters } from '@/components/catalog/SkinFilters'
import { Breadcrumbs } from '@/components/layout/Breadcrumbs'
import { useCatalogTree } from '@/hooks/useCatalogTree'
import { useCatalogList } from '@/hooks/useCatalogList'
import { useCatalogFacets } from '@/hooks/useCatalogFacets'
import type { CatalogFilters } from '@/hooks/useCatalogList'

export function CatalogPage() {
  const { slug } = useParams()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { user, isLoading } = useAuth()

  // Check if pro section is requested
  const isPro = searchParams.get('pro') === '1'

  // Redirect if accessing pro section without proper access
  useEffect(() => {
    if (isLoading) return // Wait for auth to load
    if (!isPro) return // Only check for pro section

    // Check if user has access to pro section
    const isWholesaleViewer = user?.role === 'professional' && user?.proStatus === 'approved'
    const isStaff = user && STAFF_ROLES.includes(user.role)

    if (!isWholesaleViewer && !isStaff) {
      navigate('/pro', { replace: true })
    }
  }, [isPro, user, isLoading, navigate])

  return !slug ? <CatalogIndex /> : <CatalogListing slug={slug} isPro={isPro} />
}

function CatalogIndex() {
  const { data: categories, loading, error, retry } = useCatalogTree()

  if (loading && !categories) {
    return <CatalogIndexSkeleton />
  }

  if (error && !categories) return <div className="container-app py-12 md:py-24"><LoadError error={error} retry={retry} /></div>

  return (
    <div className="container-app py-12 md:py-24 catalog-index">
      <CatalogHeading mobileTitle="Каталог" />
      {error && <LoadError error={error} retry={retry} />}
      {categories?.length ? <CatalogGrid categories={categories} /> : <p className="py-12">Каталог обновляется. Попробуйте позже.</p>}
    </div>
  )
}

function CatalogListing({ slug, isPro }: { slug: string; isPro: boolean }) {
  const [searchParams, setSearchParams] = useSearchParams()

  // Parse filters from URL
  const filters = useMemo<CatalogFilters>(() => {
    return {
      category: slug && slug !== 'all' ? slug : searchParams.get('category') || undefined,
      brand: searchParams.getAll('brand'),
      line: searchParams.getAll('line'),
      need: searchParams.getAll('need'),
      skin: searchParams.getAll('skin'),
      active: searchParams.getAll('active'),
      minPrice: searchParams.get('minPrice') ? parseInt(searchParams.get('minPrice')!) : undefined,
      maxPrice: searchParams.get('maxPrice') ? parseInt(searchParams.get('maxPrice')!) : undefined,
      pro: isPro,
      q: searchParams.get('q') || undefined,
      sort: (searchParams.get('sort') as 'newest' | 'price_asc' | 'price_desc' | 'popular') || 'newest',
      limit: 24,
      offset: searchParams.get('offset') ? parseInt(searchParams.get('offset')!) : 0,
    }
  }, [slug, searchParams, isPro])

  const facetFilters = useMemo<Omit<CatalogFilters, 'sort' | 'limit' | 'offset'>>(() => {
    const { sort, limit, offset, ...rest } = filters
    return rest
  }, [filters])

  // Show listing with filters
  const { data: products, loading: productsLoading, error: productsError, retry: retryProducts } = useCatalogList(filters)
  const facets = useCatalogFacets(facetFilters)
  const { data: categoriesTree } = useCatalogTree()

  // Find selected category name
  const selectedCategoryName = useMemo(() => {
    if (!slug || slug === 'all' || !categoriesTree) return null
    for (const cat of categoriesTree) {
      if (cat.slug === slug) return cat.name
      for (const subcat of cat.children || []) {
        if (subcat.slug === slug) return subcat.name
      }
    }
    return null
  }, [slug, categoriesTree])

  const handleFilterChange = (newFilters: CatalogFilters) => {
    const params = new URLSearchParams(searchParams)
    for (const key of ['category', 'brand', 'line', 'need', 'skin', 'active', 'minPrice', 'maxPrice', 'pro', 'offset']) {
      params.delete(key)
    }

    if (slug && slug !== 'all') {
      params.set('category', slug)
    } else if (newFilters.category) {
      params.set('category', newFilters.category)
    }
    if (newFilters.pro) params.set('pro', '1')

    if (newFilters.brand?.length) {
      newFilters.brand.forEach((b: string) => params.append('brand', b))
    }
    if (newFilters.line?.length) {
      newFilters.line.forEach((l: string) => params.append('line', l))
    }
    if (newFilters.need?.length) {
      newFilters.need.forEach((n: string) => params.append('need', n))
    }
    if (newFilters.skin?.length) {
      newFilters.skin.forEach((s: string) => params.append('skin', s))
    }
    newFilters.active?.forEach(value => params.append('active', value))
    if (newFilters.minPrice !== undefined) {
      params.set('minPrice', String(newFilters.minPrice))
    }
    if (newFilters.maxPrice !== undefined) {
      params.set('maxPrice', String(newFilters.maxPrice))
    }
    if (filters.q) {
      params.set('q', filters.q)
    }
    if (newFilters.sort && newFilters.sort !== 'newest') {
      params.set('sort', newFilters.sort)
    }
    if (newFilters.offset !== undefined && newFilters.offset > 0) {
      params.set('offset', String(newFilters.offset))
    }

    setSearchParams(params)
  }

  const handleSortChange = (sort: string) => {
    const params = new URLSearchParams(searchParams)
    if (sort === 'newest') {
      params.delete('sort')
    } else {
      params.set('sort', sort)
    }
    params.delete('offset')
    setSearchParams(params)
  }

  const handleLoadMore = () => {
    const newOffset = (filters.offset || 0) + (filters.limit || 24)
    handleFilterChange({
      ...filters,
      offset: newOffset,
    })
  }

  const handleClearSearch = () => {
    const params = new URLSearchParams(searchParams)
    params.delete('q')
    params.delete('offset')
    setSearchParams(params)
  }

  const filterControls = (
    <Filters
      facets={facets.data}
      loading={facets.loading}
      error={facets.error}
      retry={facets.retry}
      selectedFilters={facetFilters}
      onFilterChange={handleFilterChange}
      showCategories={slug === 'all'}
    />
  )
  const counter = products
    ? `Показано ${Math.min((filters.offset || 0) + (products.items?.length || 0), products.total)} из ${products.total}`
    : ''

  return (
    <CategoryListingLayout
      header={<>
        {slug && slug !== 'all' && (
          <Breadcrumbs
            items={[
              { label: 'Главная', href: '/' },
              { label: 'Каталог', href: '/catalog/all' },
              { label: selectedCategoryName || slug },
            ]}
          />
        )}
        <CatalogHeading
          mobileTitle={filters.pro ? 'Для кабинета' : filters.q ? `Результаты поиска: „${filters.q}“` : slug === 'all' ? 'Все средства' : selectedCategoryName || 'Каталог'}
          title={filters.pro ? 'Для кабинета' : filters.q ? `Результаты поиска: „${filters.q}“` : slug === 'all' ? undefined : selectedCategoryName || 'Каталог'}
        />
        {filters.q && (
          <button
            onClick={handleClearSearch}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-pill bg-muted text-sm font-semibold text-foreground hover:bg-muted/80 transition-colors"
          >
            Сбросить поиск
            <span className="text-lg leading-none">×</span>
          </button>
        )}
        <SkinFilters facets={facets.data} loading={facets.loading} error={facets.error} retry={facets.retry} filters={filters} onChange={handleFilterChange} />
      </>}
      error={productsError && <LoadError error={productsError} retry={retryProducts} />}
      mobileFilters={filterControls}
      desktopFilters={filterControls}
      counter={counter}
      sort={filters.sort || 'newest'}
      onSortChange={handleSortChange}
      busy={productsLoading}
    >
      {(!productsError || products) && (
        productsLoading && !products ? <CategoryListingGridSkeleton /> : <ProductGrid
          products={products?.items || []}
          onAddToCart={id => console.log('Add to cart:', id)}
          onReset={() => handleFilterChange({})}
        />
      )}
      {products && (filters.offset || 0) + (filters.limit || 24) < products.total && (
        <div className="mt-8 text-center">
          <button
            onClick={handleLoadMore}
            className="px-2 py-3 bg-primary text-primary-foreground font-semibold rounded-full hover:opacity-90 transition-opacity min-h-11"
          >
            Показать ещё
          </button>
        </div>
      )}
    </CategoryListingLayout>
  )
}
