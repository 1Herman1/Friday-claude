import { Suspense } from 'react'
import { retryableLazy as lazy } from '@/components/loading/retryable-lazy'
import { RouteLoading } from '@/components/loading/RouteLoading'
import { ChunkBoundary } from '@/components/loading/ChunkBoundary'
import ScrollToTop from '@/components/layout/ScrollToTop'
import { BrowserRouter, Routes, Route, Outlet, useLocation } from 'react-router-dom'
import { Layout } from '@/components/layout/Layout'
import { IconCart, IconHeart } from '@/components/icons'
import { ConsultationProvider } from '@/context/ConsultationContext'
import { DrawerProvider } from '@/context/DrawerContext'
import { CartProvider } from '@/context/CartContext'
import { AuthProvider } from '@/context/AuthContext'
import { FavoritesProvider } from '@/context/FavoritesContext'

// Shop pages
const HomePage = lazy(() => import('@/components/pages/HomePage').then((m) => ({ default: m.HomePage })))
const CatalogPage = lazy(() => import('@/components/pages/CatalogPage').then((m) => ({ default: m.CatalogPage })))
const ProductPage = lazy(() => import('@/components/pages/ProductPage').then((m) => ({ default: m.ProductPage })))
const AuthPage = lazy(() => import('@/components/pages/AuthPage').then((m) => ({ default: m.AuthPage })))
const CheckoutPage = lazy(() => import('@/components/pages/CheckoutPage').then((m) => ({ default: m.CheckoutPage })))
const OrdersPage = lazy(() => import('@/components/pages/OrdersPage').then((m) => ({ default: m.OrdersPage })))
const OrderPage = lazy(() => import('@/components/pages/OrderPage').then((m) => ({ default: m.OrderPage })))
const BonusPage = lazy(() => import('@/components/pages/BonusPage').then((m) => ({ default: m.BonusPage })))
const ClubRulesPage = lazy(() => import('@/components/pages/ClubRulesPage').then((m) => ({ default: m.ClubRulesPage })))
const TrackOrderPage = lazy(() => import('@/components/pages/TrackOrderPage').then((m) => ({ default: m.TrackOrderPage })))
const BrandsPage = lazy(() => import('@/components/pages/BrandsPage').then((m) => ({ default: m.BrandsPage })))
const AboutPage = lazy(() => import('@/components/pages/AboutPage').then((m) => ({ default: m.AboutPage })))
const ContactsPage = lazy(() => import('@/components/pages/ContactsPage').then((m) => ({ default: m.ContactsPage })))
const OfferPage = lazy(() => import('@/components/pages/OfferPage').then((m) => ({ default: m.OfferPage })))
const PrivacyPage = lazy(() => import('@/components/pages/PrivacyPage').then((m) => ({ default: m.default })))
const ProPage = lazy(() => import('@/components/pages/ProPage').then((m) => ({ default: m.ProPage })))
const StaffLoginPage = lazy(() => import('@/components/pages/StaffLoginPage'))
const ConsultationPage = lazy(() => import('@/components/pages/ConsultationPage').then((m) => ({ default: m.ConsultationPage })))
const BlogPage = lazy(() => import('@/components/pages/BlogPage').then((m) => ({ default: m.BlogPage })))
const BlogPostPage = lazy(() => import('@/components/pages/BlogPostPage').then((m) => ({ default: m.BlogPostPage })))
const NotFoundPage = lazy(() => import('@/components/pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })))

// Admin app (lazy-loaded chunk)
const AdminApp = lazy(() => import('@/components/admin/AdminApp').then((m) => ({ default: m.AdminApp })))

function ShopOutlet() {
  const location=useLocation()
  return <ChunkBoundary resetKey={location.pathname}><Outlet /></ChunkBoundary>
}

const ShopLayout = () => (
  <DrawerProvider>
    <CartProvider>
      <FavoritesProvider>
        <ConsultationProvider>
        <Layout cartIcon={<IconCart />} favoriteIcon={<IconHeart />}>
          <ScrollToTop />
          <ShopOutlet />
        </Layout>
        </ConsultationProvider>
      </FavoritesProvider>
    </CartProvider>
  </DrawerProvider>
)

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* Admin routes (lazy-loaded) */}
          <Route path="/admin/*" element={<ChunkBoundary><Suspense fallback={<RouteLoading />}><AdminApp /></Suspense></ChunkBoundary>} />

          {/* Shop routes */}
          <Route element={<ShopLayout />}>
            <Route path="/" element={<Suspense fallback={<RouteLoading />}><HomePage /></Suspense>} />
            <Route path="/catalog" element={<Suspense fallback={<RouteLoading />}><CatalogPage /></Suspense>} />
            <Route path="/catalog/:slug" element={<Suspense fallback={<RouteLoading />}><CatalogPage /></Suspense>} />
            <Route path="/product/:slug" element={<Suspense fallback={<RouteLoading />}><ProductPage /></Suspense>} />
            <Route path="/auth" element={<Suspense fallback={<RouteLoading />}><AuthPage /></Suspense>} />
            <Route path="/pro/register" element={<Suspense fallback={<RouteLoading />}><AuthPage /></Suspense>} />
            <Route path="/checkout" element={<Suspense fallback={<RouteLoading />}><CheckoutPage /></Suspense>} />
            <Route path="/orders" element={<Suspense fallback={<RouteLoading />}><OrdersPage /></Suspense>} />
            <Route path="/orders/:number" element={<Suspense fallback={<RouteLoading />}><OrderPage /></Suspense>} />
            <Route path="/bonus" element={<Suspense fallback={<RouteLoading />}><BonusPage /></Suspense>} />
            <Route path="/club/rules" element={<Suspense fallback={<RouteLoading />}><ClubRulesPage /></Suspense>} />
            <Route path="/track" element={<Suspense fallback={<RouteLoading />}><TrackOrderPage /></Suspense>} />
            <Route path="/brands" element={<Suspense fallback={<RouteLoading />}><BrandsPage /></Suspense>} />
            <Route path="/about" element={<Suspense fallback={<RouteLoading />}><AboutPage /></Suspense>} />
            <Route path="/contacts" element={<Suspense fallback={<RouteLoading />}><ContactsPage /></Suspense>} />
            <Route path="/offer" element={<Suspense fallback={<RouteLoading />}><OfferPage /></Suspense>} />
            <Route path="/privacy" element={<Suspense fallback={<RouteLoading />}><PrivacyPage /></Suspense>} />
            <Route path="/pro" element={<Suspense fallback={<RouteLoading />}><ProPage /></Suspense>} />
            <Route path="/staff-login" element={<Suspense fallback={<RouteLoading />}><StaffLoginPage /></Suspense>} />
            <Route path="/consultation" element={<Suspense fallback={<RouteLoading />}><ConsultationPage /></Suspense>} />
            <Route path="/blog" element={<Suspense fallback={<RouteLoading />}><BlogPage kind="article" /></Suspense>} />
            <Route path="/blog/:slug" element={<Suspense fallback={<RouteLoading />}><BlogPostPage section="article" /></Suspense>} />
            <Route path="/news" element={<Suspense fallback={<RouteLoading />}><BlogPage kind="news" /></Suspense>} />
            <Route path="/news/:slug" element={<Suspense fallback={<RouteLoading />}><BlogPostPage section="news" /></Suspense>} />
            <Route path="*" element={<Suspense fallback={<RouteLoading />}><NotFoundPage /></Suspense>} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
