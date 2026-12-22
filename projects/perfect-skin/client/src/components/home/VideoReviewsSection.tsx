import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Link } from 'react-router-dom'
import { fetchVideoReviews, type PublicVideoReview } from '@/lib/admin-api'
import { isDemoVideoReviewsBuild } from '@/lib/demo-mode'
import { useHomeList } from '@/hooks/useHomeList'
import { LoadingState, Skeleton, LoadError } from '@/components/loading/LoadingState'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { dataConnection } from '@/lib/media-policy'
import { SectionHeader } from '@/components/home/SectionHeader'
import { IconArrowRight, IconPause, IconPlay, IconVolume, IconVolumeOff } from '@/components/icons'

const MIN_REVIEWS = 3
const MAX_REVIEWS = 12
const SWIPE_MIN_PX = 40
const SWIPE_MIN_SPEED = 0.3
const EASE_OUT = 'cubic-bezier(0.23,1,0.32,1)'

type Slot = { x: number; depth: number; rot: number; scale: number; veil: number; layer: number }
type Layout = { steps: Slot[]; far: Slot }
type Pose = { transform: string; opacity: number; veil: number; layer: number; hidden: boolean }
type Seam = { timers: number[]; frames: number[] }
type VideoList = { items: PublicVideoReview[]; demo: boolean; mockup: boolean }

// Объёмное кольцо: x — % ширины слайда, depth — доля --vr-w, rot — градусы
const RING: Layout = {
  steps: [
    { x: 0, depth: 0, rot: 0, scale: 1, veil: 0, layer: 40 },
    { x: 72, depth: 0.3, rot: 25, scale: 0.92, veil: 0.35, layer: 30 },
    { x: 130, depth: 0.65, rot: 38, scale: 0.84, veil: 0.55, layer: 20 },
    { x: 176, depth: 1.05, rot: 48, scale: 0.76, veil: 0.75, layer: 10 },
  ],
  far: { x: 195, depth: 1.5, rot: 56, scale: 0.68, veil: 0.75, layer: 0 },
}

// Плоская раскладка для prefers-reduced-motion
const FLAT: Layout = {
  steps: [
    { x: 0, depth: 0, rot: 0, scale: 1, veil: 0, layer: 40 },
    { x: 62, depth: 0, rot: 0, scale: 0.84, veil: 0.35, layer: 30 },
    { x: 112, depth: 0, rot: 0, scale: 0.7, veil: 0.55, layer: 20 },
    { x: 152, depth: 0, rot: 0, scale: 0.58, veil: 0.75, layer: 10 },
  ],
  far: { x: 176, depth: 0, rot: 0, scale: 0.48, veil: 0.75, layer: 0 },
}

const CONTROL =
  'inline-flex size-11 items-center justify-center rounded-pill bg-dark/70 text-dark-foreground backdrop-blur-sm hover:bg-dark/85 transition-transform duration-160 ease-out active:scale-100 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-card'

const ARROW =
  'inline-flex size-12 shrink-0 items-center justify-center rounded-pill border border-primary text-primary hover:bg-primary hover:text-primary-foreground transition-transform duration-160 ease-out active:scale-100 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

async function loadDemoVideos(): Promise<PublicVideoReview[]> {
  if (import.meta.env.VITE_PRIVATE_PREVIEW !== '1' || import.meta.env.VITE_API_MODE !== 'snapshot') return []
  return (await import('@/lib/home-demo')).DEMO_VIDEOS.map((item, index) => ({
    ...item,
    authorName: `Тестовый ролик ${index + 1}`,
    caption: 'Техническое демо карусели. Не отзыв покупателя.',
    product: null,
  }))
}

async function loadVideoReviews(signal: AbortSignal): Promise<VideoList> {
  if (isDemoVideoReviewsBuild()) return { items: await loadDemoVideos(), demo: true, mockup: true }
  const { items } = await fetchVideoReviews({ limit: MAX_REVIEWS }, signal)
  const real = items.filter((item) => item.mp4Url && item.posterUrl).slice(0, MAX_REVIEWS)
  return { items: real, demo: false, mockup: false }
}

