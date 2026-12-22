import { useMemo } from 'react'
import { useCatalogList } from '@/hooks/useCatalogList'
import { ProductCard } from '@/components/catalog/ProductCard'
import { LoadingState, ProductCardSkeleton, LoadError } from '@/components/loading/LoadingState'

interface RelatedProductsProps { categorySlug: string | undefined; currentProductSlug: string }

export function RelatedProducts({categorySlug,currentProductSlug}: RelatedProductsProps) {
  const filters=useMemo(()=>({category:categorySlug,limit:3,offset:0}),[categorySlug])
  const {data,loading,error,retry}=useCatalogList(filters)
  if(!categorySlug) return null
  const products=data?.items.filter(p=>p.slug!==currentProductSlug).slice(0,3) ?? []
  if(!loading && !error && products.length===0) return null
  return <section className="mt-12 pt-12 border-t border-border" aria-busy={loading}>
    <h2 className="text-2xl font-heading font-bold text-foreground mb-6">Другие товары раздела</h2>
    {error && <LoadError error={error} retry={retry} />}
    {loading && !data ? <LoadingState label="Загрузка похожих товаров"><div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {Array.from({length:3},(_,i)=><ProductCardSkeleton key={i} aspectRatio="4/5" />)}
    </div></LoadingState> : <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {products.map(product=><ProductCard key={product.id} product={product} aspectRatio="4/5" />)}
    </div>}
  </section>
}
