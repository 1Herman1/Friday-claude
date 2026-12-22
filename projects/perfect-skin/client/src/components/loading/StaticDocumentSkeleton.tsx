import { LoadingState, Skeleton } from './LoadingState'

type StaticDocumentKind = 'contacts' | 'offer' | 'privacy'

function TitleReservation({ title, className }: { title: string; className: string }) {
  return <div className={`relative ${className}`}>
    <span className="invisible">{title}</span>
    <Skeleton className="absolute inset-0" />
  </div>
}

export function StaticDocumentSkeleton({ kind }: { kind: StaticDocumentKind }) {
  if (kind === 'contacts') return <LoadingState label="Загрузка контактов" className="container-app py-12 md:py-20">
    <div data-static-loading={kind}>
      <TitleReservation title="Контакты" className="text-h3 md:text-h2 font-heading font-bold uppercase tracking-tight text-foreground mb-12 md:mb-16" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-12 md:mb-16">
        {[0, 1, 2].map(index => <div key={index} className="border border-border rounded-block bg-card p-8 md:p-10">
          <div className="flex items-start gap-4 mb-6">
            <Skeleton className="w-10 h-10 rounded-pill flex-shrink-0" />
            <div className="flex-1">
              <Skeleton className="h-[1lh] text-base mb-3 w-1/2" />
              <Skeleton className="h-[1lh] text-body w-full" />
              {index === 0 && <Skeleton className="mt-2 h-[2lh] text-body-sm w-2/3" />}
              {index === 2 && <Skeleton className="h-[1lh] text-body w-full" />}
            </div>
          </div>
        </div>)}
      </div>
      <div className="border-t border-border pt-12 md:pt-16 mb-12 md:mb-16">
        <div className="max-w-2xl">
          <Skeleton className="h-[1lh] text-h3 mb-4" />
          <Skeleton className="h-[2lh] text-body mb-6" />
          <Skeleton className="h-14 w-64 rounded-pill" />
        </div>
      </div>
      <div className="border-t border-border pt-12 md:pt-16 space-y-4">
        <Skeleton className="h-[3lh] text-body-sm max-w-prose" />
        <Skeleton className="h-[2lh] text-body-sm max-w-prose" />
      </div>
    </div>
  </LoadingState>

  const privacy = kind === 'privacy'
  return <LoadingState label="Загрузка документа" className="container-app py-12 md:py-16">
    <div data-static-loading={kind} className={privacy ? 'max-w-3xl' : 'max-w-prose mx-auto'}>
      {privacy && <div className="bg-muted rounded-block p-4 md:p-6 mb-8">
        <TitleReservation title="Проект документа. Требует утверждения владельцем магазина." className="text-foreground font-semibold" />
      </div>}
      <TitleReservation
        title={privacy ? 'Политика обработки персональных данных' : 'Публичная оферта'}
        className={privacy ? 'text-h2 font-heading font-bold text-foreground mb-4' : 'text-h3 md:text-h2 font-heading font-bold uppercase tracking-tight text-foreground mb-6'}
      />
      <Skeleton className={privacy ? 'h-[3lh] text-body leading-body mb-8' : 'h-[3lh] leading-relaxed mb-6'} />
      {privacy ? <Skeleton className="h-64 bg-card rounded-block border border-border-strong p-6 mb-10" />
        : <div className="bg-muted rounded-block p-4 mb-8 border border-border">
          <Skeleton className="h-[1lh] text-xs w-1/4 mb-3" />
          <div className="space-y-2 text-sm">{Array.from({ length: 8 }, (_, index) => <Skeleton key={index} className="h-[1lh] w-4/5" />)}</div>
        </div>}
      {Array.from({ length: privacy ? 9 : 8 }, (_, index) => <div key={index} className="mb-8">
        <Skeleton className={privacy ? 'h-[1lh] text-h3 mb-4 w-2/3' : 'h-[1lh] text-base mb-3 w-2/3'} />
        <Skeleton className="h-[4lh] leading-relaxed" />
      </div>)}
    </div>
  </LoadingState>
}
