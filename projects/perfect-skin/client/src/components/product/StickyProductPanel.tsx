import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useCart } from '@/context/CartContext'
import { useDrawer } from '@/context/DrawerContext'
import { useFavorites } from '@/context/FavoritesContext'
import { useAuth, isApprovedPro } from '@/context/AuthContext'
import { IconHeart, IconHeartSolid } from '../icons'
import { PriceTag } from './PriceTag'
import { purchaseEligibility } from './purchase-eligibility'
import type { ProductCardExtended } from '@/types/api'

interface StickyProductPanelProps {
  product: ProductCardExtended
  buttonRef: React.RefObject<HTMLDivElement>
  selectedVariantId?: string
}

export function StickyProductPanel({
  product,
  buttonRef,
  selectedVariantId,
}: StickyProductPanelProps) {
  const [isVisible, setIsVisible] = useState(false)
  const { addItem } = useCart()
  const { openCart } = useDrawer()
  const { isFavorite, toggle } = useFavorites()
  const { user } = useAuth()
  const [addingState, setAddingState] = useState<'idle' | 'loading' | 'success'>('idle')
  const [addError, setAddError] = useState<string | null>(null)

  const selectedVariant = selectedVariantId ? product?.variants?.find(v => v.id === selectedVariantId) : product?.variants?.[0]
  const isFav = isFavorite(product.slug)
  const { proOnly: isVariantProOnly, inStock: selectedInStock, priceAvailable, available } = purchaseEligibility(selectedVariant, isApprovedPro(user), product?.priceHidden)

  const handleAddToCart = async () => {
    if (!available || !selectedVariant || addingState === 'loading') return

    try {
      setAddError(null)
      setAddingState('loading')
      await addItem(selectedVariant.id, 1)
      setAddingState('success')
      openCart()

      setTimeout(() => {
        setAddingState('idle')
      }, 1500)
    } catch {
      setAddingState('idle')
      setAddError('Не удалось добавить товар. Попробуйте ещё раз.')
    }
  }

  useEffect(() => {
    // The primary product button stays available without a sticky duplicate.
    if (typeof IntersectionObserver !== 'function') return
    const observer = new IntersectionObserver(
      ([entry]) => {
        // Show sticky panel when button is NOT visible
        setIsVisible(!entry.isIntersecting)
      },
      { threshold: 0.1 }
    )

    if (buttonRef.current) {
      observer.observe(buttonRef.current)
    }

    return () => {
      observer.disconnect()
    }
  }, [buttonRef])

  if (!isVisible) return null

  return (
    <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-border p-4 shadow-lg z-40 animate-in slide-in-from-bottom-2 max-md:bottom-[calc(64px+env(safe-area-inset-bottom))] max-md:ios:bottom-[calc(env(safe-area-inset-bottom)+82px)] max-md:ios:inset-x-4 max-md:ios:rounded-block max-md:ios:border">
      <div className="container-app flex items-center justify-between gap-4">
        {/* Price */}
        <p className="font-semibold text-foreground whitespace-nowrap tabular-nums text-lg">
          {!priceAvailable && !isVariantProOnly && !selectedVariant?.priceHidden && !product.priceHidden ? <span className="text-sm text-muted-foreground">Нет доступной цены</span> : <PriceTag
            price={selectedVariant?.retailPrice ?? null}
            oldPrice={selectedVariant?.oldRetailPrice ?? null}
            hidden={!!(product.priceHidden || selectedVariant?.priceHidden || isVariantProOnly)}
            size="sm"
          />}
        </p>

        {/* Button + Favorite */}
        <div className="flex gap-2 flex-shrink-0">
          {isVariantProOnly ? (
            <Link
              to="/pro/register"
              className="ps-button px-6 py-2.5 bg-accent text-accent-foreground text-center font-semibold rounded-full hover:opacity-90 transition-opacity whitespace-nowrap min-h-11 flex items-center"
            >
              Специалистам
            </Link>
          ) : (
            <button
              onClick={handleAddToCart}
              disabled={!available || addingState === 'loading'}
              className="ps-button px-6 py-2.5 bg-primary text-primary-foreground font-semibold rounded-full hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed transition-opacity whitespace-nowrap min-h-11"
            >
              {addingState === 'success'
                ? 'Добавлено ✓'
                : addingState === 'loading'
                  ? 'Добавляю...'
                  : available
                    ? 'В корзину'
                    : selectedInStock ? 'Покупка недоступна' : 'Недоступно'}
            </button>
          )}

          <button
            onClick={() => toggle(product.slug)}
            aria-pressed={isFav}
            aria-label={isFav ? 'Убрать из избранного' : 'Добавить в избранное'}
            className="w-11 h-11 flex items-center justify-center hover:bg-muted rounded-full transition-colors duration-200 flex-shrink-0"
          >
            {isFav ? (
              <IconHeartSolid className="w-5 h-5 text-primary" />
            ) : (
              <IconHeart className="w-5 h-5 text-foreground" />
            )}
          </button>
        </div>
      </div>
      {addError && <p role="alert" className="container-app mt-2 text-sm text-destructive">{addError}</p>}
    </div>
  )
}
