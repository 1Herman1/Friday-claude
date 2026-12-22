import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import './drawer-motion.css'

export function useDrawerEmpty(length: number) {
  const [retaining, setRetaining] = useState(length > 0)
  useLayoutEffect(() => {
    if (length > 0) { setRetaining(true); return }
    const timer = setTimeout(() => setRetaining(false), 260)
    return () => clearTimeout(timer)
  }, [length])
  return length === 0 && !retaining
}

// Keep confirmed deletions in the DOM only for their exit/reflow, never optimistic.
export function DrawerList<T>({ items, itemKey, children }: {
  items: T[]
  itemKey: (item: T) => string
  children: (item: T) => ReactNode
}) {
  const [rows, setRows] = useState(items.map(item => ({ item, key: itemKey(item), leaving: false })))
  const listRef = useRef<HTMLUListElement>(null)
  const current = useRef(items)
  const focusedKey = useRef<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>()
  useLayoutEffect(() => {
    if (current.current === items) return
    current.current = items
    const keys = new Set(items.map(itemKey))
    const removed = rows.filter(row => !keys.has(row.key))
    if (removed.length) {
      const focused = document.activeElement
      const focusedRow = focused?.closest('[data-drawer-row]')
      if (removed.some(row => row.key === (focusedRow?.getAttribute('data-drawer-row') ?? focusedKey.current))) {
        const next = Array.from(listRef.current?.querySelectorAll<HTMLElement>('[data-drawer-row]') ?? [])
          .find(row => keys.has(row.dataset.drawerRow ?? ''))?.querySelector<HTMLElement>('button:not([disabled]), a[href]')
        const close = listRef.current?.closest('[role="dialog"]')?.querySelector<HTMLElement>('[data-drawer-close]')
        ;(next ?? close)?.focus({ preventScroll: true })
      }
    }
    const nextRows = rows.map(row => {
      const item = items.find(item => itemKey(item) === row.key)
      return item ? { item, key: row.key, leaving: false } : { ...row, leaving: true }
    })
    items.forEach(item => { if (!nextRows.some(row => row.key === itemKey(item))) nextRows.push({ item, key: itemKey(item), leaving: false }) })
    setRows(nextRows)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setRows(rows => rows.filter(row => !row.leaving)), 240)
  }, [items, itemKey, rows])
  useLayoutEffect(() => () => clearTimeout(timer.current), [])
  return <ul ref={listRef} className="px-4" onFocusCapture={event => { focusedKey.current = (event.target as HTMLElement).closest<HTMLElement>('[data-drawer-row]')?.dataset.drawerRow ?? null }}>
    {rows.map(row => <li key={row.key} ref={node => { if (node) node.inert = row.leaving }} data-drawer-row={row.key} aria-hidden={row.leaving || undefined}
      className={`drawer-row ${row.leaving ? 'drawer-row-leaving' : ''}`}>
      <div className="drawer-row-clip"><div className="drawer-row-content">{children(row.item)}</div></div>
    </li>)}
  </ul>
}
