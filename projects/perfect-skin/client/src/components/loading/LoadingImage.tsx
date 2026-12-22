import {
  Children, isValidElement, useLayoutEffect, useRef, useState,
  type ImgHTMLAttributes, type ReactNode, type SourceHTMLAttributes,
} from 'react'

type ImageProps = ImgHTMLAttributes<HTMLImageElement> & { sources?: ReactNode }
type PictureSource = Pick<SourceHTMLAttributes<HTMLSourceElement>, 'srcSet' | 'sizes' | 'media' | 'type' | 'width' | 'height'>

function pictureSources(children: ReactNode): PictureSource[] {
  const sources: PictureSource[] = []
  Children.forEach(children, child => {
    if (!isValidElement<PictureSource & { children?: ReactNode }>(child)) return
    if (child.type === 'source') {
      const { srcSet, sizes, media, type, width, height } = child.props
      sources.push({ srcSet, sizes, media, type, width, height })
    } else if (child.props.children) {
      sources.push(...pictureSources(child.props.children))
    }
  })
  return sources
}

function subscribeToMediaQuery(query: MediaQueryList, change: () => void) {
  if (typeof query.addEventListener === 'function' && typeof query.removeEventListener === 'function') {
    query.addEventListener('change', change)
    return () => query.removeEventListener('change', change)
  }
  if (typeof query.addListener === 'function' && typeof query.removeListener === 'function') {
    query.addListener(change)
    return () => query.removeListener(change)
  }
}

/** Keep the image's exact aspect box through network, decode, and failure. No per-image live region. */
export function LoadingImage(props: ImageProps) {
  const [selection, setSelection] = useState(0)
  const sources = pictureSources(props.sources)
  const mediaQueries = JSON.stringify(sources.map(source => source.media).filter(Boolean))
  const candidateSets = [props.srcSet, ...sources.map(source => source.srcSet)]
  const tracksViewport = candidateSets.some(set => /\s\d+w(?:\s*,|\s*$)/.test(set ?? ''))
  const tracksDensity = tracksViewport || candidateSets.some(set => /\s[\d.]+x(?:\s*,|\s*$)/.test(set ?? ''))

  useLayoutEffect(() => {
    const invalidate = () => setSelection(value => value + 1)
    const queries: string[] = JSON.parse(mediaQueries)
    const stopWatching = typeof matchMedia === 'function'
      ? queries.map(query => subscribeToMediaQuery(matchMedia(query), invalidate))
      : []

    let stopDensity: (() => void) | undefined
    const watchDensity = () => {
      stopDensity = subscribeToMediaQuery(matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`), () => {
        stopDensity?.()
        watchDensity()
        invalidate()
      })
    }
    if (tracksDensity && typeof matchMedia === 'function') watchDensity()
    if (tracksViewport) window.addEventListener('resize', invalidate)
    return () => {
      for (const stop of stopWatching) stop?.()
      stopDensity?.()
      if (tracksViewport) window.removeEventListener('resize', invalidate)
    }
  }, [mediaQueries, tracksDensity, tracksViewport])

  // While a new candidate is pending, currentSrc can still refer to the old decoded image.
  const identity = JSON.stringify([props.src, props.srcSet, props.sizes, sources, selection])
  return <LoadingImageRequest key={identity} {...props} />
}

function LoadingImageRequest({ src, className = '', alt = '', onLoad, onError, sources, ...props }: ImageProps) {
  const ref = useRef<HTMLImageElement>(null)
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>('loading')

  useLayoutEffect(() => {
    const image = ref.current
    if (!image) return
    let active = true
    let generation = 0
    let finished = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const finish = () => {
      finished = true
      clearTimeout(timer)
      observer?.disconnect()
    }
    const fail = () => {
      generation++
      finish()
      if (active) setPhase('error')
    }
    const settle = async () => {
      if (!image.naturalWidth) {
        fail()
        return
      }
      const attempt = ++generation
      const source = image.currentSrc
      try {
        await image.decode?.()
      } catch {
        // A decoded/renderable fallback may still exist after source selection.
      }
      if (active && generation === attempt && source === image.currentSrc) {
        finish()
        setPhase(image.naturalWidth ? 'ready' : 'error')
      }
    }
    const start = () => {
      if (active && !finished && timer === undefined) timer = setTimeout(fail, 20000)
    }

    image.addEventListener('load', settle)
    image.addEventListener('error', fail)
    const observer = props.loading !== 'lazy' || typeof IntersectionObserver !== 'function'
      ? null
      : new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting && entry.intersectionRatio > 0)) {
          start()
          observer?.disconnect()
        }
      // Require positive overlap. A positive threshold also reports entry after edge-only contact.
      }, { threshold: Number.EPSILON })
    observer?.observe(image)
    if (props.loading !== 'lazy') start()
    if (image.complete && image.currentSrc) {
      if (image.naturalWidth) void settle()
      else fail()
    }
    return () => {
      active = false
      clearTimeout(timer)
      observer?.disconnect()
      image.removeEventListener('load', settle)
      image.removeEventListener('error', fail)
    }
  }, [props.loading])

  const failedLabel = phase === 'error' && alt ? `${alt} — Изображение недоступно` : undefined
  return (
    <span className="relative block" aria-busy={phase === 'loading'} data-image-state={phase}>
      <picture>{sources}<img {...props} ref={ref} src={src} alt={alt} decoding="async" onLoad={onLoad} onError={onError}
        className={`${className} ${phase === 'ready' ? '' : 'invisible'}`} /></picture>
      {phase !== 'ready' && <span aria-hidden={!failedLabel || undefined} role={failedLabel ? 'img' : undefined} aria-label={failedLabel}
        className="absolute inset-0 bg-muted rounded-media flex items-center justify-center p-4 text-center text-sm text-muted-foreground">
        {phase === 'error' ? 'Изображение недоступно' : null}
      </span>}
    </span>
  )
}
