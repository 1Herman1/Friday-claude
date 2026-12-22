import { Link } from 'react-router-dom'
import { useEffect, useRef, type PointerEvent } from 'react'
import { mediaQuery } from '@/lib/browser-capabilities'
import { AllProductsCover, BestsellerCover, SERUM_COVER } from './CatalogCovers'
import { CatalogCrossfadeTile } from './CatalogCrossfadeTile'
import { CATALOG_SEQUENCES, REVIEW_COVERS } from './catalog-scenes'
import { pluralize } from '@/lib/format'
import type { CategoriesTreeResponse as Category } from '@/types/api'
import './catalog-composition.css'

const EDITORIAL: Record<string, { span: number; tone: string; image?: string }> = {
  'kremy-dlya-litsa-i-shei': { span: 4, tone: 'bg-white text-foreground', image: '/photos/m16-1254.webp' },
  syvorotki: { span: 5, tone: 'catalog-serum text-foreground', image: SERUM_COVER },
  ochishchenie: { span: 3, tone: 'bg-white text-foreground' },
  maski: { span: 4, tone: 'bg-white text-foreground' },
  flyuidy: { span: 2, tone: 'bg-white text-foreground' },
  toniki: { span: 2, tone: 'bg-white text-foreground' },
  nabory: { span: 4, tone: 'bg-white text-foreground', image: '/photos/m1.webp' },
  'kremy-dlya-vek': { span: 2, tone: 'bg-white text-foreground' },
  masla: { span: 2, tone: 'bg-white text-foreground' },
}

function CategoryTile({ category }: { category: Category }) {
  const art = EDITORIAL[category.slug] || { span: 4, tone: 'bg-white text-foreground' }
  if (category.slug === 'kremy-dlya-litsa-i-shei' && CATALOG_SEQUENCES[category.slug]) {
    return <CatalogCrossfadeTile to={`/catalog/${category.slug}`} title={category.name}
      count={`${category.productCount} ${pluralize(category.productCount, ['товар', 'товара', 'товаров'])}`}
      className={`catalog-span-${art.span} text-foreground`} scenes={CATALOG_SEQUENCES[category.slug]!.map(scene => scene.src)} />
  }
  const reviewCover = REVIEW_COVERS[category.slug]
  const image = category.slug === 'syvorotki' ? SERUM_COVER : reviewCover || category.image || art.image
  return <Link to={`/catalog/${category.slug}`} className={`catalog-tile catalog-span-${art.span} ${reviewCover ? 'catalog-generated text-foreground' : art.tone} ${image ? 'catalog-illustrated' : ''}`}>
    <div className="catalog-tile-copy"><h2>{category.name}</h2><p className="catalog-count">{category.productCount} {pluralize(category.productCount, ['товар', 'товара', 'товаров'])}</p></div>
    {image && <img className="catalog-cover" src={image} alt="" loading="lazy" onError={e => { e.currentTarget.style.visibility = 'hidden' }} />}
    <span className="catalog-arrow" aria-hidden="true">↗</span>
  </Link>
}

