import { LoadingState, Skeleton } from './LoadingState'
import { CatalogHeading } from '@/components/catalog/CatalogHeading'
import '@/components/catalog/catalog-composition.css'

export function CatalogIndexSkeleton() {
  return <LoadingState label="Загрузка каталога" className="container-app py-12 md:py-24 min-h-[100svh] catalog-index">
    <CatalogHeading mobileTitle="Каталог" />
    <div className="hidden lg:block"><div className="catalog-editorial">
      {[3,5,4,5,3,4,2,2,4,2,2,4,4].map((span,i)=><div key={i} className={`catalog-tile catalog-span-${span} ${i===0 ? 'catalog-all' : ''}`}>
        <div className="p-6 space-y-3"><Skeleton className="h-6 w-2/3" /><Skeleton className="h-4 w-1/3" /></div>
      </div>)}
    </div></div>
    <div className="lg:hidden space-y-8">
      <Skeleton className="min-h-[220px]" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {Array.from({length:11},(_,i)=><Skeleton key={i} className="min-h-[220px]" />)}
      </div>
    </div>
  </LoadingState>
}
