import { useCallback, useEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { specialistCover } from './home-covers'
import { cardImage } from '@/lib/product-image'
import { splitName } from '@/lib/split-name'
import { Link } from 'react-router-dom'
import { useCatalogList } from '@/hooks/useCatalogList'
import { LoadingState, LoadError } from '@/components/loading/LoadingState'
import type { CatalogFilters } from '@/hooks/useCatalogList'
import { useAuth, isApprovedPro } from '@/context/AuthContext'
import { useDrawer } from '@/context/DrawerContext'
import { useMediaQuery } from '@/hooks/useMediaQuery'

const PRO_FILTERS: CatalogFilters = { pro: true, limit: 4, offset: 0 }

export function ProSection() {
  const { user } = useAuth()
  const { data, loading, error, retry } = useCatalogList(PRO_FILTERS)
  const [imageErrors, setImageErrors] = useState<Set<string>>(new Set())
  const [active, setActive] = useState(0)
  const { openPro } = useDrawer()

  if (isApprovedPro(user)) {
    return (
      <section id="pro" className="py-10 md:py-14 bg-background">
        <div className="container-app">
          <div className="bg-dark text-dark-foreground rounded-block px-6 md:px-12 py-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <p className="text-body text-dark-foreground">
              Вы подтверждённый специалист — оптовые цены уже в каталоге.
            </p>
            <Link
              to="/catalog?pro=1"
              className="inline-flex items-center min-h-11 font-semibold text-accent underline-offset-4 hover:underline focus-visible:outline-accent"
            >
              Товары для кабинета →
            </Link>
          </div>
        </div>
      </section>
    )
  }

  // Первыми — самые крупные фасовки: блок обещает «фасовки до 1000 мл».
  const products = [...(data?.items || [])].sort((a, b) => volumeMl(b) - volumeMl(a))
  const showList = products.length > 0
  const selected = clamp(active, Math.max(0, products.length - 1))

  return (
    <section id="pro" className="py-10 md:py-14 bg-background">
      <div className="container-app">
        <div className="bg-dark text-dark-foreground rounded-block p-6 md:p-12 xl:p-16 [container-type:inline-size]">
          <p className="text-label font-semibold uppercase tracking-wide text-accent mb-3 lg:text-body-sm">
            Для косметологов и салонов
          </p>
          <h2 className="font-heading font-bold uppercase text-dark-foreground text-[10.9cqi] leading-[0.9] tracking-tight whitespace-nowrap transition-none">
            Специалистам
          </h2>

          {error && showList && <LoadError error={error} retry={retry} />}
          {!showList && <ProListState loading={loading} error={error} retry={retry} />}
          {showList && (
            <div className="mt-8 md:mt-12 border-t border-dark-foreground/15 md:grid md:grid-cols-12 md:gap-8 xl:gap-12">
              <div className="md:col-span-7 xl:col-span-8">
                <p className="pt-4 text-label font-semibold uppercase tracking-wide text-dark-foreground/60">
                  Для кабинета · цены после проверки
                </p>
                {import.meta.env.VITE_PRIVATE_PREVIEW === '1' && <p className="text-body-sm text-dark-foreground/75">Частный просмотр · публичный снимок 5 декабря 2026 года, варианты скрыты.</p>}
                <>
                  <ProAccordion
                    key={products.length}
                    products={products}
                    active={selected}
                    onActivate={setActive}
                    onOpen={openPro}
                    imageErrors={imageErrors}
                    onImageError={(id) => setImageErrors((prev) => new Set([...prev, id]))}
                  />
                  <ul className="max-md:hidden">
                    {products.map((product, i) => (
                      <IndexRow
                        key={product.id}
                        index={i}
                        product={product}
                        selected={i === selected}
                        onSelect={() => setActive(i)}
                      />
                    ))}
                  </ul>
                </>
              </div>

              {/* Компьютер: одно окно с фото выбранного кликом товара */}
              {!loading && products.length > 0 && (
                <div className="hidden md:block md:col-span-5 xl:col-span-4 md:pt-12">
                  <div className="relative h-full min-h-[24rem] bg-card rounded-block overflow-hidden">
                    {products.map((product, i) => {
                      const hasPhoto = !!product.image && !imageErrors.has(product.id)
                      const cover = specialistCover(product, cardImage(product))
                      return (
                        <div
                          key={product.id}
                          aria-hidden="true"
                          className={`absolute inset-0 flex flex-col p-4 transition-[opacity,transform] duration-200 motion-reduce:transition-none ${
                            i === selected ? 'opacity-100 scale-100' : 'opacity-0 scale-[0.98]'
                          }`}
                        >
                          <div className="relative flex-1 min-h-0 flex items-center justify-center overflow-hidden">
                            {hasPhoto ? (
                              <img
                                src={cover.src ?? ''}
                                alt=""
                                className={`w-full h-full object-contain ${cover.scene ? '' : 'scale-[1.15]'}`}
                                loading="lazy"
                                decoding="async"
                                width={cover.width}
                                height={cover.height}
                                onError={() => setImageErrors((prev) => new Set([...prev, product.id]))}
                              />
                            ) : (
                              <span className="font-heading font-bold text-h2 tabular-nums text-muted-foreground">
                                {volumeOf(product)}
                              </span>
                            )}
                          </div>
                          <p className="pt-3 font-heading font-bold uppercase leading-tight text-body text-foreground">
                            {splitName(product.name).title}
                          </p>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="mt-10 md:mt-14 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div className="max-w-2xl">
              <p className="text-body text-dark-foreground/85 text-pretty">
                Оптовые цены на весь каталог и кабинетные фасовки до 1000 мл.
              </p>
              <p className="mt-2 text-body-sm text-dark-foreground/75 text-pretty">
                Нужны ИНН или ОГРНИП и фото сертификата косметолога. Вход по коду на email, без пароля.
              </p>
              <p className="mt-3 text-body-sm text-dark-foreground/75 text-pretty">
                Регистрация по email <span className="text-accent">→</span> заявка с ИНН и сертификатом{' '}
                <span className="text-accent">→</span> цены открываются в каталоге после проверки
              </p>
            </div>
            <button
              type="button"
              onClick={openPro}
              className="ps-button inline-flex shrink-0 items-center justify-center w-full md:w-auto bg-accent text-accent-foreground rounded-pill min-h-11 px-8 py-3 font-heading font-bold hover:bg-accent/90 transition-colors duration-200 focus-visible:outline-accent"
            >
              Подать заявку
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}

function ProListState({ loading, error, retry }: {
  loading: boolean
  error: Error | null
  retry: () => void
}) {
  const footprint = (
    <div aria-hidden="true" className={`md:grid md:grid-cols-12 md:gap-8 xl:gap-12 ${loading ? '' : 'invisible'}`}>
      <div className="md:col-span-7 xl:col-span-8">
        <p className="pt-4 text-label font-semibold uppercase tracking-wide text-dark-foreground/60">Для кабинета · цены после проверки</p>
        <div className="md:hidden pt-3">
          <div className="flex items-center justify-between">
            <span className="text-body-sm text-dark-foreground/75">Двигайте, чтобы выбрать</span>
            <span className="font-heading font-semibold text-body-sm text-transparent bg-dark-foreground/10 rounded tabular-nums">00 / 00</span>
          </div>
          <div className="h-11 flex items-center"><div className="h-1 w-full rounded bg-dark-foreground/10" /></div>
          <div className="flex gap-2 h-[26rem]">
            {[8, 1, 1, 1].map((weight, i) => <div key={i} style={{ flexGrow: weight }} className="basis-0 rounded-block bg-dark-foreground/10" />)}
          </div>
        </div>
        <div className="max-md:hidden">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="border-b border-dark-foreground/15 py-4 md:py-5">
              <div className="font-heading font-bold leading-tight text-[clamp(1.05rem,2.2vw,2.1rem)]"><span className="inline-block w-2/3 rounded bg-dark-foreground/10">&nbsp;</span></div>
              <div className="mt-1 text-body-sm"><span className="inline-block w-1/2 rounded bg-dark-foreground/10">&nbsp;</span></div>
              <div className="mt-1 text-label"><span className="inline-block w-1/4 rounded bg-dark-foreground/10">&nbsp;</span></div>
            </div>
          ))}
        </div>
      </div>
      <div className="hidden md:block md:col-span-5 xl:col-span-4 md:pt-12">
        <div className="h-full min-h-[24rem] rounded-block bg-dark-foreground/10" />
      </div>
    </div>
  )
  return (
    <div className="relative mt-8 md:mt-12 border-t border-dark-foreground/15 [overflow-anchor:none]">
      {loading ? <LoadingState label="Загрузка товаров для специалистов">{footprint}</LoadingState> : footprint}
      {!loading && <div className="absolute inset-0 overflow-auto">
        {error ? <LoadError error={error} retry={retry} /> : <p role="status" className="pt-6 text-body text-dark-foreground/75">Товары для кабинета пока не представлены.</p>}
      </div>}
    </div>
  )
}

type ProProduct = NonNullable<ReturnType<typeof useCatalogList>['data']>['items'][number]

function volumeOf(product: ProProduct) {
  const proVariant = product.variants?.find((v) => v.isProfessional)
  return proVariant?.volumeLabel || product.variants?.[0]?.volumeLabel || ''
}

function volumeMl(product: ProProduct) {
  return parseFloat(volumeOf(product).replace(',', '.')) || 0
}

interface ProAccordionProps {
  products: ProProduct[]
  active: number
  onActivate: (i: number) => void
  onOpen: () => void
  imageErrors: Set<string>
  onImageError: (id: string) => void
}

const SETTLE_MS = 320
const SETTLE_EASE = cubicBezier(0.23, 1, 0.32, 1)
const EXPAND_WEIGHT = 7
const AXIS_LOCK_PX = 8
const SWIPE_PX = 28
const FLICK_PX = 12
const FLICK_PX_PER_MS = 0.3

// Телефон: ползунок и строка из четырёх товаров — выбранный раскрывается гармошкой.
// Позиция дробная (0…n-1): ползунок, свайп по строке и доводка пишут одно значение,
// ширины и фото пересчитываются по нему каждый кадр.
function ProAccordion({ products, active, onActivate, onOpen, imageErrors, onImageError }: ProAccordionProps) {
  const last = Math.max(0, products.length - 1)
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  const [pos, setPos] = useState(active)
  const posRef = useRef(active)
  const reportedRef = useRef(active)
  const frameRef = useRef(0)
  const rowRef = useRef<HTMLDivElement>(null)

  const stopSettle = useCallback(() => cancelAnimationFrame(frameRef.current), [])

  const commit = useCallback(
    (value: number) => {
      const next = clamp(value, last)
      posRef.current = next
      setPos(next)
      const index = Math.round(next)
      if (index !== reportedRef.current) {
        reportedRef.current = index
        onActivate(index)
      }
    },
    [last, onActivate]
  )

  const settleTo = useCallback(
    (value: number) => {
      stopSettle()
      const from = posRef.current
      const target = clamp(value, last)
      if (reduced || from === target) {
        commit(target)
        return
      }
      const started = performance.now()
      const frame = (now: number) => {
        const t = clamp((now - started) / SETTLE_MS, 1)
        commit(t < 1 ? from + (target - from) * SETTLE_EASE(t) : target)
        if (t < 1) frameRef.current = requestAnimationFrame(frame)
      }
      frameRef.current = requestAnimationFrame(frame)
    },
    [commit, last, reduced, stopSettle]
  )

  useEffect(() => () => cancelAnimationFrame(frameRef.current), [])

  useEffect(() => {
    if (active !== reportedRef.current) settleTo(active)
  }, [active, settleTo])

  useEffect(() => {
    const row = rowRef.current
    if (!row) return
    let gesture: {
      x: number
      y: number
      time: number
      base: number
      anchor: number
      pxPerIndex: number
      axis: 'x' | 'y' | null
    } | null = null

    const onTouchStart = (e: TouchEvent) => {
      const touch = e.touches[0]
      gesture = {
        x: touch.clientX,
        y: touch.clientY,
        time: e.timeStamp,
        base: posRef.current,
        anchor: touch.clientX,
        pxPerIndex: row.clientWidth / Math.max(1, last),
        axis: null,
      }
    }

    const onTouchMove = (e: TouchEvent) => {
      if (!gesture) return
      const touch = e.touches[0]
      if (gesture.axis === null) {
        const lockDx = touch.clientX - gesture.x
        const lockDy = touch.clientY - gesture.y
        if (Math.max(Math.abs(lockDx), Math.abs(lockDy)) < AXIS_LOCK_PX) return
        gesture.axis = Math.abs(lockDx) > Math.abs(lockDy) ? 'x' : 'y'
        if (gesture.axis === 'x') {
          stopSettle()
          gesture.base = posRef.current
          gesture.anchor = touch.clientX
        }
      }
      if (gesture.axis === 'y') return
      e.preventDefault()
      commit(gesture.base - (touch.clientX - gesture.anchor) / gesture.pxPerIndex)
    }

    const onTouchEnd = (e: TouchEvent) => {
      const g = gesture
      gesture = null
      if (!g || g.axis !== 'x') return
      const dx = e.changedTouches[0].clientX - g.x
      const distance = Math.abs(dx)
      const speed = distance / Math.max(1, e.timeStamp - g.time)
      const swipe = distance >= SWIPE_PX || (distance >= FLICK_PX && speed >= FLICK_PX_PER_MS)
      settleTo(swipe ? Math.round(g.base) - Math.sign(dx) : Math.round(posRef.current))
    }

    row.addEventListener('touchstart', onTouchStart, { passive: true })
    row.addEventListener('touchmove', onTouchMove, { passive: false })
    row.addEventListener('touchend', onTouchEnd, { passive: true })
    row.addEventListener('touchcancel', onTouchEnd, { passive: true })
    return () => {
      row.removeEventListener('touchstart', onTouchStart)
      row.removeEventListener('touchmove', onTouchMove)
      row.removeEventListener('touchend', onTouchEnd)
      row.removeEventListener('touchcancel', onTouchEnd)
    }
  }, [commit, last, settleTo, stopSettle])

  const onSliderKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const index = Math.round(posRef.current)
    const targets: Record<string, number> = {
      ArrowLeft: index - 1,
      ArrowDown: index - 1,
      ArrowRight: index + 1,
      ArrowUp: index + 1,
      PageDown: index - 1,
      PageUp: index + 1,
      Home: 0,
      End: last,
    }
    const target = targets[e.key]
    if (target === undefined) return
    e.preventDefault()
    stopSettle()
    commit(target)
  }

  const shown = reduced ? Math.round(pos) : pos
  const activeIndex = Math.round(pos)
  const current = splitName(products[activeIndex].name).title
  // Текст панели всегда свёрстан на ширину раскрытой панели (строка минус зазоры gap-2,
  // доля 1 + EXPAND_WEIGHT из n + EXPAND_WEIGHT) — на полпути он срезается краем, а не переносится.
  const expandedWidth = `calc((100cqw - ${last * 0.5}rem) * ${(1 + EXPAND_WEIGHT) / (products.length + EXPAND_WEIGHT)})`

  return (
    <div className="md:hidden pt-3">
      <div className="flex items-center justify-between">
        <label htmlFor="pro-pick" className="text-body-sm text-dark-foreground/75">
          Двигайте, чтобы выбрать
        </label>
        <span className="font-heading font-semibold text-body-sm text-accent tabular-nums" aria-hidden="true">
          {String(activeIndex + 1).padStart(2, '0')} / {String(products.length).padStart(2, '0')}
        </span>
      </div>
      <input
        id="pro-pick"
        type="range"
        min={0}
        max={last}
        step="any"
        value={pos}
        onChange={(e) => {
          stopSettle()
          commit(Number(e.target.value))
        }}
        onPointerDown={stopSettle}
        onPointerUp={() => settleTo(Math.round(posRef.current))}
        onPointerCancel={() => settleTo(Math.round(posRef.current))}
        onKeyDown={onSliderKeyDown}
        aria-valuenow={activeIndex}
        aria-valuetext={current}
        className="block w-full h-11 cursor-pointer appearance-none bg-transparent [&::-webkit-slider-runnable-track]:h-1 [&::-webkit-slider-runnable-track]:rounded-pill [&::-webkit-slider-runnable-track]:bg-dark-foreground/40 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:size-7 [&::-webkit-slider-thumb]:-mt-3 [&::-webkit-slider-thumb]:rounded-pill [&::-webkit-slider-thumb]:bg-accent [&::-moz-range-track]:h-1 [&::-moz-range-track]:rounded-pill [&::-moz-range-track]:bg-dark-foreground/40 [&::-moz-range-thumb]:size-7 [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:rounded-pill [&::-moz-range-thumb]:bg-accent"
      />
      <div ref={rowRef} className="flex gap-2 h-[26rem] touch-pan-y [container-type:inline-size]">
        {products.map((product, i) => {
          const e = expansion(shown, i)
          const on = i === activeIndex
          const { title, desc } = splitName(product.name)
          const volume = volumeOf(product)
          const cover = specialistCover(product, cardImage(product))
          return (
            <div
              key={product.id}
              onClick={() => settleTo(i)}
              aria-hidden={!on}
              style={{ flexGrow: 1 + EXPAND_WEIGHT * e }}
              className={`relative min-w-0 basis-0 rounded-block overflow-hidden bg-muted text-foreground ${on ? '' : 'cursor-pointer'}`}
            >
              <div className="absolute inset-0 bg-card" style={{ opacity: e }} />
              <div className="absolute inset-x-0 top-0 flex items-center justify-center p-3" style={{ height: `${100 - 48 * e}%` }}>
                {product.image && !imageErrors.has(product.id) ? (
                  <img
                    src={cover.src ?? ''}
                    alt=""
                    className={`h-full max-w-none object-contain ${cover.scene ? '' : 'mix-blend-multiply'}`}
                    style={{
                      width: cover.scene ? '100%' : `calc(14rem + (100% - 14rem) * ${e})`,
                      transform: cover.scene ? 'none' : `scale(${1.6 - 0.35 * e})`,
                      objectPosition: cover.scene ? '50% 50%' : `50% ${50 + 50 * e}%`,
                    }}
                    loading="lazy"
                    decoding="async"
                    width={cover.width}
                    height={cover.height}
                    onError={() => onImageError(product.id)}
                  />
                ) : null}
              </div>
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-3 flex flex-col items-center gap-2 font-heading font-semibold text-label text-muted-foreground tabular-nums"
                style={{ opacity: Math.max(0, 1 - 2 * e) }}
              >
                {volume && <span className="[writing-mode:vertical-rl] rotate-180 uppercase tracking-wide">{volume}</span>}
                {String(i + 1).padStart(2, '0')}
              </span>
              <div
                className={`absolute inset-x-0 bottom-0 p-4 flex flex-col gap-1 ${on ? '' : 'pointer-events-none'}`}
                style={{ width: expandedWidth, opacity: Math.max(0, 4 * e - 3) }}
              >
                <span className="font-heading font-bold uppercase leading-tight text-body">{title}</span>
                {desc && <span className="text-body-sm text-muted-foreground line-clamp-2">{desc}</span>}
                <span className="text-label uppercase tracking-wide text-muted-foreground">
                  {product.brand?.name}
                  {volume && <span className="font-semibold text-foreground tabular-nums"> · {volume}</span>}
                </span>
                <button
                  type="button"
                  tabIndex={on ? 0 : -1}
                  onClick={(ev) => {
                    ev.stopPropagation()
                    onOpen()
                  }}
                  className="ps-button mt-2 inline-flex items-center justify-center min-h-11 px-4 py-2.5 leading-tight text-balance rounded-pill bg-primary text-primary-foreground font-heading font-bold text-body-sm transition-transform duration-160 focus-visible:outline-primary"
                >
                  Открыть оптовую цену
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function clamp(value: number, max: number): number {
  return Math.min(max, Math.max(0, value))
}

function expansion(position: number, index: number): number {
  return Math.round(Math.max(0, 1 - Math.abs(position - index)) * 1000) / 1000
}

function cubicBezier(x1: number, y1: number, x2: number, y2: number): (x: number) => number {
  const cx = 3 * x1
  const bx = 3 * (x2 - x1) - cx
  const ax = 1 - cx - bx
  const cy = 3 * y1
  const by = 3 * (y2 - y1) - cy
  const ay = 1 - cy - by
  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t
  const slopeX = (t: number) => (3 * ax * t + 2 * bx) * t + cx
  return (x) => {
    let t = x
    for (let i = 0; i < 8; i++) {
      const error = sampleX(t) - x
      const slope = slopeX(t)
      if (Math.abs(error) < 1e-6 || Math.abs(slope) < 1e-6) break
      t -= error / slope
    }
    return sampleY(clamp(t, 1))
  }
}

interface IndexRowProps {
  index: number
  product: ProProduct
  selected: boolean
  onSelect: () => void
}

function IndexRow({ index, product, selected, onSelect }: IndexRowProps) {
  const { title, desc } = splitName(product.name)
  const volume = volumeOf(product)
  return (
    <li className="border-b border-dark-foreground/15">
      <button
        type="button"
        onClick={onSelect}
        aria-current={selected ? 'true' : undefined}
        className="group w-full grid grid-cols-[auto_1fr_auto] items-center gap-4 md:gap-6 px-2 -mx-2 py-4 md:py-5 min-h-11 text-left cursor-pointer rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <span className="font-heading font-semibold text-body-sm md:text-body text-accent tabular-nums w-6">
          {String(index + 1).padStart(2, '0')}
        </span>
        <span className="min-w-0">
          <span
            className={`block font-heading font-bold uppercase leading-tight text-[clamp(1.05rem,2.2vw,2.1rem)] transition-colors duration-200 motion-reduce:transition-none ${
              selected ? 'text-accent' : 'text-dark-foreground/70 group-hover:text-accent'
            }`}
          >
            {title}
          </span>
          {desc && <span className="block mt-1 text-body-sm text-dark-foreground/70">{desc}</span>}
          {product.brand && (
            <span className="block mt-1 text-label uppercase tracking-wide text-dark-foreground/60">{product.brand.name}</span>
          )}
        </span>
        <span className="font-heading font-semibold text-body text-dark-foreground/80 tabular-nums whitespace-nowrap">
          {volume}
        </span>
      </button>
    </li>
  )
}
