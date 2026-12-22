import './catalog-composition.css'
import './product-card-preview.css'
import { resolveProductPhotos } from '@/lib/product-angles'
import { LoadingImage } from '@/components/loading/LoadingImage'
import { useState } from 'react'
import { isUploadedImage } from '@/lib/product-image'
import { ApiError } from '@/lib/api'
import { Link } from 'react-router-dom'
import { useCart } from '@/context/CartContext'
import { useDrawer } from '@/context/DrawerContext'
import { useFavorites } from '@/context/FavoritesContext'
import { useAuth, isApprovedPro } from '@/context/AuthContext'
import { IconHeart, IconHeartSolid } from '../icons'
import { PriceTag } from '@/components/product/PriceTag'
import { NoImage } from './NoImage'
import { hasAvailablePrice } from './product-price'
import type { ProductCard as ProductCardType } from '@/types/api'

interface ProductCardProps {
  product: ProductCardType
  onAddToCart?: (productId: string) => void
  // Первые карточки над фолдом — часть LCP, им eager + high priority.
  eager?: boolean
  // Aspect ratio для фото (по умолчанию 3/4, для related используем 4/5)
  aspectRatio?: '3/4' | '4/5'
  compact?: boolean
  // Opt-in local review only; default catalog imagery remains unchanged.
  previewImages?: readonly string[]
}

function PreviewAlternate({ src }: { src: string }) {
  const [failed, setFailed] = useState(false)
  if (failed) return null
  return <img src={src} alt="" aria-hidden="true" className="product-card-preview__secondary" onError={() => setFailed(true)} />
}

