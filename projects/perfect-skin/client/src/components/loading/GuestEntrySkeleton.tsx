import { LoadingState } from './LoadingState'
import { BlankEmailEntryFootprint } from './BlankEmailEntryFootprint'
import { IconUser } from '@/components/icons'

export function EmailEntrySkeleton({ isPro }: { isPro: boolean }) {
  return <LoadingState label="Загрузка входа">
    <div className="min-h-[100dvh] bg-background flex items-center justify-center px-4 py-12 lg:py-24">
      <div className="w-full max-w-sm">
        <div className="bg-card rounded-block shadow-sm p-8 border border-border">
          {isPro ? <div className="mb-6 text-center">
            <p className="text-sm font-semibold text-foreground mb-1">Регистрация специалиста</p>
            <p className="text-xs text-muted-foreground">Введите email — пришлём код. После входа заполните короткую заявку на профессиональный доступ</p>
          </div> : <p className="text-xs text-muted-foreground mb-6 text-center">Вход нужен, чтобы видеть историю заказов — оформить заказ можно и без него</p>}
          {import.meta.env.VITE_API_MODE === 'snapshot' ? <div className="text-center">
            <IconUser className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <h1 className="text-lg font-heading font-semibold text-foreground mb-2">Вход в аккаунт</h1>
            <p className="text-body-sm text-muted-foreground mb-6">Вход по email заработает после запуска магазина</p>
            <span className="inline-block px-6 py-3 bg-muted text-muted-foreground font-bold rounded-pill">В каталог</span>
          </div> : <BlankEmailEntryFootprint />}
        </div>
      </div>
    </div>
  </LoadingState>
}

export function StaffEntrySkeleton() {
  return <LoadingState label="Загрузка входа" className="container-app py-12 md:py-20">
    <div className="max-w-sm mx-auto">
      <h1 className="text-h2 font-heading font-bold mb-6">Вход для сотрудников</h1>
      <div className="flex flex-col gap-4">
        {['Логин', 'Пароль'].map(label => <div key={label}>
          <span className="block text-sm font-semibold text-foreground mb-2">{label}</span>
          <div className="w-full min-h-11 px-4 py-3 border border-border-strong rounded-block bg-muted"><span className="invisible">&nbsp;</span></div>
        </div>)}
        <div className="min-h-11 px-6 py-3 bg-muted text-muted-foreground font-heading font-bold rounded-pill text-center">Войти</div>
      </div>
      <p className="mt-6 text-body-sm text-muted-foreground">Нет логина? <span className="text-primary underline-offset-4">Войти по коду на email</span></p>
    </div>
  </LoadingState>
}
