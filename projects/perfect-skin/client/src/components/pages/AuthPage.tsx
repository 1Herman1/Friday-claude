import { useLayoutEffect, useRef, useState } from 'react'
import { BlankEmailEntryFootprint } from '@/components/loading/BlankEmailEntryFootprint'
import { matchPath, useNavigate, useSearchParams } from 'react-router-dom'
import { EmailLoginForm } from '@/components/auth/EmailLoginForm'
import { IconUser } from '@/components/icons'
import { authReturnPath } from '@/lib/authReturnPath'

export function AuthPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  // Определяем, это вход специалиста или обычный
  const isPro = !!matchPath('/pro/register', location.pathname) || searchParams.get('pro') === '1'
  const nextUrl = isPro ? '/pro' : authReturnPath(searchParams.get('next'), location.origin)

  const isDemoMode = import.meta.env.VITE_API_MODE === 'snapshot'
  const [reserveEntry, setReserveEntry] = useState(!isDemoMode)
  const cardRef = useRef<HTMLDivElement>(null)
  const footprintRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    if (!reserveEntry || !cardRef.current) return
    const card = cardRef.current
    const releaseIfReady = () => {
      const inputStep = card.querySelector('#auth-email')?.parentElement?.parentElement
      const footprint = footprintRef.current
      if (!inputStep || !footprint || getComputedStyle(inputStep).position !== 'static') return
      const actual = inputStep.getBoundingClientRect()
      const reserved = footprint.getBoundingClientRect()
      if (actual.width === reserved.width && actual.height === reserved.height) setReserveEntry(false)
    }
    const observer = new MutationObserver(releaseIfReady)
    observer.observe(card, { subtree: true, attributes: true, attributeFilter: ['class'] })
    releaseIfReady()
    return () => observer.disconnect()
  }, [reserveEntry])

  return (
    <div className="min-h-[100dvh] bg-background flex items-center justify-center px-4 py-12 lg:py-24">
      <div className="w-full max-w-sm">
        {/* Карточка входа */}
        <div
          ref={cardRef}
          className={`bg-card rounded-block shadow-sm p-8 border border-border${reserveEntry ? ' auth-entry-mount' : ''}`}
        >
          {isPro ? (
            <div className="mb-6 text-center">
              <p className="text-sm font-semibold text-foreground mb-1">
                Регистрация специалиста
              </p>
              <p className="text-xs text-muted-foreground">
                Введите email — пришлём код. После входа заполните короткую заявку на профессиональный доступ
              </p>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground mb-6 text-center">
              Вход нужен, чтобы видеть историю заказов — оформить заказ можно и без него
            </p>
          )}
          {reserveEntry && (
            <div ref={footprintRef} aria-hidden="true" {...{ inert: '' }} style={{ gridArea: '2 / 1', visibility: 'hidden', pointerEvents: 'none' }}>
              <BlankEmailEntryFootprint />
            </div>
          )}
          {isDemoMode ? (
            <div className="text-center">
              <IconUser className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
              <h1 className="text-lg font-heading font-semibold text-foreground mb-2">
                Вход в аккаунт
              </h1>
              <p className="text-body-sm text-muted-foreground mb-6">
                Вход по email заработает после запуска магазина
              </p>
              <a
                href="/catalog"
                className="inline-block px-6 py-3 bg-primary text-primary-foreground font-bold rounded-pill hover:bg-primary/90 transition-colors"
              >
                В каталог
              </a>
            </div>
          ) : (
            <EmailLoginForm onSuccess={() => navigate(nextUrl)} />
          )}
          {reserveEntry && <style>{'.auth-entry-mount { display: grid; grid-template-columns: minmax(0, 1fr); } .auth-entry-mount > .relative { grid-area: 2 / 1; }'}</style>}
        </div>
      </div>
    </div>
  )
}
