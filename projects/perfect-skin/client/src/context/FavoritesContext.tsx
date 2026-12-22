import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, ReactNode } from 'react'

interface FavoritesContextType {
  slugs: Set<string>
  count: number
  error: string | null
  readStatus: 'ready' | 'unknown'
  refreshStorage: () => void
  isFavorite: (slug: string) => boolean
  toggle: (slug: string) => void
  remove: (slug: string) => void
  rename: (from: string, to: string) => boolean
  clear: () => void
}

const FavoritesContext = createContext<FavoritesContextType | null>(null)
const STORAGE_KEY = 'ps_favorites'
const LIMIT = 57
const UNREADABLE_STORAGE = 'Не удалось прочитать избранное. Сохранённые товары не изменены.'
const NO_SLUGS = new Set<string>()

type StorageSnapshot = { status: 'ready'; slugs: Set<string> } | { status: 'unknown' }

function loadFromStorage(): StorageSnapshot {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    const parsed: unknown = stored === null ? [] : JSON.parse(stored)
    if (!Array.isArray(parsed) || parsed.some(slug => typeof slug !== 'string')) return { status: 'unknown' }
    return { status: 'ready', slugs: new Set(parsed.slice(0, LIMIT)) }
  } catch {
    return { status: 'unknown' }
  }
}

function saveToStorage(slugs: Set<string>): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(slugs).slice(0, LIMIT)))
}

export function FavoritesProvider({ children }: { children: ReactNode }) {
  const [snapshot, setSnapshot] = useState(loadFromStorage)
  const current = useRef(snapshot)
  const [writeError, setWriteError] = useState<string | null>(null)

  const publish = useCallback((next: StorageSnapshot) => {
    const previous = current.current
    if (previous.status === 'unknown' && next.status === 'unknown') return
    if (previous.status === 'ready' && next.status === 'ready' && previous.slugs.size === next.slugs.size) {
      const newOrder = Array.from(next.slugs)
      if (Array.from(previous.slugs).every((slug, index) => slug === newOrder[index])) return
    }
    current.current = next
    setSnapshot(next)
  }, [])

  const refreshStorage = useCallback(() => { publish(loadFromStorage()) }, [publish])

  const readForMutation = useCallback(() => {
    if (current.current.status === 'unknown') return null
    const latest = loadFromStorage()
    publish(latest)
    return latest.status === 'ready' ? latest.slugs : null
  }, [publish])

  const commit = useCallback((next: Set<string>) => {
    try {
      saveToStorage(next)
      publish({ status: 'ready', slugs: next })
      setWriteError(null)
      return true
    } catch {
      setWriteError('Не удалось сохранить избранное. Изменения не применены. Попробуйте ещё раз.')
      return false
    }
  }, [publish])

  // Синхронизируем вкладки через window 'storage'
  useEffect(() => {
    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY || event.key === null) refreshStorage()
    }

    window.addEventListener('storage', handleStorageChange)
    return () => window.removeEventListener('storage', handleStorageChange)
  }, [refreshStorage])

  const readStatus = snapshot.status
  const slugs = snapshot.status === 'ready' ? snapshot.slugs : NO_SLUGS
  const error = readStatus === 'unknown' ? UNREADABLE_STORAGE : writeError
  const count = slugs.size

  const isFavorite = useCallback((slug: string) => slugs.has(slug), [slugs])

  const toggle = useCallback((slug: string) => {
    const saved = readForMutation()
    if (!saved) return
    const next = new Set(saved)
    if (next.has(slug)) {
      next.delete(slug)
    } else {
      if (next.size >= LIMIT) return
      next.add(slug)
    }
    commit(next)
  }, [commit, readForMutation])

  const remove = useCallback((slug: string) => {
    const saved = readForMutation()
    if (!saved) return
    const next = new Set(saved)
    next.delete(slug)
    commit(next)
  }, [commit, readForMutation])

  // Товар сменил адрес: заменяем запись на новый slug, сохраняя место в списке
  const rename = useCallback((from: string, to: string) => {
    const prev = readForMutation()
    if (!prev) return false
    if (from === to) return true
    if (!prev.has(from)) return false
    const next = new Set<string>()
    prev.forEach(s => {
      if (s === from) next.add(to)
      else if (s !== to) next.add(s)
    })
    return commit(next)
  }, [commit, readForMutation])

  const clear = useCallback(() => {
    if (readForMutation()) commit(new Set())
  }, [commit, readForMutation])

  const value = useMemo(
    () => ({ slugs, count, error, readStatus, refreshStorage, isFavorite, toggle, remove, rename, clear }),
    [slugs, count, error, readStatus, refreshStorage, isFavorite, toggle, remove, rename, clear]
  )

  return (
    <FavoritesContext.Provider value={value}>
      {children}
    </FavoritesContext.Provider>
  )
}

export function useFavorites(): FavoritesContextType {
  const context = useContext(FavoritesContext)
  if (!context) {
    throw new Error('useFavorites must be used within FavoritesProvider')
  }
  return context
}
