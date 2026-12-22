import type { ReactNode } from 'react'

/** One announcement per region; decorative rectangles never enter the accessibility tree. */
export function LoadingState({ children, label = 'Загрузка…', className = '' }: { children: ReactNode; label?: string; className?: string }) {
  return <div aria-busy="true" data-loading-skeleton data-loading-label={label} className={className}>
    <span role="status" className="sr-only">{label}</span>
    <div aria-hidden="true">{children}</div>
  </div>
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`bg-muted rounded-media ${className}`} />
}

export function ProductCardSkeleton({aspectRatio = '3/4'}: {aspectRatio?: '3/4' | '4/5'}) {
  return <div className="bg-card rounded-block overflow-hidden">
    <Skeleton className={`w-full ${aspectRatio==='4/5' ? 'aspect-[4/5]' : 'aspect-[3/4]'}`} />
    <div className="p-3 md:p-5">
      <Skeleton className="h-4 w-1/2 mb-2" /><Skeleton className="h-12 mb-3" />
      <Skeleton className="h-7 w-1/3 mb-4" /><Skeleton className="h-12 rounded-pill" />
    </div>
  </div>
}

export function ProductDetailSkeleton() {
  return <LoadingState label="Загрузка товара" className="container-app py-12 md:py-24 min-h-screen">
    <Skeleton className="h-5 w-1/2 mb-2" />
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-6">
      <Skeleton className="aspect-square" />
      <div className="space-y-6"><Skeleton className="h-24" /><Skeleton className="h-6 w-1/2" />
        <Skeleton className="h-12 w-1/3" /><Skeleton className="h-12 rounded-pill" /><Skeleton className="h-24" /></div>
    </div>
  </LoadingState>
}

export function ArticleGridSkeleton() {
  return <LoadingState label="Загрузка публикаций"><div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 md:gap-6">
    {Array.from({length:3}, (_,i)=><div key={i} className="bg-card rounded-block grid grid-cols-[7rem_minmax(0,1fr)] items-center gap-4 p-3 md:flex md:flex-col md:items-stretch md:gap-0 md:overflow-hidden md:p-0">
      <Skeleton className="w-28 aspect-[3/2] md:w-full md:rounded-none" />
      <div className="md:p-5">
        <Skeleton className="h-[1lh] w-1/3 text-label" />
        <Skeleton className="mt-1 h-10 md:mt-2 md:h-[1lh] md:text-[1.0625rem] md:leading-[1.25]" />
        <Skeleton className="hidden md:block md:mt-2 h-[1lh] text-body-sm leading-body" />
      </div>
    </div>)}
  </div></LoadingState>
}

export function LoadError({ error, retry }: { error: Error | string; retry?: () => void }) {
  return <div role="alert" className="rounded-block border border-border bg-card p-6 text-foreground my-4">
    <p className="font-semibold">Не удалось загрузить</p>
    <p className="text-muted-foreground mt-2">{typeof error === 'string' ? error : error.message}</p>
    {retry && <button type="button" onClick={retry} className="mt-4 min-h-11 px-6 py-3 rounded-pill bg-primary text-primary-foreground font-semibold">Повторить</button>}
  </div>
}

export function RouteSkeleton() {
  return <LoadingState label="Загрузка страницы" className="container-app py-12 md:py-24 min-h-[65vh]">
    <Skeleton className="h-12 w-2/3 mb-8" /><Skeleton className="h-6 w-1/2 mb-8" />
    <div className="grid md:grid-cols-2 gap-6"><Skeleton className="aspect-square" /><Skeleton className="aspect-square" /></div>
  </LoadingState>
}

export function ReadSkeleton({ label, className = '' }: { label: string; className?: string }) {
  return <LoadingState label={label} className={className}>
    <div className="max-w-3xl space-y-4">
      <Skeleton className="h-8 w-2/5" />
      <Skeleton className="h-12" />
      <Skeleton className="h-12 w-4/5" />
    </div>
  </LoadingState>
}

export function PageReadError({ error, retry, className = '' }: { error: Error | string; retry: () => void; className?: string }) {
  return <div className={`container-app py-12${className ? ` ${className}` : ''}`}><LoadError error={error} retry={retry} /></div>
}
