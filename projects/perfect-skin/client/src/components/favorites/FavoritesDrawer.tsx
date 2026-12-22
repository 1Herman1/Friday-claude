import { useEffect, useRef, useState } from 'react'
import { cardImage } from '@/lib/product-image'
import { Link } from 'react-router-dom'
import { useFavorites } from '@/context/FavoritesContext'
import { useCart } from '@/context/CartContext'
import { useAuth, isApprovedPro } from '@/context/AuthContext'
import { hasAvailablePrice } from '@/components/catalog/product-price'
import { DrawerList, useDrawerEmpty } from '../cart/DrawerList'
import { PriceTag } from '@/components/product/PriceTag'
import { ApiError, fetchApi } from '@/lib/api'
import { IconHeartSolid, IconHeart } from '../icons'
import { useViewerReadScope } from '@/hooks/useViewerReadScope'
import { readRequest } from '@/hooks/read-request'
import { LoadError, LoadingState, Skeleton } from '@/components/loading/LoadingState'
import SideDrawer from '../cart/SideDrawer'
import type { ProductCardExtended } from '@/types/api'

type Props = {
  open: boolean
  onClose: () => void
}

export default function FavoritesDrawer(props: Props) {
  const { viewerKey, sessionError, retrySession } = useViewerReadScope()
  if (!viewerKey) {
    return <SideDrawer open={props.open} onClose={props.onClose} title="Избранное">
      <div className="p-4">
        {sessionError ? <LoadError error={sessionError} retry={retrySession} /> :
          <LoadingState label="Проверка сессии"><Skeleton className="h-24 w-full" /></LoadingState>}
      </div>
    </SideDrawer>
  }
  return <ViewerFavoritesDrawer key={viewerKey} {...props} />
}