export function CatalogEditorial({ categories }: { categories: Category[] }) {
  // Desktop-only editorial order. Unknown API categories remain accessible.
  const keys = Object.keys(EDITORIAL)
  const rank = (slug: string) => keys.includes(slug) ? keys.indexOf(slug) : keys.length
  const ordered = [...categories].sort((a, b) => rank(a.slug) - rank(b.slug))
  const first = ordered[0]
  const grid = useRef<HTMLDivElement>(null)
  const activeSlot = useRef<HTMLElement | null>(null)
  const animations = useRef<Animation[]>([])
  const motionQuery = '(min-width: 1024px) and (hover: hover) and (prefers-reduced-motion: no-preference)'
  const transitionTo = (slots: HTMLElement[], targets: { x: number; y: number; scale: number }[]) => {
    const tiles = slots.map(slot => slot.firstElementChild as HTMLElement)
    // Read the complete painted vector before cancelling or writing any target.
    const painted = tiles.map(tile => getComputedStyle(tile).transform)
    const canAnimate = typeof window.matchMedia === 'function'
      && tiles.every(tile => typeof tile.animate === 'function')
      && mediaQuery(motionQuery).matches
    const start = canAnimate ? document.timeline?.currentTime : null
    animations.current.forEach(animation => animation.cancel())
    animations.current = []
    if (typeof start !== 'number') {
      activeSlot.current = null
      slots.forEach((slot, index) => {
        slot.removeAttribute('data-active')
        tiles[index].style.removeProperty('--catalog-transform')
      })
      return false
    }
    animations.current = tiles.map((tile, index) => {
      const { x, y, scale } = targets[index]
      const transform = `translate(${x}px, ${y}px) scale(${scale})`
      tile.style.setProperty('--catalog-transform', transform)
      // Restart even unchanged peers: one clock/progress preserves safe affine edges.
      const animation = tile.animate([{ transform: painted[index] }, { transform }], {
        duration: 280, easing: 'cubic-bezier(.23,1,.32,1)',
      })
      animation.startTime = start
      return animation
    })
    return true
  }
  useEffect(() => {
    const query = mediaQuery(motionQuery)
    const clear = () => {
      animations.current.forEach(animation => animation.cancel())
      animations.current = []
      activeSlot.current = null
      grid.current?.querySelectorAll<HTMLElement>('.catalog-slot').forEach(slot => {
        slot.removeAttribute('data-active')
        ;(slot.firstElementChild as HTMLElement).style.removeProperty('--catalog-transform')
      })
    }
    query.addEventListener('change', clear)
    window.addEventListener('resize', clear)
    return () => {
      clear()
      query.removeEventListener('change', clear)
      window.removeEventListener('resize', clear)
    }
  }, [])
  const reset = () => {
    const slots = [...(grid.current?.querySelectorAll<HTMLElement>('.catalog-slot') || [])]
    activeSlot.current = null
    slots.forEach(slot => slot.removeAttribute('data-active'))
    transitionTo(slots, slots.map(() => ({ x: 0, y: 0, scale: 1 })))
  }
  const hover = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse' || !mediaQuery(motionQuery).matches) {
      if (activeSlot.current) reset()
      return
    }
    const slots = [...event.currentTarget.querySelectorAll<HTMLElement>('.catalog-slot')]
    const boxes = slots.map(slot => slot.getBoundingClientRect())
    const index = boxes.findIndex(box => event.clientX >= box.left && event.clientX < box.right && event.clientY >= box.top && event.clientY < box.bottom)
    if (index < 0) {
      if (activeSlot.current) reset()
      return
    }
    if (slots[index] === activeSlot.current) return
    slots.forEach(slot => slot.removeAttribute('data-active'))
    const targets = slots.map(() => ({ x: 0, y: 0, scale: 1 }))
    targets[index].scale = 1.05

    const active = boxes[index]
    const growX = active.width * 0.025
    const growY = active.height * 0.025
    const row = boxes.map((box, i) => ({ box, slot: slots[i] }))
      .filter(({ box }, i) => i !== index && box.top < active.bottom && box.bottom > active.top)
      .sort((a, b) => a.box.left - b.box.left)

    // Consume each available gap before moving the next tile in the row.
    let right = active.right + growX
    for (const { box, slot } of row.filter(({ box }) => box.left >= active.right)) {
      const shift = Math.max(0, right - box.left)
      targets[slots.indexOf(slot)].x = shift
      right = box.right + shift
    }
    let left = active.left - growX
    for (const { box, slot } of row.filter(({ box }) => box.right <= active.left).reverse()) {
      const shift = Math.min(0, left - box.right)
      targets[slots.indexOf(slot)].x = shift
      left = box.left + shift
    }

    // Shift overlapping adjacent rows as units so their columns stay aligned.
    slots.forEach((_, i) => {
      const box = boxes[i]
      targets[i].y = box.bottom <= active.top
        ? Math.min(0, active.top - growY - box.bottom)
        : box.top >= active.bottom ? Math.max(0, active.bottom + growY - box.top) : 0
    })
    if (!transitionTo(slots, targets)) return
    activeSlot.current = slots[index]
    slots[index].dataset.active = 'true'
  }
  return <div ref={grid} className="catalog-editorial" onPointerMove={hover} onPointerLeave={reset} onPointerCancel={reset}>
    <div className="catalog-slot catalog-span-3"><AllProductsCover enableMotion={categories.some(category => category.slug === 'kremy-dlya-litsa-i-shei')} /></div>
    <div className="catalog-slot catalog-span-5"><BestsellerCover /></div>
    {first && <div className={`catalog-slot catalog-span-${EDITORIAL[first.slug]?.span || 4}`}><CategoryTile category={first} /></div>}
    {ordered.slice(1).map(category => <div key={category.slug} className={`catalog-slot catalog-span-${EDITORIAL[category.slug]?.span || 4}`}><CategoryTile category={category} /></div>)}
  </div>
}
