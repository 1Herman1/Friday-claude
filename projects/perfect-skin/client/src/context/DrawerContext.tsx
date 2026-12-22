import { createContext, useCallback, useContext, useMemo, useRef, useState, ReactNode, type RefObject } from 'react'

type DrawerName = 'cart' | 'favorites' | 'quiz' | 'pro' | 'care' | null

interface DrawerContextType {
  drawer: DrawerName
  openCart: (trigger?: HTMLElement) => void
  openFavorites: (trigger?: HTMLElement) => void
  drawerReturnFocus: RefObject<readonly (HTMLElement | null)[]>
  openQuiz: () => void
  openPro: () => void
  openCare: () => void
  close: () => void
}

const DrawerContext = createContext<DrawerContextType | null>(null)

export function DrawerProvider({ children }: { children: ReactNode }) {
  const [drawer, setDrawer] = useState<DrawerName>(null)
  const drawerReturnFocus = useRef<readonly (HTMLElement | null)[]>([])

  // useCallback/useMemo обязательны: Layout держит эффект «закрыть панель при смене
  // маршрута» с `close` в зависимостях. Пока функции пересоздавались на каждом
  // рендере, открытие панели меняло состояние → новый `close` → эффект срабатывал
  // заново → панель закрывалась в тот же кадр. В итоге не открывались ни корзина,
  // ни избранное.
  const open = useCallback((name: DrawerName, trigger?: HTMLElement) => {
    const active = document.activeElement
    drawerReturnFocus.current = [trigger ?? (active instanceof HTMLElement ? active : null)]
    setDrawer(name)
  }, [])
  const openCart = useCallback((trigger?: HTMLElement) => open('cart', trigger), [open])
  const openFavorites = useCallback((trigger?: HTMLElement) => open('favorites', trigger), [open])
  const openQuiz = useCallback(() => open('quiz'), [open])
  const openPro = useCallback(() => open('pro'), [open])
  const openCare = useCallback(() => open('care'), [open])
  const close = useCallback(() => setDrawer(null), [])

  const value = useMemo(
    () => ({ drawer, drawerReturnFocus, openCart, openFavorites, openQuiz, openPro, openCare, close }),
    [drawer, openCart, openFavorites, openQuiz, openPro, openCare, close]
  )

  return <DrawerContext.Provider value={value}>{children}</DrawerContext.Provider>
}

export function useDrawer(): DrawerContextType {
  const context = useContext(DrawerContext)
  if (!context) {
    throw new Error('useDrawer must be used within DrawerProvider')
  }
  return context
}