/** Позиция слайда относительно активного по кругу: -n/2 < rel <= n/2 */
function relativeIndex(index: number, active: number, n: number): number {
  const rel = (((index - active) % n) + n) % n
  return rel > n / 2 ? rel - n : rel
}

function slotTransform(slot: Slot, sign: number): string {
  return `translateX(calc(${sign * slot.x}% * var(--vr-spread, 1))) translateZ(calc(var(--vr-w) * ${-slot.depth})) rotateY(${sign * slot.rot}deg) scale(${slot.scale})`
}

function pose(rel: number, n: number, maxVisible: number, reduced: boolean): Pose {
  const dist = Math.abs(rel)
  const hidden = dist > maxVisible || (n % 2 === 0 && dist === n / 2)
  const layout = reduced ? FLAT : RING
  const slot = hidden ? layout.far : layout.steps[dist]
  return {
    transform: slotTransform(slot, rel < 0 ? -1 : 1),
    opacity: hidden ? 0 : 1,
    veil: slot.veil,
    layer: slot.layer,
    hidden,
  }
}

function writePose(el: HTMLDivElement, target: Pose) {
  el.style.transform = target.transform
  el.style.opacity = String(target.opacity)
}

function cancelSeam(seam: Seam) {
  seam.timers.forEach((id) => window.clearTimeout(id))
  seam.frames.forEach((id) => cancelAnimationFrame(id))
  seam.timers = []
  seam.frames = []
}

// Recycle through the rear of the ring without disabling interpolation or changing identity.
function crossSeam(el: HTMLDivElement, seam: Seam, target: Pose) {
  el.style.transition = `transform 160ms ${EASE_OUT}, opacity 160ms ${EASE_OUT}`
  el.style.transform = slotTransform({ ...RING.far, x: 0, depth: 2, rot: 0 }, 1)
  el.style.opacity = '0'
  seam.timers.push(window.setTimeout(() => {
    seam.timers = []
    el.style.transition = `transform 240ms ${EASE_OUT}, opacity 240ms ${EASE_OUT}`
    writePose(el, target)
  }, 160))
}

const VIDEO_FRAME = 'h-[calc(var(--vr-w)*16/9)] [--vr-w:14rem] md:[--vr-w:66.666667vw] md:[--vr-spread:0.5] md:h-[calc(var(--vr-w)*9/16)]'
const VIDEO_DETAILS = 'mx-auto mt-6 grid max-w-[34rem] grid-cols-2 items-center gap-x-3 gap-y-4 md:grid-cols-[auto_minmax(0,1fr)_auto] md:items-start md:gap-6'

function VideoReviewsSkeleton() {
  return (
    <LoadingState label="Загрузка отзывов">
      <div className={VIDEO_FRAME}>
        <Skeleton className="mx-auto h-full w-[var(--vr-w)]" />
      </div>
      <div className={VIDEO_DETAILS}>
        <Skeleton className="size-12 rounded-pill row-start-2 md:row-start-1" />
        <div className="col-span-2 row-start-1 space-y-2 md:col-span-1 md:col-start-2">
          <Skeleton className="mx-auto h-5 w-10" />
          <Skeleton className="mx-auto h-6 w-1/2" />
          <Skeleton className="mx-auto h-5 w-3/4" />
        </div>
        <Skeleton className="size-12 rounded-pill row-start-2 justify-self-end md:col-start-3 md:row-start-1" />
      </div>
    </LoadingState>
  )
}

