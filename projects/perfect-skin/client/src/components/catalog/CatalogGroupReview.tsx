import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { mediaQuery } from '@/lib/browser-capabilities'
import { dataConnection } from '@/lib/media-policy'
import type { CategoriesTreeResponse } from '@/types/api'
import { pluralize } from '@/lib/format'
import { CATALOG_SEQUENCES, REVIEW_COVERS } from './catalog-scenes'
import { reviewCover } from './catalog-review-mapping'
import { interpolateRow, rowTransforms, type RowTransform } from './catalog-row-motion'
import './catalog-group-review.css'

interface Tile { slug: string; title: string; to: string; count?: string; span: number; images: readonly string[] }
const order = ['kremy-dlya-litsa-i-shei', 'syvorotki', 'ochishchenie', 'maski', 'flyuidy', 'toniki', 'nabory', 'kremy-dlya-vek', 'masla']
const spans: Record<string, number> = { 'kremy-dlya-litsa-i-shei': 4, syvorotki: 5, ochishchenie: 3, maski: 4, flyuidy: 2, toniki: 2, nabory: 4, 'kremy-dlya-vek': 2, masla: 2 }

export function CatalogGroupReview({ categories }: { categories: CategoriesTreeResponse[] }) {
  const grid = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState<number | null>(null)
  const [motion, setMotion] = useState(false)
  const painted = useRef<RowTransform[]>([])
  const animation = useRef<number | undefined>(undefined)
  const ordered = categories.filter(c => c.slug !== 'uhod-za-telom' && c.slug !== 'spf').sort((a, b) => {
    const rank = (slug: string) => order.includes(slug) ? order.indexOf(slug) : order.length
    return rank(a.slug) - rank(b.slug)
  })
  const tiles: Tile[] = [
    { slug: 'all', title: 'Все средства', to: '/catalog/all', span: 3, images: CATALOG_SEQUENCES.all?.map(s => reviewCover(`all:${s.productId}`, s.src)) ?? [] },
    { slug: 'bestseller', title: 'Бестселлеры', to: '/catalog/all?sort=popular', count: 'По популярности', span: 5, images: [REVIEW_COVERS.bestseller] },
    ...ordered.map(c => ({ slug: c.slug, title: c.name, to: `/catalog/${c.slug}`, count: `${c.productCount} ${pluralize(c.productCount, ['товар', 'товара', 'товаров'])}`, span: spans[c.slug] ?? 4,
      images: CATALOG_SEQUENCES[c.slug as keyof typeof CATALOG_SEQUENCES]?.map(s => reviewCover(`${c.slug}:${s.productId}`, s.src)) ?? [reviewCover(c.slug, import.meta.env.VITE_PRIVATE_PREVIEW === '1' ? REVIEW_COVERS[c.slug] ?? c.image ?? '' : c.image ?? REVIEW_COVERS[c.slug])] })),
  ]
  useEffect(() => {
    const query = mediaQuery('(min-width: 1024px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)')
    const connection = dataConnection()
    const update = () => { setMotion(query.matches && !connection?.saveData && typeof IntersectionObserver === 'function'); setActive(null) }
    query.addEventListener('change', update); connection?.addEventListener?.('change', update); update()
    return () => { query.removeEventListener('change', update); connection?.removeEventListener?.('change', update) }
  }, [])
  useEffect(() => {
    const reset = () => {
      if (animation.current !== undefined) cancelAnimationFrame(animation.current)
      painted.current = []
      grid.current?.querySelectorAll<HTMLElement>('.catalog-review-visual').forEach(visual => { visual.style.transform = '' })
      setActive(null)
    }
    window.addEventListener('resize', reset); window.addEventListener('blur', reset)
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') reset() }
    document.addEventListener('keydown', escape)
    return () => { window.removeEventListener('resize', reset); window.removeEventListener('blur', reset); document.removeEventListener('keydown', escape) }
  }, [])
  useLayoutEffect(() => {
    const element = grid.current
    if (!element) return
    const visuals = Array.from(element.querySelectorAll<HTMLElement>('.catalog-review-visual'))
    const slots = Array.from(element.children, child => child.getBoundingClientRect())
    const target = rowTransforms(slots, element.getBoundingClientRect(), parseFloat(getComputedStyle(element).columnGap), motion ? active : null)
    const start = painted.current.length === target.length ? painted.current : target.map(() => ({ x: 0, scale: 1 }))
    const render = (state: RowTransform[]) => {
      painted.current = state
      visuals.forEach((visual, index) => {
        const { x, scale } = state[index]
        visual.style.transform = x === 0 && scale === 1 ? '' : `translateX(${x}px) scale(${scale})`
        visual.style.zIndex = index === active ? '2' : '1'
      })
    }
    if (!motion) { render(target); return }
    const started = performance.now()
    // One progress for every painted edge: convex interpolation preserves the
    // safe endpoint gaps/bounds, including from an interrupted intermediate row.
    const tick = (now: number) => {
      const progress = Math.max(0, Math.min(1, (now - started) / 320))
      render(interpolateRow(start, target, 1 - (1 - progress) ** 3))
      if (progress < 1) animation.current = requestAnimationFrame(tick)
    }
    animation.current = requestAnimationFrame(tick)
    return () => { if (animation.current !== undefined) cancelAnimationFrame(animation.current) }
  }, [active, motion, tiles.length])
  return <div className="catalog-group-review" ref={grid} onPointerLeave={() => setActive(null)}>
    {tiles.map((tile, index) => <div key={tile.slug} className="catalog-review-slot" style={{ '--review-span': tile.span } as CSSProperties}
      data-active={motion && active === index} data-slug={tile.slug}
      onPointerLeave={() => setActive(null)}
      onPointerEnter={event => { if (event.pointerType === 'mouse' && motion) setActive(index) }}>
      <ReviewTile tile={tile} active={active === index} />
    </div>)}
  </div>
}