function ViewerFavoritesDrawer({ open, onClose }: Props) {
  const { slugs, remove, rename, clear, count, error: storageError, readStatus, refreshStorage } = useFavorites()
  const { addItem } = useCart()
  const { user } = useAuth()
  const purchaseVariant = (product: ProductCardExtended) => product.variants.find(variant =>
    !variant.priceHidden && (!variant.isProfessional || isApprovedPro(user)) &&
    variant.stock > 0 && hasAvailablePrice(variant.retailPrice),
  )

  const [products, setProducts] = useState<Map<string, ProductCardExtended>>(new Map())
  const [loading, setLoading] = useState(() => open && slugs.size > 0)
  const [error, setError] = useState<string | null>(null)
  const [revision, setRevision] = useState(0)
  const retry = () => setRevision(value => value + 1)
  const pendingRef = useRef(new Set<string>())
  const [pendingSlugs, setPendingSlugs] = useState<Set<string>>(new Set())
  const [addedSlugs, setAddedSlugs] = useState<Set<string>>(new Set())
  const cacheRef = useRef<Map<string, ProductCardExtended>>(new Map())
  const empty = useDrawerEmpty(products.size)

  // Загружаем товары батчами при открытии и смене favorite list
  useEffect(() => {
    if (!open) return
    if (slugs.size === 0) {
      setProducts(new Map())
      setLoading(false)
      setError(null)
      return
    }
    let active = true
    const controllers = new Set<AbortController>()
    setLoading(true)
    setError(null)

    const load = async () => {
      const cache = cacheRef.current
      const toLoad = [...slugs].filter(slug => !cache.has(slug))
      let firstError: string | null = null
      const missing: string[] = []
      const aliases: Array<[string, string]> = []
      for (let offset = 0; offset < toLoad.length; offset += 6) {
        const batch = toLoad.slice(offset, offset + 6)
        const results = await Promise.allSettled(batch.map(async slug => {
          const controller = new AbortController()
          controllers.add(controller)
          try {
            return await readRequest(signal => fetchApi<ProductCardExtended>(
              `/api/v1/products/${encodeURIComponent(slug)}`, { signal },
            ), controller)
          } finally {
            controllers.delete(controller)
          }
        }))
        if (!active) return
        results.forEach((result, index) => {
          const slug = batch[index]
          if (result.status === 'fulfilled') {
            cache.set(slug, result.value)
            if (result.value.slug !== slug) {
              cache.set(result.value.slug, result.value)
              aliases.push([slug, result.value.slug])
            }
          } else if (result.reason instanceof ApiError && result.reason.status === 404) {
            missing.push(slug)
          } else {
            firstError ??= result.reason instanceof Error ? result.reason.message : 'Не удалось загрузить избранное'
          }
        })
      }

      const ordered = new Map<string, ProductCardExtended>()
      for (const slug of slugs) {
        const product = cache.get(slug)
        if (product) ordered.set(slug, product)
      }
      setProducts(ordered)
      setError(firstError)
      setLoading(false)
      missing.forEach(remove)
      aliases.forEach(([previous, next]) => rename(previous, next))
    }
    void load()
    return () => {
      active = false
      controllers.forEach(controller => controller.abort())
    }
  }, [open, slugs, remove, rename, revision])

  const handleRemove = (slug: string) => {
    remove(slug)
  }

  const handleClearAll = () => {
    clear()
  }

  const handleAddToCart = async (slug: string) => {
    const product = products.get(slug)
    const variant = product && purchaseVariant(product)
    if (pendingRef.current.has(slug) || readStatus !== 'ready' || !product || !product.inStock || product.priceHidden || !variant) return
    pendingRef.current.add(slug)
    setPendingSlugs(new Set(pendingRef.current))

    try {
      setError(null)
      await addItem(variant.id, 1)
      setAddedSlugs(prev => new Set([...prev, slug]))
      setTimeout(() => {
        setAddedSlugs(prev => {
          const next = new Set(prev)
          next.delete(slug)
          return next
        })
      }, 1500)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Не удалось добавить товар. Попробуйте ещё раз.')
    } finally {
      pendingRef.current.delete(slug)
      setPendingSlugs(new Set(pendingRef.current))
    }
  }

  const storageAlert = storageError && <div className="px-4">
    <LoadError error={storageError} retry={refreshStorage} />
    <p className="text-sm text-muted-foreground mb-4">«Повторить» перечитает сохранённый список, но не повторит изменение. Чтобы сохранить товар, снова нажмите на его сердечко.</p>
  </div>

  if (readStatus === 'unknown') return (
    <SideDrawer open={open} onClose={onClose} title="Избранное">
      <div className="p-4"><LoadError error={storageError ?? 'Не удалось прочитать избранное'} retry={refreshStorage} /></div>
    </SideDrawer>
  )

  // Пустое состояние
  if (!storageError && !error && !loading && empty) {
    return (
      <SideDrawer open={open} onClose={onClose} title="Избранное">
        <div className="flex flex-col items-center justify-center gap-4 py-12 px-4">
          <IconHeart className="w-12 h-12 text-muted-foreground" />
          <div className="text-center">
            <p className="font-heading font-bold text-foreground mb-1">Здесь пока пусто</p>
            <p className="text-sm text-muted-foreground">Нажмите на сердечко у товара — он сохранится здесь</p>
          </div>
          <Link
            to="/catalog/all"
            onClick={onClose}
            className="ps-button px-6 py-3 bg-primary text-primary-foreground font-semibold rounded-pill hover:opacity-90 transition-opacity duration-200 min-h-11"
          >
            В каталог
          </Link>
        </div>
      </SideDrawer>
    )
  }

  // Скелет загрузки
  if (loading && products.size === 0) {
    return (
      <SideDrawer open={open} onClose={onClose} title="Избранное">
        {storageAlert}
        <LoadingState label="Загрузка избранного" className="p-4">
          <div className="space-y-4">
            {Array.from({ length: Math.min(count, 3) }, (_, index) => (
              <Skeleton key={index} className="h-24 w-full" />
            ))}
          </div>
        </LoadingState>
      </SideDrawer>
    )
  }

  // Список товаров
  const productList = (
    <DrawerList items={Array.from(products, ([storedSlug, product]) => ({ storedSlug, product }))} itemKey={entry => entry.storedSlug}>
      {({ storedSlug, product }) => {
        const variant = purchaseVariant(product)
        const isAdded = addedSlugs.has(storedSlug)

        return (
          <div className="flex gap-3">
            {/* Image */}
            <Link
              to={`/product/${product.slug}`}
              onClick={onClose}
              className="flex-shrink-0 w-16 h-16 rounded-media bg-muted flex items-center justify-center overflow-hidden"
            >
              {product.image ? (
                <img
                  src={cardImage(product) ?? ''}
                  alt={product.name}
                  className="max-h-full max-w-full object-contain"
                  onError={(e) => {
                    // Fallback на product.image если optimized недоступна
                    const img = e.target as HTMLImageElement
                    if (product.image && img.src !== product.image) {
                      img.src = product.image
                    }
                  }}
                />
              ) : (
                <div className="text-muted-foreground text-xs">Нет фото</div>
              )}
            </Link>

            {/* Info */}
            <div className="flex-1 min-w-0">
              <Link
                to={`/product/${product.slug}`}
                onClick={onClose}
                className="block text-sm font-semibold text-foreground leading-snug line-clamp-2 hover:text-primary transition-colors"
              >
                {product.name}
              </Link>

              {/* Volume */}
              {variant?.volumeLabel && (
                <p className="text-xs text-muted-foreground mt-1">{variant?.volumeLabel}</p>
              )}

              {/* Price */}
              <div className="mt-2">
                <PriceTag
                  price={variant?.retailPrice ?? null}
                  oldPrice={variant?.oldRetailPrice}
                  hidden={product.priceHidden || variant?.priceHidden}
                  size="sm"
                />
              </div>
            </div>

            {/* Actions */}
            <div className="flex flex-col gap-2 flex-shrink-0">
              {/* Add to Cart */}
              <button
                type="button"
                onClick={() => handleAddToCart(storedSlug)}
                disabled={pendingSlugs.has(storedSlug) || readStatus !== 'ready' || !product.inStock || product.priceHidden || !variant}
                aria-busy={pendingSlugs.has(storedSlug) || undefined}
                className={`ps-button h-9 px-3 rounded-pill text-xs font-bold transition-colors duration-200 min-h-11 ${
                  isAdded
                    ? 'bg-white border border-border text-foreground'
                    : product.inStock
                      ? 'bg-primary text-primary-foreground hover:opacity-90'
                      : 'opacity-50 cursor-not-allowed bg-primary text-primary-foreground'
                }`}
              >
                {pendingSlugs.has(storedSlug) ? 'Добавляем…' : isAdded ? 'Добавлено ✓' : product.inStock ? 'В корзину' : 'Нет в наличии'}
              </button>

              {/* Remove */}
              <button
                type="button"
                onClick={() => handleRemove(storedSlug)}
                aria-label="Убрать из избранного"
                className="w-11 h-11 flex items-center justify-center hover:bg-muted rounded-pill transition-colors duration-200"
              >
                <IconHeartSolid className="w-5 h-5 text-primary" />
              </button>
            </div>
          </div>
        )
      }}
    </DrawerList>
  )

  // Footer с "Очистить всё"
  const footerContent = count > 0 ? (
    <button
      type="button"
      onClick={handleClearAll}
      className="w-full py-3 px-6 border border-border text-foreground font-semibold rounded-pill hover:bg-muted transition-colors duration-200"
    >
      Очистить всё
    </button>
  ) : null

  const titleSuffix = count > 0 ? <span className="text-base font-normal text-muted-foreground">({count})</span> : null

  return (
    <SideDrawer
      open={open}
      onClose={onClose}
      title="Избранное"
      titleSuffix={titleSuffix}
      footer={footerContent}
    >
      {storageAlert}
      {error && <div className="px-4"><LoadError error={error} retry={retry} /></div>}
      {productList}
    </SideDrawer>
  )
}
