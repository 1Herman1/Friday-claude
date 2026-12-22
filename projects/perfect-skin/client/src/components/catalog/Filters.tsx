import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { z } from 'zod'
import type { Facets, FacetGroup } from '@/types/api'
import type { CatalogFilters } from '@/hooks/useCatalogList'
import { formatPrice } from '@/lib/format'
import { LoadError, LoadingState, Skeleton } from '@/components/loading/LoadingState'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { useDialog } from '@/hooks/useDialog'

interface FiltersProps {
  facets: Facets | null
  loading?: boolean
  error?: Error | null
  retry?: () => void
  selectedFilters: {
    category?: string
    brand?: string[]
    line?: string[]
    need?: string[]
    skin?: string[]
    active?: string[]
    minPrice?: number
    maxPrice?: number
    pro?: boolean
  }
  onFilterChange: (filters: CatalogFilters) => void
  showCategories?: boolean
}

function FacetCheckboxGroup({
  label,
  facets,
  selectedValues,
  onSelect,
  disabled,
}: {
  label: string
  facets: FacetGroup[]
  selectedValues: string[]
  onSelect: (values: string[]) => void
  disabled?: boolean
}) {
  const [expanded, setExpanded] = useState(facets.length <= 6)
  const orderedFacets = [...facets.filter(facet => selectedValues.includes(facet.value)), ...facets.filter(facet => !selectedValues.includes(facet.value))]
  const displayedFacets = expanded ? orderedFacets : orderedFacets.slice(0, 5)
  const hasMore = facets.length > 6

  return (
    <div className="border-b border-border py-1 last:border-b-0">
      <h3 className="font-sans font-bold text-foreground text-sm mb-3">{label}</h3>
      <div className="space-y-2">
        {displayedFacets.map(facet => (
          <label
            key={facet.value}
            className="flex items-center gap-3 cursor-pointer min-h-11"
          >
            <input
              type="checkbox"
              checked={selectedValues.includes(facet.value)}
              onChange={e => {
                const newValues = e.target.checked
                  ? [...selectedValues, facet.value]
                  : selectedValues.filter(v => v !== facet.value)
                onSelect(newValues)
              }}
              disabled={(facet.count === 0 && !selectedValues.includes(facet.value)) || disabled}
              className="w-5 h-5 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 accent-primary"
            />
            <span className={`text-sm ${facet.count === 0 ? 'text-muted-foreground' : 'text-foreground'}`}>
              {facet.label}
            </span>
            <span className="ml-auto text-xs text-muted-foreground">({facet.count})</span>
          </label>
        ))}
      </div>
      {hasMore && (
        <button
          onClick={() => setExpanded(!expanded)}
          className="mt-2 w-full text-primary text-sm font-semibold hover:text-primary/80 transition-colors min-h-11 flex items-center justify-center"
        >
          {expanded ? `Скрыть (${facets.length - 5})` : `Ещё ${facets.length - 5}`}
        </button>
      )}
    </div>
  )
}