export function ProductCard({ product, onAddToCart, eager, aspectRatio = '3/4', compact = false, previewImages }: ProductCardProps) {
  const importedPhotos = resolveProductPhotos(product)
  const cardPhotos = previewImages ?? (importedPhotos.length === 4 ? importedPhotos : [])
  const previewPrimary = cardPhotos[0]
  const previewSecondary = cardPhotos.find(src => src && src !== previewPrimary)
  const { addItem } = useCart()
  const { openCart } = useDrawer()
  const { isFavorite, toggle } = useFavorites()
  const { user } = useAuth()
  const [addingState, setAddingState] = useState<'idle' | 'loading' | 'success'>('idle')
  const [addError, setAddError] = useState<string | null>(null)

  const isFav = isFavorite(product.slug)
  const isProProduct = product.isProfessional && !isApprovedPro(user)
  const variants = product.variants.filter(variant =>
    !variant.priceHidden && (!variant.isProfessional || isApprovedPro(user))
  )
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selected = variants.find(variant => variant.id === selectedId)
    ?? variants.find(variant => variant.stock > 0 && hasAvailablePrice(variant.retailPrice))
    ?? variants[0]
  const priceAvailable = hasAvailablePrice(selected?.retailPrice)
  const available = !product.priceHidden && !!selected && selected.stock > 0 && priceAvailable

  const handleToggleFavorite = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    toggle(product.slug)
  }

  const handleAddToCart = async () => {
    if (!available || !selected || addingState === 'loading') return

    try {
      setAddError(null)
      setAddingState('loading')
      await addItem(selected.id, 1)
      onAddToCart?.(product.id)
      setAddingState('success')
      openCart()

      // Показываем "Добавлено ✓" на 1.5 секунды
      setTimeout(() => {
        setAddingState('idle')
      }, 1500)
    } catch (error) {
      setAddingState('idle')
      setAddError(error instanceof ApiError ? error.message : 'Не удалось добавить товар. Попробуйте ещё раз.')
    }

  }

  return (
    <div className={`catalog-card ${compact ? 'product-card-compact' : ''} bg-card rounded-block overflow-hidden flex flex-col h-full`}>
      {/* Image */}
      <div className="product-card-media relative">
        <Link to={`/product/${product.slug}`} aria-label={product.name} className={`block overflow-hidden bg-card ${previewPrimary ? 'product-card-preview' : ''}`}>
          {previewPrimary ? (
            <>
              <img src={previewPrimary} alt={product.name} className={`w-full object-contain rounded-media ${aspectRatio === '4/5' ? 'aspect-[4/5]' : 'aspect-[3/4]'}`} />
              {previewSecondary && (
                <PreviewAlternate key={JSON.stringify([product.id, product.slug, previewPrimary, previewSecondary])} src={previewSecondary} />
              )}
            </>
          ) : product.image ? (
            <LoadingImage sources={!isUploadedImage(product.image) && (
                <source
                  type="image/webp"
                  srcSet={`/products-optimized/${product.slug}/card.webp 1x, /products-optimized/${product.slug}/card@2x.webp 2x`}
                />
              )}
                src={product.image}
                alt={product.name}
                loading={eager ? 'eager' : 'lazy'}
                {...{ fetchpriority: eager ? 'high' : undefined }}
                decoding="async"
                className={`w-full object-contain rounded-media ${
                  aspectRatio === '4/5' ? 'aspect-[4/5]' : 'aspect-[3/4]'
                }`}
              />

          ) : (
            <NoImage aspectRatio={aspectRatio === '4/5' ? 'aspect-[4/5]' : 'aspect-[3/4]'} />
          )}
        </Link>

        {/* Pro Badge */}
        {isProProduct && (
          <div className="absolute bottom-2 left-2 bg-accent px-3 py-1 rounded-pill">
            <span className="text-xs font-semibold text-accent-foreground">Для специалистов</span>
          </div>
        )}

        {/* Favorite Button */}
        <button
          onClick={handleToggleFavorite}
          aria-pressed={isFav}
          aria-label={isFav ? 'Убрать из избранного' : 'Добавить в избранное'}
          className="absolute top-2 right-2 w-11 h-11 bg-card/90 rounded-pill flex items-center justify-center hover:bg-card transition-colors duration-200"
        >
          {isFav ? (
            <IconHeartSolid className="w-5 h-5 text-primary" />
          ) : (
            <IconHeart className="w-5 h-5 text-foreground" />
          )}
        </button>
      </div>

      {/* Content */}
      <div className="product-card-copy p-3 md:p-5 flex flex-col flex-1">
        {/* Brand and Line */}
        {(product.brand || product.line) && (
          <div className="text-xs text-muted-foreground mb-2 truncate">
            {product.brand?.name && <span>{product.brand.name}</span>}
            {product.brand?.name && product.line?.name && <span> • </span>}
            {product.line?.name && <span>{product.line.name}</span>}
          </div>
        )}

        {/* Name */}
        <Link
          to={`/product/${product.slug}`}
          className="product-card-title block text-body font-sans font-bold text-foreground mb-3 hover:text-primary transition-colors line-clamp-2 h-[3rem] min-w-0 hyphens-auto"
        >
          {product.name}
        </Link>

        {compact && variants.length === 1 && selected?.volumeLabel && (
          <span className="catalog-volume text-xs text-muted-foreground mb-2">{selected.volumeLabel}</span>
        )}
        {variants.length > 1 && (
          <div role="group" aria-label="Вариант товара" className="catalog-variants flex flex-wrap gap-1 mb-3">
            {variants.map(variant => (
              <button key={variant.id} type="button" aria-pressed={selected?.id === variant.id}
                disabled={addingState === 'loading'}
                onClick={() => { setSelectedId(variant.id); setAddingState('idle'); setAddError(null) }}
                className="ps-button ps-button--outline min-h-11 px-3 rounded-pill border border-border text-xs font-semibold transition-colors duration-200 aria-pressed:bg-primary aria-pressed:text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
                {variant.volumeLabel}
              </button>
            ))}
          </div>
        )}

        {/* Price and Button */}
        <div className="product-card-purchase mt-auto">
          {/* Price */}
          <div className="mb-4">
            {!product.priceHidden && !isProProduct && !priceAvailable ? (
              <span className="text-body text-muted-foreground">Нет доступной цены</span>
            ) : (
              <PriceTag
                price={selected?.retailPrice ?? null}
                oldPrice={selected?.oldRetailPrice}
                hidden={product.priceHidden}
                size="lg"
              />
            )}
          </div>

          {/* Button or Pro Link */}
          {isProProduct ? (
            <Link
              to="/pro"
              className="ps-button w-full py-3 px-3 md:px-6 whitespace-nowrap bg-accent text-accent-foreground text-center font-sans font-semibold rounded-pill hover:opacity-90 transition-opacity duration-200 min-h-11 flex items-center justify-center"
            >
              Для специалистов
            </Link>
          ) : (
            <button
              onClick={handleAddToCart}
              disabled={!available || addingState === 'loading'}
              className="ps-button w-full py-3 px-3 md:px-6 whitespace-nowrap bg-primary text-primary-foreground font-sans font-semibold rounded-pill hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed transition-opacity duration-200 min-h-11"
            >
              {addingState === 'success'
                ? 'Добавлено ✓'
                : addingState === 'loading'
                  ? 'Добавляю...'
                  : available
                    ? 'В корзину'
                    : selected && selected.stock > 0 && !priceAvailable && !product.priceHidden
                      ? 'Покупка недоступна'
                      : 'Нет в наличии'}
            </button>
          )}
          {addError && <p role="alert" className="mt-2 text-sm text-destructive">{addError}</p>}
        </div>
      </div>
    </div>
  )
}