function VideoCoverflow({ items, demo }: { items: PublicVideoReview[]; demo: boolean }) {
  const n = items.length
  const [active, setActive] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [muted, setMuted] = useState(true)
  const [manualStart, setManualStart] = useState<number | null>(null)
  const [inView, setInView] = useState(false)
  const [tabVisible, setTabVisible] = useState(!document.hidden)
  const [saveData] = useState(() => Boolean(dataConnection()?.saveData))
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const canObserve = typeof IntersectionObserver === 'function'
  const reduced = reducedMotion || !canObserve
  const isWide = useMediaQuery('(min-width: 1280px)')
  const isTablet = useMediaQuery('(min-width: 768px)')
  const maxVisible = isWide ? 3 : isTablet ? 2 : 1

  const noAutoplay = reduced || saveData
  const mountVideo = !noAutoplay || manualStart === active

  const sceneRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const playRequestRef = useRef<{ video: HTMLVideoElement; token: symbol } | null>(null)
  const setVideoRef = useCallback((video: HTMLVideoElement | null) => {
    const previous = videoRef.current
    if (previous && previous !== video) previous.pause()
    videoRef.current = video
  }, [])
  const slideRefs = useRef<(HTMLDivElement | null)[]>([])
  const seams = useRef<Seam[]>(Array.from({ length: n }, () => ({ timers: [], frames: [] })))
  const prevSlotsRef = useRef<number[]>([])
  const swipeStart = useRef<{ pointerId: number; x: number; y: number; t: number } | null>(null)
  const swiped = useRef(false)

  useEffect(() => () => seams.current.forEach(cancelSeam), [])

  const goTo = (index: number) => {
    const focused = document.activeElement
    if (focused instanceof HTMLElement && slideRefs.current[active]?.contains(focused)) {
      sceneRef.current?.focus({ preventScroll: true })
    }
    setActive(((index % n) + n) % n)
    setManualStart(null)
  }

  const togglePlay = () => {
    if (!mountVideo) {
      setManualStart(active)
      setPlaying(true)
      return
    }
    setPlaying((value) => !value)
  }

  useEffect(() => {
    const scene = sceneRef.current
    if (!scene || !canObserve) return
    const observer = new IntersectionObserver(([entry]) => setInView(entry.intersectionRatio >= 0.5), {
      threshold: 0.5,
    })
    observer.observe(scene)
    return () => observer.disconnect()
  }, [canObserve])

  useEffect(() => {
    const onVisibility = () => setTabVisible(!document.hidden)
    const onPageHide = () => setTabVisible(false)
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', onPageHide)
    window.addEventListener('pageshow', onVisibility)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', onPageHide)
      window.removeEventListener('pageshow', onVisibility)
    }
  }, [])

  useLayoutEffect(() => {
    if (videoRef.current) videoRef.current.muted = muted
  }, [active, mountVideo, muted])

  useLayoutEffect(() => {
    const video = videoRef.current
    if (!video) return
    let owned = true
    const request = { video, token: Symbol() }
    if (playing && (canObserve ? inView : manualStart === active) && tabVisible) {
      playRequestRef.current = request
      video.play().then(() => {
        if (!owned && playRequestRef.current?.video !== video) video.pause()
      }, (error: unknown) => {
        if (owned && error instanceof Error && error.name === 'NotAllowedError') setPlaying(false)
      })
    }
    else video.pause()
    return () => {
      owned = false
      if (playRequestRef.current?.token === request.token) playRequestRef.current = null
      video.pause()
    }
  }, [active, mountVideo, playing, inView, tabVisible, canObserve, manualStart])

  useLayoutEffect(() => {
    const rels = Array.from({ length: n }, (_, i) => relativeIndex(i, active, n))
    const prev = prevSlotsRef.current
    prevSlotsRef.current = rels
    rels.forEach((rel, i) => {
      const el = slideRefs.current[i]
      if (!el) return
      const seam = seams.current[i] ??= { timers: [], frames: [] }
      cancelSeam(seam)
      el.style.transition = ''
      const target = pose(rel, n, maxVisible, reduced)
      const crossed = prev.length === n && Math.abs(rel - prev[i]) > n / 2
      if (!crossed || reduced) {
        writePose(el, target)
        return
      }
      crossSeam(el, seam, target)
    })
  }, [active, n, maxVisible, reduced, items])

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    goTo(active + (event.key === 'ArrowRight' ? 1 : -1))
  }

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary || event.button !== 0) return
    swiped.current = false
    swipeStart.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, t: event.timeStamp }
  }

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const start = swipeStart.current
    if (!start || start.pointerId !== event.pointerId) return
    swipeStart.current = null
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (Math.abs(dx) <= Math.abs(dy)) return
    const speed = Math.abs(dx) / Math.max(event.timeStamp - start.t, 1)
    if (Math.abs(dx) > SWIPE_MIN_PX || speed > SWIPE_MIN_SPEED) {
      swiped.current = true
      goTo(active + (dx < 0 ? 1 : -1))
    }
  }

  const onMediaTap = () => {
    if (swiped.current) {
      swiped.current = false
      return
    }
    togglePlay()
  }

  const current = items[active]

  return (
    <div onKeyDown={onKeyDown}>
      <div
        ref={sceneRef}
        role="region"
        aria-roledescription="карусель"
        aria-label="Видеоотзывы"
        tabIndex={0}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => { swipeStart.current = null }}
        className={`relative mx-auto touch-pan-y select-none rounded-block ${VIDEO_FRAME} [perspective:calc(var(--vr-w)*4)] [perspective-origin:50%_50%] motion-reduce:[perspective:none] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring`}
      >
        {items.map((item, index) => {
          const isActive = index === active
          const pos = pose(relativeIndex(index, active, n), n, maxVisible, reduced)
          const label = `${demo ? 'DEMO. Не отзыв покупателя. ' : ''}Видеоотзыв: ${item.authorName}${item.product ? `, ${item.product.name}` : ''}`
          return (
            <div
              key={item.id}
              ref={(el) => {
                slideRefs.current[index] = el
              }}
              role="group"
              aria-roledescription="слайд"
              aria-label={`${index + 1} из ${n}`}
              aria-hidden={isActive ? undefined : true}
              style={{ zIndex: pos.layer }}
              data-review-id={item.id}
              data-active={isActive}
              className={`absolute top-0 left-[calc(50%_-_var(--vr-w)/2)] w-[var(--vr-w)] aspect-[9/16] md:aspect-video overflow-hidden rounded-block bg-muted origin-center shadow-[0_24px_48px_-24px_rgb(20_32_46_/_0.45)] [backface-visibility:hidden] transition-[transform,opacity] duration-[400ms] ease-out motion-reduce:transition-none ${pos.hidden ? 'pointer-events-none' : ''}`}
            >
              {isActive && mountVideo ? (
                <video
                  ref={setVideoRef}
                  muted={muted}
                  playsInline
                  loop
                  preload="metadata"
                  poster={item.posterUrl}
                  aria-label={label}
                  onClick={onMediaTap}
                  className="h-full w-full object-contain"
                >
                  {item.webmUrl && <source src={item.webmUrl} type="video/webm" />}
                  <source src={item.mp4Url} type="video/mp4" />
                </video>
              ) : (
                <img
                  src={item.posterUrl}
                  alt=""
                  loading="lazy"
                  onClick={isActive ? onMediaTap : undefined}
                  className="h-full w-full object-contain"
                />
              )}

              {demo && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-3 left-3 rounded-pill bg-dark/70 px-3 py-1.5 font-heading text-label font-semibold uppercase tracking-wide text-dark-foreground backdrop-blur-sm"
                >
                  Тестовый ролик · DEMO
                </span>
              )}

              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-background transition-opacity duration-[400ms] ease-out motion-reduce:transition-none"
                style={{ opacity: pos.veil }}
              />

              {!isActive && !pos.hidden && (
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label={`Показать отзыв ${index + 1}: ${item.authorName}`}
                  onClick={() => goTo(index)}
                  className="absolute inset-0 z-[5] cursor-pointer"
                />
              )}

              {isActive && mountVideo && (
                <div className="absolute top-3 right-3 z-10 flex gap-2">
                  <button
                    type="button"
                    onClick={togglePlay}
                    aria-label={playing ? 'Поставить на паузу' : 'Воспроизвести'}
                    className={CONTROL}
                  >
                    {playing ? <IconPause size={20} /> : <IconPlay size={20} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMuted((value) => !value)}
                    aria-label={muted ? 'Включить звук' : 'Выключить звук'}
                    aria-pressed={!muted}
                    className={CONTROL}
                  >
                    {muted ? <IconVolumeOff size={20} /> : <IconVolume size={20} />}
                  </button>
                </div>
              )}

              {isActive && !mountVideo && (
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label="Воспроизвести отзыв"
                  className="absolute left-1/2 top-1/2 z-10 inline-flex size-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-pill bg-dark/70 text-dark-foreground backdrop-blur-sm hover:bg-dark/85 transition-transform duration-160 ease-out active:scale-100 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-card"
                >
                  <IconPlay size={24} />
                </button>
              )}
            </div>
          )
        })}
      </div>

      <div className="container-app">
        <div className={VIDEO_DETAILS}>
          <button
            type="button"
            aria-label="Предыдущий отзыв"
            onClick={() => goTo(active - 1)}
            className={`${ARROW} row-start-2 justify-self-start md:col-start-1 md:row-start-1`}
          >
            <IconArrowRight size={20} className="rotate-180" />
          </button>
          <div
            key={active}
            className="col-span-2 row-start-1 text-center md:col-span-1 md:col-start-2 animate-[fadeIn_200ms_ease-out] motion-reduce:animate-none"
          >
            <p className="font-heading text-body-sm font-semibold tabular-nums text-muted-foreground">
              {active + 1} / {n}
            </p>
            <p className="mt-2 font-heading text-body font-semibold text-foreground">{current.authorName}</p>
            {current.caption && (
              <p className="mt-1 text-body-sm leading-body text-muted-foreground line-clamp-2">{current.caption}</p>
            )}
            {current.product && (
              <Link
                to={`/product/${current.product.slug}`}
                className="ps-button ps-button--outline mt-3 inline-flex min-h-11 items-center gap-2 rounded-pill border border-border-strong px-4 text-body-sm font-semibold text-primary hover:bg-primary/5 transition-transform duration-160 ease-out motion-reduce:transition-none"
              >
                {current.product.name} <span aria-hidden="true">→</span>
              </Link>
            )}
          </div>
          <button
            type="button"
            aria-label="Следующий отзыв"
            onClick={() => goTo(active + 1)}
            className={`${ARROW} row-start-2 justify-self-end md:col-start-3 md:row-start-1`}
          >
            <IconArrowRight size={20} />
          </button>
        </div>
        <p className="sr-only" aria-live="polite">
          Отзыв {active + 1} из {n}{demo ? ' (пример)' : ''}: {current.authorName}
        </p>
      </div>
    </div>
  )
}

