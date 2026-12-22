import { LoadingState, Skeleton } from '@/components/loading/LoadingState'

export const ORDER_CONTAINER = 'container-app py-12 md:py-16'
export const ORDER_HEADER = 'flex items-start justify-between mb-8'
export const ORDER_TITLE = 'text-2xl font-heading font-bold text-foreground mb-2 uppercase tracking-tight'
export const ORDER_GRID = 'grid grid-cols-1 lg:grid-cols-3 gap-8'
export const ORDER_DETAILS = 'lg:col-span-2 space-y-8'
export const ORDER_PANEL = 'bg-card border border-border rounded-block p-6'

export function OrderSkeleton({ number }: { number?: string }) {
  return (
    <LoadingState label="Загрузка заказа">
      <div className={ORDER_CONTAINER}>
        <div className={ORDER_HEADER}>
          <div>
            <div className="relative">
              <h1 data-order-anchor="title" className={`${ORDER_TITLE} invisible`}>Заказ {number}</h1>
              <div className="absolute inset-0 flex items-center">
                <Skeleton className="h-5 w-full" />
              </div>
            </div>
            <div className="text-body-sm leading-body flex items-center h-[1lh]">
              <Skeleton className="h-4 w-[5.5rem]" />
            </div>
          </div>
          <Skeleton className="h-9 w-[5.75rem] rounded-pill shrink-0" />
        </div>
        <div className={ORDER_GRID}>
          <div className={ORDER_DETAILS}>
            <div data-order-anchor="products" className={ORDER_PANEL}>
              <Skeleton className="h-6 w-24 mb-4" />
              <div className="space-y-1 text-sm">
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-5 w-24" />
                <Skeleton className="h-5 w-16" />
              </div>
            </div>
            <div data-order-anchor="delivery" className={ORDER_PANEL}>
              <Skeleton className="h-6 w-28 mb-4" />
              <Skeleton className="h-[1lh] w-2/3 text-body leading-body" />
            </div>
            <div data-order-anchor="recipient" className={ORDER_PANEL}>
              <Skeleton className="h-6 w-32 mb-4" />
              <div className="space-y-2 text-body leading-body">
                <Skeleton className="h-[1lh] w-2/3" />
                <Skeleton className="h-[1lh] w-2/3" />
                <Skeleton className="h-[1lh] w-4/5" />
              </div>
            </div>
            {/* The desktop column can show optional details above the back link. */}
            <div data-order-anchor="comment" className={`${ORDER_PANEL} hidden lg:block`}>
              <div className="h-[1lh] text-lg mb-2 flex items-center">
                <Skeleton className="h-5 w-32" />
              </div>
              <div className="h-[1lh] text-body-sm leading-body flex items-center">
                <Skeleton className="h-4 w-2/3" />
              </div>
            </div>
          </div>
          <div className="lg:col-span-1">
            <div data-order-anchor="summary" className={`${ORDER_PANEL} sticky top-6`}>
              <Skeleton className="h-6 w-36 mb-4" />
              <div className="space-y-2 pb-4 border-b border-border text-body-sm">
                <Skeleton className="h-[1lh] w-full" />
                <Skeleton className="h-[1lh] w-3/4" />
                <Skeleton className="h-[1lh] w-full" />
              </div>
              <div className="mt-4 pt-4 text-lg">
                <Skeleton className="h-[1lh] w-full" />
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="container-app pb-12 flex justify-center">
        <div data-order-back><Skeleton className="h-12 w-40 rounded-pill" /></div>
      </div>
    </LoadingState>
  )
}
