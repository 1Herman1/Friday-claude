/** Bound read-only UI requests, including loaders that do not implement AbortSignal. */
export async function readRequest<T>(load: (signal: AbortSignal) => Promise<T>, controller: AbortController, timeoutMs = 20000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  let onAbort: (() => void) | undefined
  try {
    return await Promise.race([
      Promise.resolve().then(() => {
        if (controller.signal.aborted) throw new DOMException('Загрузка отменена', 'AbortError')
        return load(controller.signal)
      }),
      new Promise<never>((_, reject) => {
        onAbort = () => reject(new DOMException('Загрузка отменена', 'AbortError'))
        controller.signal.addEventListener('abort', onAbort, { once: true })
        if (controller.signal.aborted) onAbort()
        timer = setTimeout(() => {
          reject(new Error('Время ожидания истекло. Проверьте соединение и повторите.'))
          controller.abort()
        }, timeoutMs)
      }),
    ])
  } finally {
    clearTimeout(timer)
    if (onAbort) controller.signal.removeEventListener('abort', onAbort)
  }
}

/** Maximum age from the last successful read when serving data during refresh or failure. */
export const MAX_STALE_READ_AGE_MS = 5 * 60 * 1000

export interface ReadSnapshot<T> {
  data: T
  /** In-memory deadline in the current performance time origin. */
  expiresAt: number
}

export function remainingReadAge(expiresAt: number): number {
  return expiresAt - performance.now()
}

export function readSnapshot<T>(data: T): ReadSnapshot<T> {
  return { data, expiresAt: performance.now() + MAX_STALE_READ_AGE_MS }
}

/** Each reader owns a cache, using the same implementation as every route slot. */
export function createReadCache<T>() {
  const cache = new Map<string, ReadSnapshot<T>>()
  return {
    cache,
    handoff: null as { from: string; to: string; revision: number } | null,
    remember(key: string, data: T, canonical: string | undefined, revision: number) {
      const snapshot = readSnapshot(data)
      cache.delete(key)
      cache.set(key, snapshot)
      if (canonical && canonical !== key) {
        cache.delete(canonical)
        cache.set(canonical, snapshot)
        this.handoff = { from: key, to: canonical, revision }
      }
      while (cache.size > 8) cache.delete(cache.keys().next().value!)
    },
  }
}
