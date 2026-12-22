import { LoadingState, Skeleton } from './LoadingState'

export function ShopNotFoundSkeleton() {
  return <LoadingState label="Загрузка страницы" className="container-app py-12 md:py-24">
    <div className="max-w-prose pointer-events-none">
      <div data-not-found-anchor="code" className="relative text-4xl md:text-5xl font-heading font-bold mb-2 uppercase">
        <span className="invisible">404</span><Skeleton className="absolute inset-0" />
      </div>
      <div data-not-found-anchor="heading" className="relative text-2xl md:text-3xl font-heading font-bold mb-6 uppercase">
        <span className="invisible">Страница не найдена</span><Skeleton className="absolute inset-0" />
      </div>
      <p data-not-found-anchor="explanation" className="relative text-body font-sans leading-body mb-8">
        <span className="invisible">Возможно, она была удалена или адрес неправильный.</span><Skeleton className="absolute inset-0" />
      </p>
      <div className="flex flex-col sm:flex-row gap-3">
        <span data-not-found-anchor="home" className="inline-flex items-center justify-center px-6 py-3 rounded-pill bg-muted font-sans font-semibold">
          <span className="invisible">На главную</span>
        </span>
        <span data-not-found-anchor="catalog" className="inline-flex items-center justify-center px-6 py-3 rounded-pill border border-border bg-muted font-sans font-semibold">
          <span className="invisible">В каталог</span>
        </span>
      </div>
    </div>
  </LoadingState>
}