function ReviewTile({ tile, active }: { tile: Tile; active: boolean }) {
  const holder = useRef<HTMLDivElement>(null)
  const [frame, setFrame] = useState(0)
  const [paused, setPaused] = useState(false)
  const [focused, setFocused] = useState(false)
  const [enabled, setEnabled] = useState(false)
  useEffect(() => {
    if (tile.images.length < 2) return
    const reduced = mediaQuery('(prefers-reduced-motion: reduce)')
    const connection = dataConnection()
    let timer: number | undefined; let visible = false
    const update = () => {
      window.clearInterval(timer)
      const allowed = typeof IntersectionObserver === 'function' && !reduced.matches && !connection?.saveData
      setEnabled(allowed)
      if (!allowed) setFrame(0)
      if (allowed && visible && !document.hidden && !paused && !active && !focused) timer = window.setInterval(() => setFrame(i => (i + 1) % tile.images.length), 2500)
    }
    const observer = typeof IntersectionObserver === 'function'
      ? new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; update() }) : null
    if (holder.current) observer?.observe(holder.current)
    reduced.addEventListener('change', update); connection?.addEventListener?.('change', update); document.addEventListener('visibilitychange', update); update()
    return () => { observer?.disconnect(); window.clearInterval(timer); reduced.removeEventListener('change', update); connection?.removeEventListener?.('change', update); document.removeEventListener('visibilitychange', update) }
  }, [tile.images.length, paused, active, focused])
  return <div ref={holder} className={`catalog-review-content ${tile.slug === 'bestseller' ? 'is-bestseller' : ''} ${tile.span === 2 ? 'is-narrow' : ''}`}
    onFocusCapture={() => setFocused(true)} onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false) }}>
    <div className="catalog-review-visual catalog-tile" aria-hidden="true">
      <div className="catalog-review-copy"><h2>{tile.title}</h2>{tile.count && <p className="catalog-count">{tile.count}</p>}</div>
      <div className="catalog-review-media">{(enabled ? tile.images : tile.images.slice(0, 1)).filter(Boolean).map((src, index) => <img key={src} src={src} alt="" loading="lazy" data-active={index === frame} />)}</div>
      <span className="catalog-arrow">↗</span>
    </div>
    <Link to={tile.to} className="catalog-review-hit" aria-label={`${tile.title}${tile.count ? ` — ${tile.count}` : ''}`} />
    {enabled && tile.images.length > 1 && <button type="button" className="catalog-review-pause" aria-pressed={paused} aria-label={`${paused ? 'Продолжить' : 'Приостановить'} смену товаров: ${tile.title}`} onClick={() => setPaused(p => !p)}>{paused ? 'Продолжить' : 'Пауза'}</button>}
  </div>
}
