// Static content remains usable when optional browser capabilities are absent.
export function mediaQuery(query: string) {
  const native = typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(query) : null
  const modern = typeof native?.addEventListener === 'function' && typeof native?.removeEventListener === 'function'
  const legacy = typeof native?.addListener === 'function' && typeof native?.removeListener === 'function'
  return {
    get matches() { return native?.matches ?? (query.trim() === '(prefers-reduced-motion: reduce)') },
    addEventListener(_type: 'change', listener: (event: MediaQueryListEvent) => void) {
      if (modern) native!.addEventListener('change', listener)
      else if (legacy) native!.addListener(listener)
    },
    removeEventListener(_type: 'change', listener: (event: MediaQueryListEvent) => void) {
      if (modern) native!.removeEventListener('change', listener)
      else if (legacy) native!.removeListener(listener)
    },
  }
}

export function saveDataEnabled(): boolean {
  return typeof navigator !== 'undefined' && Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData)
}
