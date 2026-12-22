import { isShopNotFound } from './shop-route-patterns'
import { ShopNotFoundSkeleton } from './ShopNotFoundSkeleton'
import { AccountSessionSkeleton } from './AccountSessionSkeleton'
import { ConsultationSkeleton, ProSkeleton } from './PublicRouteSkeleton'
import { EmailEntrySkeleton, StaffEntrySkeleton } from './GuestEntrySkeleton'
import { PublicationSkeleton } from './PublicationLayout'
import { TrackFormSkeleton } from './TrackFormLayout'
import { BrandsSkeleton } from './BrandsLayout'
import { matchRoutes, useLocation } from 'react-router-dom'
import { OrderSkeleton } from '../orders/OrderSkeleton'
import { StaticPageSkeleton } from './StaticPageSkeleton'
import { StaticDocumentSkeleton } from './StaticDocumentSkeleton'
import { CategoryListingSkeleton } from './CategoryListingLayout'
import { CatalogIndexSkeleton } from './CatalogIndexSkeleton'
import { BlogFeedHeading, BlogFeedRegion } from './BlogFeedLayout'
import { LoadingState, Skeleton, ProductDetailSkeleton, ArticleGridSkeleton } from './LoadingState'

const orderRoute = [{ path: '/orders/:number' }]
const catalogRoutes = [{ path: '/catalog' }, { path: '/catalog/:slug' }]
const detailRoutes = [{ path: '/blog/:slug', section: 'article' as const }, { path: '/news/:slug', section: 'news' as const }]
const blogRoutes = [{ path: '/blog' }, { path: '/news' }]

/** Chunk loading uses the same geometry as the route's initial API state. */
export function RouteLoading() {
  return <div data-loading-kind="module"><RouteShape /></div>
}

function RouteShape() {
  const { pathname, search } = useLocation()
  if (isShopNotFound(pathname)) return <ShopNotFoundSkeleton />
  if (matchRoutes([{ path: '/consultation' }], pathname)) return <ConsultationSkeleton />
  if (matchRoutes([{ path: '/pro' }], pathname)) return <ProSkeleton />
  if (matchRoutes([{ path: '/staff-login' }], pathname)) return <StaffEntrySkeleton />
  if (matchRoutes([{ path: '/auth' }, { path: '/pro/register' }], pathname)) {
    return <EmailEntrySkeleton isPro={!!matchRoutes([{ path: '/pro/register' }], pathname) || new URLSearchParams(search).get('pro') === '1'} />
  }
  if (matchRoutes([{ path: '/track' }], pathname)) return <TrackFormSkeleton />
  if (matchRoutes([{ path: '/brands' }], pathname)) return <BrandsSkeleton />
  if (matchRoutes([{ path: '/checkout' }], pathname)) return <AccountSessionSkeleton label="Загрузка корзины" />
  if (matchRoutes([{ path: '/orders' }], pathname)) return <AccountSessionSkeleton label="Загрузка заказов" />
  if (matchRoutes([{ path: '/bonus' }], pathname)) return <AccountSessionSkeleton label="Проверка сессии" />
  const order = matchRoutes(orderRoute, pathname)?.[0]
  if (order) return <OrderSkeleton number={order.params.number} />
  const staticPage = matchRoutes([{ path: '/about' }, { path: '/club/rules' }], pathname)?.[0]
  if (staticPage) return <StaticPageSkeleton kind={staticPage.route.path === '/about' ? 'about' : 'club-rules'} />
  const staticDocument = matchRoutes([{ path: '/contacts' }, { path: '/offer' }, { path: '/privacy' }], pathname)?.[0]
  if (staticDocument) return <StaticDocumentSkeleton kind={staticDocument.route.path === '/contacts' ? 'contacts' : staticDocument.route.path === '/offer' ? 'offer' : 'privacy'} />
  const catalog = matchRoutes(catalogRoutes, pathname)?.[0]
  if (catalog?.route.path === '/catalog') return <CatalogIndexSkeleton />
  if (matchRoutes([{ path: '/product/:slug' }], pathname)) return <ProductDetailSkeleton />
  if (catalog) return <CategoryListingSkeleton slug={catalog.params.slug} search={search} />
  const detail = matchRoutes(detailRoutes, pathname)?.[0]
  if (detail) return <PublicationSkeleton section={detail.route.section} />
  const blog = matchRoutes(blogRoutes, pathname)?.[0]
  if (blog) {
    const legacyKind = new URLSearchParams(search).get('kind')
    const kind = legacyKind !== null
      ? legacyKind === 'news' ? 'news' : 'article'
      : blog.route.path === '/news' ? 'news' : 'article'
    return <div className="bg-background">
      <BlogFeedHeading kind={kind} />
      <BlogFeedRegion><ArticleGridSkeleton /></BlogFeedRegion>
    </div>
  }
  if(pathname==='/')return <LoadingState>
    <section className="relative overflow-hidden h-[100svh] min-h-[560px] md:mt-[calc(-1*var(--header-h,72px))] max-md:min-h-[480px] max-md:h-[calc(100svh-var(--header-h,72px)-64px-env(safe-area-inset-bottom))] max-md:ios:h-[calc(100svh-var(--header-h,72px))]">
      <div className="container-app h-full flex flex-col justify-end pt-4 pb-6 md:pt-[var(--header-h,72px)] md:pb-14 landscape:lg:justify-center">
        <div className="space-y-6 max-w-[560px]"><Skeleton className="h-4 w-1/2" /><Skeleton className="h-32" /><Skeleton className="h-24" /><Skeleton className="h-12 w-1/2 rounded-pill" /></div>
      </div>
    </section>
    <div className="container-app py-12"><Skeleton className="h-64" /></div>
  </LoadingState>
  return <LoadingState className="container-app py-12 md:py-24 min-h-screen">
    <Skeleton className="h-12 w-2/3 mb-8" />
    <div className="space-y-6 max-w-prose">{Array.from({length:6},(_,i)=><Skeleton key={i} className={`h-6 ${i%3===2?'w-2/3':''}`} />)}</div>
  </LoadingState>
}
