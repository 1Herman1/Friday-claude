import { createElement, lazy, type ComponentType } from 'react'

const MODULE_DEADLINE_MS = 18_000
const MAX_RETRY_SLOTS = 2

class RouteLoadError extends Error {
  constructor(readonly original: unknown, readonly retry?: () => void) {
    super(original instanceof Error ? original.message : 'Route module failed to load')
  }
}

function loadWithDeadline<T>(load: (signal: AbortSignal) => Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const controller = new AbortController()
    let settled = false
    const finish = (settle: () => void) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      controller.abort()
      settle()
    }
    const timer = setTimeout(() => {
      finish(() => reject(new Error('Route module did not finish loading')))
    }, MODULE_DEADLINE_MS)

    // Native imports can outlive this deadline. Observe both eventual outcomes.
    Promise.resolve().then(() => load(controller.signal)).then(
      value => finish(() => resolve(value)),
      error => finish(() => reject(error)),
    )
  })
}

function loadRetryStyle(url: URL, signal: AbortSignal) {
  const links = [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')]
  if (links.some(link => {
    if (!link.sheet || !link.href) return false
    const existing = new URL(link.href)
    if (existing.origin !== url.origin || existing.pathname !== url.pathname) return false
    // A failed link can still have an empty or unreadable CSSStyleSheet.
    try {
      return link.sheet.cssRules.length > 0
    } catch {
      return false
    }
  })) return
  return new Promise<void>((resolve, reject) => {
    const link = document.createElement('link')
    const nonce = document.querySelector<HTMLMetaElement>('meta[property="csp-nonce"]')
    link.rel = 'stylesheet'
    link.crossOrigin = ''
    link.href = url.href
    if (nonce) link.nonce = nonce.nonce || nonce.content
    const cleanup = () => {
      signal.removeEventListener('abort', onAbort)
      link.removeEventListener('load', onLoad)
      link.removeEventListener('error', onError)
    }
    const onLoad = () => {
      cleanup()
      resolve()
    }
    const fail = (error: Error) => {
      cleanup()
      link.remove()
      reject(error)
    }
    const onError = () => fail(new Error('Route stylesheet failed to load'))
    const onAbort = () => fail(new DOMException('Route stylesheet cancelled', 'AbortError'))
    if (signal.aborted) {
      onAbort()
      return
    }
    signal.addEventListener('abort', onAbort, { once: true })
    link.addEventListener('load', onLoad, { once: true })
    link.addEventListener('error', onError, { once: true })
    document.head.append(link)
  })
}

/** Only the build transform supplies executable paths, as a finite slot list. */
export async function importRouteRetry(urls: string[], attempt: number, styles: string[], signal: AbortSignal) {
  const href = urls[attempt - 1]
  if (!href) throw new Error('No route recovery slot remains')
  const url = new URL(href, window.location.origin)
  const slot = url.pathname.split('/').at(-2)?.match(/^__route_retry_([12])$/)?.[1]
  if (!slot || url.origin !== window.location.origin) throw new Error('Invalid route recovery slot')
  await Promise.all(styles.map(style => {
    const css = new URL(style, window.location.origin)
    css.searchParams.set('route-retry', slot)
    return loadRetryStyle(css, signal)
  }))
  if (signal.aborted) throw new DOMException('Route module cancelled', 'AbortError')
  return import(/* @vite-ignore */ url.href)
}

type LazyLoader<T> = (attempt: number, signal: AbortSignal) => Promise<{ default: T }>

// Match React.lazy's component constraint and infer the wrapped component's props.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function retryableLazy<T extends ComponentType<any>>(load: LazyLoader<T>) {
  return retryableLazyWithSlots(MAX_RETRY_SLOTS, load)
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function retryableLazyWithSlots<T extends ComponentType<any>>(maxRetries: number, load: LazyLoader<T>) {
  let attempt = 0
  const createPage = () => {
    const slot = attempt
    const page = lazy(() => loadWithDeadline(async signal => {
      const module = await load(slot, signal)
      if (module.default == null) throw new Error('Route module is missing its component export')
      return module
    }).catch(error => {
      throw new RouteLoadError(error, slot < maxRetries ? () => {
        if (Page !== page) return
        attempt++
        Page = createPage()
      } : undefined)
    }))
    return page
  }
  let Page = createPage()
  return function RetryablePage(props: React.ComponentPropsWithRef<T>) {
    return createElement(Page, props)
  }
}

export function canRetryRoute(error: unknown) {
  return error instanceof RouteLoadError && error.retry !== undefined
}

export function retryRejectedChunks(error: unknown) {
  if (error instanceof RouteLoadError) error.retry?.()
}
