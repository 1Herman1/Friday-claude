import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

export const trackInputClass = 'w-full px-4 py-3 text-base rounded-block border bg-background text-foreground placeholder-muted-foreground focus:outline-none transition-[border-color,box-shadow] duration-150 border-border-strong focus:border-primary focus:ring-2 focus:ring-primary/25 min-h-11'
export const trackButtonClass = 'ps-button w-full px-6 py-3 bg-primary text-primary-foreground font-bold rounded-pill disabled:opacity-50 disabled:cursor-not-allowed hover:bg-primary/90 transition-colors min-h-11'

export function TrackFormLayout({ children }: { children: ReactNode }) {
  return <div className="container-app py-12 md:py-20">
    <div className="max-w-md mx-auto">
      <div className="text-center mb-8">
        <h1 className="text-h3 md:text-h2 font-heading font-bold text-foreground mb-2 uppercase tracking-tight">
          Проверка заказа
        </h1>
        <p className="text-body-sm text-muted-foreground">
          Введите номер заказа и email, указанный при оформлении — вход не нужен
        </p>
      </div>
      {children}
    </div>
  </div>
}

export function TrackFormField({ kind, pending = false, children }: { kind: 'number' | 'email'; pending?: boolean; children: ReactNode }) {
  const id = kind === 'number' ? 'order-number' : 'email'
  const label = kind === 'number' ? 'Номер заказа' : 'Email'
  const labelClass = 'block text-sm font-semibold text-foreground mb-2'
  return <div>
    {pending ? <div className={labelClass}>{label}</div> : <label htmlFor={id} className={labelClass}>{label}</label>}
    {children}
    {kind === 'number' ? <p className="text-xs text-muted-foreground mt-2">
      Допускается ввод без префикса PS-
    </p> : <p className="text-xs text-muted-foreground mt-2">
      Ваши данные обрабатываются согласно{' '}
      {pending ? <span className="text-primary underline underline-offset-2 hover:opacity-80">Политике обработки данных</span> : <Link to="/privacy" className="text-primary underline underline-offset-2 hover:opacity-80">Политике обработки данных</Link>}
    </p>}
  </div>
}

export function TrackFormSkeleton() {
  return <div aria-busy="true" data-loading-label="Загрузка">
    <span role="status" className="sr-only">Загрузка</span>
    <TrackFormLayout>
      <div className="space-y-4">
        <TrackFormField kind="number" pending><div aria-hidden="true" className={`${trackInputClass} bg-muted`}>{'\u00a0'}</div></TrackFormField>
        <TrackFormField kind="email" pending><div aria-hidden="true" className={`${trackInputClass} bg-muted`}>{'\u00a0'}</div></TrackFormField>
        <div aria-hidden="true" className="w-full px-6 py-3 bg-muted text-muted-foreground font-bold rounded-pill min-h-11 text-center">Проверить</div>
      </div>
    </TrackFormLayout>
  </div>
}
