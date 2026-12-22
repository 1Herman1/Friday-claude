import { useEffect, useState, useRef } from 'react'
import { cardImage } from '@/lib/product-image'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { IconSearch, IconClose } from '@/components/icons'
import { useProductSearch } from '@/hooks/useProductSearch'
import { useDrawer } from '@/context/DrawerContext'
import { lockBodyScroll, unlockBodyScroll } from '@/lib/scroll-lock'
import { PriceTag } from '@/components/product/PriceTag'
import { LoadingState, LoadError, Skeleton } from '@/components/loading/LoadingState'
import { usedKeyboard } from '@/lib/input-modality'

interface SearchModalProps {
  open: boolean
  onClose: () => void
  triggerRef?: React.RefObject<HTMLElement>
}

export function SearchModal({ open, onClose, triggerRef }: SearchModalProps) {
  const navigate = useNavigate()
  const { query, setQuery, results, total, popular, isLoading, error, showEmpty, retry, clear } = useProductSearch(open)
  const [selectedIndex, setSelectedIndex] = useState(-1)
  const [isVisible, setIsVisible] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const openerRef = useRef<HTMLElement | null>(null)
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const generation = useRef(0)
  const scrollLocked = useRef(false)
  const { openQuiz } = useDrawer()

  useEffect(() => {
    if (!open) return
    const currentGeneration = ++generation.current
    openerRef.current = triggerRef ? triggerRef.current : document.activeElement as HTMLElement | null
    setIsVisible(true)
    lockBodyScroll()
    scrollLocked.current = true
    // Фокус на инпут после анимации
    const focusTimer = setTimeout(() => {
      if (generation.current === currentGeneration && closeTimer.current === null) inputRef.current?.focus()
    }, 0)
    return () => {
      generation.current++
      clearTimeout(focusTimer)
      if (closeTimer.current !== null) clearTimeout(closeTimer.current)
      closeTimer.current = null
      if (scrollLocked.current) unlockBodyScroll()
      scrollLocked.current = false
    }
  }, [open, triggerRef])

  // Закрытие по Escape
  useEffect(() => {
    if (!open) return

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose()
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        setSelectedIndex((prev) =>
          prev < (results.length > 0 ? results.length : popular.length) - 1
            ? prev + 1
            : prev
        )
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setSelectedIndex((prev) => (prev > 0 ? prev - 1 : -1))
      } else if (e.key === 'Enter') {
        e.preventDefault()
        if (selectedIndex >= 0) {
          const items = query.trim() ? results : popular
          const product = items[selectedIndex]
          if (product) {
            handleClose()
            navigate(`/product/${product.slug}`)
          }
        } else if (query.trim()) {
          handleViewAll()
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, query, results, popular, selectedIndex, navigate])

  const handleClose = () => {
    if (closeTimer.current !== null) return
    const currentGeneration = generation.current
    setIsVisible(false)
    if (scrollLocked.current) unlockBodyScroll()
    scrollLocked.current = false
    closeTimer.current = setTimeout(() => {
      if (generation.current !== currentGeneration) return
      onClose()
      clear()
      setSelectedIndex(-1)
      // Фокус возвращаем на кнопку поиска только для клавиатуры; после пальца — снимаем,
      // иначе на телефоне кнопка остаётся подсвеченной
      if (usedKeyboard()) {
        const opener = openerRef.current
        if (opener instanceof HTMLElement && opener !== document.body && opener !== document.documentElement
          && opener.isConnected && opener.getClientRects().length > 0
          && !opener.closest('[hidden], [inert], [aria-hidden="true"]')
          && getComputedStyle(opener).visibility === 'visible') opener.focus()
      } else (document.activeElement as HTMLElement | null)?.blur()
    }, 150)
  }

  const handleViewAll = () => {
    handleClose()
    navigate(`/catalog/all?q=${encodeURIComponent(query.trim())}`)
  }

  const handleProductClick = (slug: string) => {
    handleClose()
    navigate(`/product/${slug}`)
  }

  const handleQuiz = () => {
    handleClose()
    openQuiz()
  }

  const items = query.trim() ? results : popular

  // Закрытое окно не монтируем вовсе: раньше его панель оставалась в DOM с
  // opacity-0 и pointer-events-auto — невидимая, но кликабельная, ровно на
  // высоте меню хедера, и перехватывала клики по пунктам навигации. На время
  // затухания при закрытии `open` ещё true, так что анимация сохраняется.
  if (!open) return null

  return createPortal(
    <>
      {/* Backdrop */}
      {open && (
        <div
          className={`fixed inset-0 bg-foreground/40 backdrop-blur-[2px] z-40 transition-opacity duration-150 ${
            isVisible ? 'opacity-100' : 'opacity-0'
          }`}
          onClick={handleClose}
          aria-hidden="true"
        />
      )}

      {/* Modal */}
      <div
        className={`fixed inset-0 z-50 flex items-start justify-center pt-[calc(var(--header-h,72px)+12px)] md:pt-24 px-4 pointer-events-none transition-opacity duration-150 ${
          isVisible ? 'opacity-100' : 'opacity-0'
        }`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="search-title"
      >
        <div
          className="pointer-events-auto w-full max-w-xl bg-background rounded-block shadow-lg overflow-hidden flex flex-col max-h-[calc(100dvh-var(--header-h,72px)-24px)] md:max-h-[80vh]"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Search Input */}
          <div className="flex items-center gap-2 px-4 py-3 border-b border-border">
            <IconSearch className="w-5 h-5 text-muted-foreground flex-shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setSelectedIndex(-1)
              }}
              placeholder="Название, бренд или задача…"
              className="flex-1 bg-transparent text-foreground placeholder:text-muted-foreground focus:outline-none text-base"
              autoComplete="off"
              aria-label="Поиск товаров"
            />
            {query ? (
              <button
                onClick={clear}
                className="w-11 h-11 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors flex-shrink-0"
                aria-label="Очистить поиск"
              >
                <IconClose className="w-5 h-5" />
              </button>
            ) : (
              <button
                onClick={handleClose}
                className="w-11 h-11 -mr-2 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors flex-shrink-0 font-sans text-body-sm"
                aria-label="Закрыть поиск"
              >
                <IconClose className="w-5 h-5" />
              </button>
            )}
          </div>

          {/* Content */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
            {/* Empty State */}
            {showEmpty && (
              <div className="px-4 py-8 text-center">
                <p className="text-sm text-muted-foreground mb-4">Ничего не нашлось</p>
                <button
                  onClick={handleQuiz}
                  className="ps-button ps-button--outline text-sm font-semibold text-primary hover:text-primary/80 transition-colors"
                >
                  Подобрать уход
                </button>
              </div>
            )}

            {isLoading && <LoadingState label="Поиск товаров" className="px-4 py-3">
              <Skeleton className="h-12 w-full" />
            </LoadingState>}
            {error && <div className="px-4"><LoadError error={error} retry={retry} /></div>}

            {/* Results or Popular */}
            {items.length > 0 && !query.trim() && (
              <p className="px-4 pt-3 pb-1 text-label uppercase tracking-wide font-semibold text-muted-foreground">
                Популярное
              </p>
            )}
            {items.length > 0 && (
              <div className="divide-y divide-border">
                {items.map((product, index) => (
                  <button
                    key={product.id}
                    onClick={() => handleProductClick(product.slug)}
                    className={`w-full px-4 py-3 flex items-center gap-3 hover:bg-muted transition-colors text-left ${
                      selectedIndex === index ? 'bg-muted' : ''
                    }`}
                    onMouseEnter={() => setSelectedIndex(index)}
                  >
                    {/* Product Image */}
                    <div className="w-12 h-12 flex-shrink-0 rounded-media bg-muted overflow-hidden">
                      <img
                        src={
cardImage(product) ?? ''
                        }
                        alt={product.name}
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          if (product.image) {
                            ;(e.target as HTMLImageElement).src = product.image
                          }
                        }}
                      />
                    </div>

                    {/* Product Info */}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-foreground line-clamp-2">
                        {product.name}
                      </p>
                      {product.brand && (
                        <p className="text-xs text-muted-foreground truncate">
                          {product.brand.name}
                        </p>
                      )}
                      <p className="text-xs font-semibold mt-1">
                        <PriceTag
                          price={product.minPrice}
                          oldPrice={product.oldPrice}
                          hidden={product.priceHidden}
                          size="sm"
                        />
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {/* View All Button */}
            {query.trim() && results.length > 0 && (
              <div className="px-4 py-3 border-t border-border">
                <button
                  onClick={handleViewAll}
                  className="w-full py-2 text-sm font-semibold text-primary hover:text-primary/80 transition-colors"
                >
                  Все результаты ({total})
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </>,
    document.body
  )
}
