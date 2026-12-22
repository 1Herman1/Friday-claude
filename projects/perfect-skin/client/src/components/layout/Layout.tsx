import { ReactNode, useState, useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { Header } from './Header'
import { MobileMenu } from './MobileMenu'
import { Footer } from './Footer'
import { SearchModal } from './SearchModal'
import CartDrawer from '@/components/cart/CartDrawer'
import FavoritesDrawer from '@/components/favorites/FavoritesDrawer'
import { QuizModal } from '@/components/quiz/QuizModal'
import { ProRegisterModal } from '@/components/pro/ProRegisterModal'
import { CareModal } from '@/components/care/CareModal'
import { useDrawer } from '@/context/DrawerContext'
import { MobileBottomNav } from './MobileBottomNav'

interface LayoutProps {
  children: ReactNode
  cartIcon?: ReactNode
  favoriteIcon?: ReactNode
}

export function Layout({
  children,
  cartIcon,
  favoriteIcon,
}: LayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const mobileMenuReturnFocus = useRef<readonly HTMLElement[]>([])
  const [searchOpen, setSearchOpen] = useState(false)
  const searchTriggerRef = useRef<HTMLButtonElement | null>(null)
  const { drawer, close } = useDrawer()
  const location = useLocation()

  // Закрываем шторку при смене маршрута
  useEffect(() => {
    close()
  }, [location.pathname, close])

  return (
    // Снизу на телефоне — место под нижнюю панель, чтобы она не закрывала подвал
    <div className="flex flex-col min-h-screen bg-background max-md:pb-[calc(64px+env(safe-area-inset-bottom))] max-md:ios:pb-[calc(84px+env(safe-area-inset-bottom))]">
      <Header
        cartIcon={cartIcon}
        favoriteIcon={favoriteIcon}
        onMobileMenuOpen={event => {
          mobileMenuReturnFocus.current = [event.currentTarget]
          setMobileMenuOpen(true)
        }}
        onSearchOpen={event => {
          searchTriggerRef.current = event.currentTarget
          setSearchOpen(true)
        }}
      />
      <MobileMenu
        isOpen={mobileMenuOpen}
        returnFocusTo={mobileMenuReturnFocus}
        onClose={() => setMobileMenuOpen(false)}
      />

      <main className="flex-1" style={{ paddingTop: 'var(--header-h, 72px)' }}>
        {children}
      </main>

      <SearchModal open={searchOpen} triggerRef={searchTriggerRef} onClose={() => setSearchOpen(false)} />
      <CartDrawer open={drawer === 'cart'} onClose={close} />
      <FavoritesDrawer open={drawer === 'favorites'} onClose={close} />
      <QuizModal open={drawer === 'quiz'} onClose={close} />
      <ProRegisterModal open={drawer === 'pro'} onClose={close} />
      <CareModal open={drawer === 'care'} onClose={close} />

      <Footer />
      <MobileBottomNav />
    </div>
  )
}
