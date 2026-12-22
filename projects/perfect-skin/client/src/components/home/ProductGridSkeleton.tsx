import { LoadingState, ProductCardSkeleton } from '@/components/loading/LoadingState'

export function ProductGridSkeleton() {
  return <LoadingState label="Загрузка товаров"><div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-6">
    {Array.from({length:4}, (_,i)=><ProductCardSkeleton key={i} />)}
  </div></LoadingState>
}