export function Filters({
  facets,
  loading,
  error,
  retry,
  selectedFilters,
  onFilterChange,
  showCategories = false,
}: FiltersProps) {
  const [minPrice, setMinPrice] = useState(() => selectedFilters.minPrice === undefined ? '' : String(selectedFilters.minPrice / 100))
  const [maxPrice, setMaxPrice] = useState(() => selectedFilters.maxPrice === undefined ? '' : String(selectedFilters.maxPrice / 100))
  useEffect(() => {
    setMinPrice(selectedFilters.minPrice === undefined ? '' : String(selectedFilters.minPrice / 100))
    setMaxPrice(selectedFilters.maxPrice === undefined ? '' : String(selectedFilters.maxPrice / 100))
  }, [selectedFilters.minPrice, selectedFilters.maxPrice])
  const [isOpen, setIsOpen] = useState(false)
  const isDesktop = useMediaQuery('(min-width: 1024px)')
  const openerRef = useRef<HTMLButtonElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const returnFocus = useRef<readonly (HTMLElement | null)[]>([])
  returnFocus.current = [openerRef.current]
  const close = useCallback(() => setIsOpen(false), [])
  const dialog = useDialog(isOpen && !isDesktop, close, closeRef, returnFocus)
  useEffect(() => { if (isDesktop) setIsOpen(false) }, [isDesktop])

  const activeFilterCount = [
    selectedFilters.category ? 1 : 0,
    selectedFilters.brand?.length || 0,
    selectedFilters.line?.length || 0,
    selectedFilters.need?.length || 0,
    selectedFilters.skin?.length || 0,
    selectedFilters.active?.length || 0,
    minPrice ? 1 : 0,
    maxPrice ? 1 : 0,
    selectedFilters.pro ? 1 : 0,
  ].reduce((a, b) => a + b, 0)

  const handlePriceChange = () => {
    const price = z.union([
      z.literal('').transform(() => undefined),
      z.string().regex(/^\d+(?:\.\d{1,2})?$/)
        .transform(value => Math.round(Number(value) * 100))
        .pipe(z.number().int().nonnegative().safe()),
    ])
    const parsed = z.object({ minPrice: price, maxPrice: price }).safeParse({ minPrice, maxPrice })
    if (!parsed.success) return
    onFilterChange({
      ...selectedFilters,
      ...parsed.data,
    })
  }

  const content = (
    <div className="space-y-4">
      {loading && !facets && <LoadingState label="Загрузка фильтров">
        <Skeleton className="h-11 w-full" />
      </LoadingState>}
      {error && <LoadError error={error} retry={retry} />}
      {showCategories && facets?.categories && (
        <FacetCheckboxGroup
          label="Категория"
          facets={facets.categories}
          selectedValues={selectedFilters.category ? [selectedFilters.category] : []}
          onSelect={values => {
            onFilterChange({
              ...selectedFilters,
              category: values[0] || undefined,
              offset: 0,
            })
          }}
        />
      )}

      {facets?.brands && (
        <FacetCheckboxGroup
          label="Бренд"
          facets={facets.brands}
          selectedValues={selectedFilters.brand || []}
          onSelect={values => {
            onFilterChange({
              ...selectedFilters,
              brand: values.length ? values : undefined,
              offset: 0,
            })
          }}
        />
      )}

      {facets?.lines && (
        <FacetCheckboxGroup
          label="Линейка"
          facets={facets.lines}
          selectedValues={selectedFilters.line || []}
          onSelect={values => {
            onFilterChange({
              ...selectedFilters,
              line: values.length ? values : undefined,
              offset: 0,
            })
          }}
        />
      )}


      {/* Professional Products Filter */}
      <div className="border-b border-border py-3 last:border-b-0">
        <label className="flex items-center gap-3 cursor-pointer min-h-11">
          <input
            type="checkbox"
            checked={selectedFilters.pro || false}
            onChange={e => {
              onFilterChange({
                ...selectedFilters,
                pro: e.target.checked || undefined,
                offset: 0,
              })
            }}
            className="w-5 h-5 rounded border-border-strong focus:ring-2 focus:ring-ring cursor-pointer"
          />
          <span className="text-sm font-semibold text-foreground">Для кабинета</span>
        </label>
      </div>

      {facets?.price && (
        <div className="border-b border-border py-1 last:border-b-0">
          <h3 className="font-sans font-bold text-foreground text-sm mb-3">Цена, ₽</h3>
          <div className="space-y-2">
            <div className="flex gap-2">
              <input
                type="number"
                placeholder="От" aria-label="Цена от, рублей"
                min="0" step="0.01"
                value={minPrice}
                onChange={e => setMinPrice(e.target.value)}
                onBlur={handlePriceChange}
                className="flex-1 min-w-0 w-full px-3 py-2 border border-border-strong rounded text-sm min-h-11"
              />
              <input
                type="number"
                placeholder="До" aria-label="Цена до, рублей"
                min="0" step="0.01"
                value={maxPrice}
                onChange={e => setMaxPrice(e.target.value)}
                onBlur={handlePriceChange}
                className="flex-1 min-w-0 w-full px-3 py-2 border border-border-strong rounded text-sm min-h-11"
              />
            </div>
            <div className="text-xs text-muted-foreground">
              {facets.price.min && facets.price.max && (
                <>
                  {formatPrice(facets.price.min)} – {formatPrice(facets.price.max)}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {activeFilterCount > 0 && (
        <button
          onClick={() => {
            setMinPrice('')
            setMaxPrice('')
            onFilterChange({
              category: undefined,
              brand: undefined,
              line: undefined,
              need: undefined,
              skin: undefined,
              active: undefined,
              minPrice: undefined,
              maxPrice: undefined,
              pro: undefined,
              offset: 0,
            })
          }}
          className="w-full min-h-11 py-2 text-sm text-primary hover:text-primary/80 transition-colors font-semibold"
        >
          Очистить фильтры ({activeFilterCount})
        </button>
      )}
    </div>
  )

  if (!isDesktop) {
    return (
      <>
        <button
          ref={openerRef}
          aria-expanded={isOpen}
          aria-haspopup="dialog"
          onClick={() => setIsOpen(!isOpen)}
          className="w-full flex items-center gap-2 px-4 py-3 bg-card border border-border-strong rounded-block font-semibold text-foreground min-h-11 mb-4"
        >
          <span>Фильтры</span>
          {activeFilterCount > 0 && (
            <span className="ml-auto bg-primary text-primary-foreground text-xs rounded-full w-6 h-6 flex items-center justify-center">
              {activeFilterCount}
            </span>
          )}
        </button>

        {dialog.mounted && createPortal(
          <div className="fixed inset-0 bg-foreground/40 z-[90] lg:hidden" onClick={close}>
            <div
              ref={dialog.dialogRef}
              className="fixed bottom-0 left-0 right-0 bg-card rounded-block max-h-[80dvh] overflow-y-auto overscroll-contain z-[91]"
              onClick={e => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-label="Фильтры каталога"
            >
              <div className="sticky top-0 flex items-center justify-between px-4 py-3 border-b border-border bg-card">
                <h2 className="font-heading font-bold text-foreground">Фильтры</h2>
                <button
                  ref={closeRef}
                  onClick={close}
                  aria-label="Закрыть фильтры"
                  className="min-w-11 min-h-11 flex items-center justify-center text-2xl text-foreground"
                >
                  ×
                </button>
              </div>
              <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{content}</div>
            </div>
          </div>
        , document.body)}
      </>
    )
  }

  return <div className="bg-white rounded-lg p-6 space-y-0 lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto">{content}</div>
}
