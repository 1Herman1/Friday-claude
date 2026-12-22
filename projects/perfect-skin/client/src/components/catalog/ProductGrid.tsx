import './product-grid.css'
import { ProductCard } from './ProductCard'
import { LoadingState, ProductCardSkeleton } from '@/components/loading/LoadingState'
import { useDrawer } from '@/context/DrawerContext'
import type { ProductCard as ProductCardType } from '@/types/api'

interface ProductGridProps {
  products: ProductCardType[]
  onReset?: () => void
  loading?: boolean
  onAddToCart?: (productId: string) => void
}

export function ProductGrid({ products, onReset, loading, onAddToCart }: ProductGridProps) {
  const { openQuiz } = useDrawer()

  if (loading && products.length === 0) {
    return (
      <LoadingState label="Загрузка товаров"><div className="product-grid grid grid-cols-2 lg:grid-cols-3 gap-3 md:gap-6 lg:gap-2">
        {Array.from({ length: 6 }).map((_, i) => (
          <ProductCardSkeleton key={i} />
        ))}
      </div></LoadingState>
    )
  }

  if (products.length === 0) {
    return (
      <div className="col-span-full py-16 text-center">
        <h3 className="text-xl font-heading font-bold text-foreground mb-3">Подберём под вашу кожу</h3>
        <p className="text-muted-foreground mb-6">
          Под эти фильтры ничего не нашлось — ответьте на шесть вопросов, и мы
          соберём программу ухода под ваш тип кожи.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={openQuiz}
            className="ps-button inline-flex items-center justify-center min-h-11 px-6 py-3 rounded-pill bg-primary text-primary-foreground font-semibold hover:opacity-90 transition-opacity duration-200"
          >
            Подобрать уход
          </button>
          {onReset && (
            <button
              onClick={onReset}
              className="inline-flex items-center justify-center min-h-11 px-6 py-3 rounded-pill border border-border text-foreground font-semibold"
            >
              Сбросить фильтры
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="product-grid grid grid-cols-2 lg:grid-cols-3 gap-3 md:gap-6 lg:gap-2">
      {products.map((product, i) => (
        <ProductCard
          compact
          eager={i < 3}
          key={product.id}
          product={product}
          onAddToCart={onAddToCart}
        />
      ))}
    </div>
  )
}
