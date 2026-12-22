import type { KeyboardEvent } from 'react'
import type { Facets } from '@/types/api'
import type { CatalogFilters } from '@/hooks/useCatalogList'
import { LoadError, LoadingState, Skeleton } from '@/components/loading/LoadingState'

interface Props {
  facets: Facets | null
  loading: boolean
  error: Error | null
  retry: () => void
  filters: CatalogFilters
  onChange: (filters: CatalogFilters) => void
}

const groups = [
  { key: 'skin', field: 'skinTypes', label: 'Тип кожи' },
  { key: 'need', field: 'needs', label: 'Потребности кожи' },
  { key: 'active', field: 'actives', label: 'Активные компоненты' },
] as const

export function SkinFilters({ facets, loading, error, retry, filters, onChange }: Props) {
  const closeOnEscape = (event: KeyboardEvent<HTMLDetailsElement>) => {
    if (event.key !== 'Escape') return
    event.preventDefault()
    event.currentTarget.open = false
    event.currentTarget.querySelector('summary')?.focus()
  }
  return <section aria-label="Подбор по коже" aria-busy={loading} className="mb-6">
    {error && <LoadError error={error} retry={retry} />}
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-start">
      {groups.map(({ key, field, label }) => {
        const selected = filters[key] ?? []
        const rows = facets?.[field] ?? []
        const ordered = [...rows.filter(row => selected.includes(row.value)), ...rows.filter(row => !selected.includes(row.value))]
        return <details key={key} onKeyDown={closeOnEscape} className="min-w-0 border border-border-strong rounded-block bg-card" data-skin-group={key}>
          <summary className="min-h-11 px-4 py-3 cursor-pointer font-semibold text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary rounded-block">
            {label}{selected.length > 0 && <span className="ml-2">({selected.length})</span>}
          </summary>
          <div className="px-4 pb-3 max-h-80 overflow-y-auto overscroll-contain">
            {loading && !facets ? <LoadingState label={`Загрузка: ${label}`}><Skeleton className="h-11 w-full" /></LoadingState> :
              <fieldset><legend className="sr-only">{label}</legend>
                {ordered.map(row => <label key={row.value} className="flex items-center gap-3 min-h-11 cursor-pointer py-2">
                  <input type="checkbox" value={row.value} checked={selected.includes(row.value)}
                    disabled={row.count === 0 && !selected.includes(row.value)}
                    onChange={event => onChange({ ...filters, [key]: event.target.checked ? [...selected, row.value] : selected.filter(v => v !== row.value), offset: 0 })}
                    className="w-5 h-5 shrink-0 accent-primary" />
                  <span className="text-sm break-words min-w-0">{row.label}</span>
                  <span className="ml-auto text-xs text-muted-foreground shrink-0">({row.count})</span>
                </label>)}
                {!loading && !error && !ordered.length && <p className="text-sm text-muted-foreground py-3">{key === 'active' && facets?.actives === undefined ? 'Подбор по активным компонентам пока недоступен' : 'Нет доступных значений'}</p>}
              </fieldset>}
          </div>
        </details>
      })}
    </div>
    {groups.some(({ key }) => filters[key]?.length) && <button className="min-h-11 py-2 text-sm font-semibold text-primary" onClick={() => onChange({ ...filters, skin: [], need: [], active: [], offset: 0 })}>Сбросить подбор по коже</button>}
  </section>
}