export function VideoReviewsSection() {
  const {data: list, loading, error, retry} = useHomeList<VideoList>(loadVideoReviews)
  if (!list && !loading && error?.code === 'SNAPSHOT_CONTENT_UNAVAILABLE') return null
  if (list ? list.items.length < MIN_REVIEWS : !loading && !error) return null

  return (
    <section aria-labelledby="home-video-title" className="overflow-x-clip bg-background py-10 md:py-14">
      <div className="container-app">
        <div className="flex justify-center text-center">
        <SectionHeader
          eyebrow="Отзывы"
          title={list?.demo ? 'Тестовые ролики' : 'Покупатели о средствах'}
          titleId="home-video-title"
          sub={list?.demo ? 'Техническое демо карусели. Не отзывы покупателей.' : 'Показывают средства, которыми пользуются, и рассказывают, как они подошли коже.'}
        />
        </div>
        {!list && error && <LoadError error={error} retry={error.code === 'SNAPSHOT_CONTENT_UNAVAILABLE' ? undefined : retry} />}
        {!list && loading && <VideoReviewsSkeleton />}
        {list?.mockup && (
          <p className="-mt-4 mb-8 text-body-sm text-muted-foreground">
            Закрытое превью · тестовые ролики, настоящие отзывы появятся позже
          </p>
        )}
      </div>
      {list && <VideoCoverflow items={list.items} demo={list.demo} />}
    </section>
  )
}
