import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, ReactNode } from 'react'
import { cartApi, cartOwnerContext, isLiveCart, usesCartOwnerContext } from '@/lib/cart-api'
import { ApiError } from '@/lib/api'
import { useAuth } from './AuthContext'
import type { Cart } from '@/types/api'

interface CartContextType {
  cart: Cart | null
  isLoading: boolean
  loadError: string | null
  readError: Error | null
  writeError: string | null
  getWriteError: () => string | null
  count: number
  addItem: (variantId: string, quantity: number) => Promise<void>
  updateItem: (itemId: string, quantity: number) => Promise<void>
  removeItem: (itemId: string) => Promise<void>
  refresh: () => Promise<void>
}

const CartContext = createContext<CartContextType | null>(null)

const REQUEST_TIMEOUT_MS = 10_000
const UNKNOWN_WRITE = 'Нет подтверждения изменения корзины. Изменения приостановлены.'

type WriteOutcome = { settledOnServer: boolean }

// These cart errors are emitted before writing the requested item change.
const ITEM_REJECTIONS: ReadonlyMap<string, number> = new Map([
  ['OWNER_CONTEXT_REQUIRED', 428],
  ['OWNER_CONTEXT_INVALID', 400],
  ['OWNER_CONTEXT_CHANGED', 409],
  ['VALIDATION_ERROR', 400],
  ['UNAUTHORIZED', 401],
  ['PRO_ONLY', 403],
  ['VARIANT_NOT_FOUND', 404],
  ['CART_ITEM_NOT_FOUND', 404],
  ['ITEM_NOT_FOUND', 404], // Snapshot cart
  ['ITEM_UNAVAILABLE', 409],
  ['CART_ITEM_LIMIT', 409],
  ['OUT_OF_STOCK', 409],
  ['RATE_LIMITED', 429],
])

type CartLifetime = {
  tail: Promise<void>
  transports: Map<AbortController, WriteOutcome | null>
}

function createWriteGate() {
  let pending: WriteOutcome | null = null
  const listeners = new Set<() => void>()
  return {
    getPending: () => pending,
    getError: () => pending ? UNKNOWN_WRITE : null,
    setPending(outcome: WriteOutcome | null) {
      if (pending === outcome) return
      pending = outcome
      listeners.forEach(listener => listener())
    },
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
  }
}

// The client-rendered document must retain unknown outcomes even if its
// AuthProvider is replaced. A provider remount is not server reconciliation.
const documentWriteGate = createWriteGate()

function unknownWriteError() {
  return new ApiError(0, 'CART_WRITE_UNCONFIRMED', UNKNOWN_WRITE)
}

function changedSessionError() {
  return new ApiError(0, 'CART_SESSION_CHANGED', 'Сессия изменилась. Проверьте корзину.')
}

function inactiveProviderError() {
  return new ApiError(0, 'CART_PROVIDER_INACTIVE', 'Корзина закрыта')
}

function requireSnapshot(cart: Cart): Cart {
  if (!cart || !Array.isArray(cart.items) || !Number.isInteger(cart.itemsCount)) {
    throw new ApiError(0, 'CART_INVALID_SNAPSHOT', 'Сервер не вернул состояние корзины')
  }
  return cart
}

async function beforeDeadline<T>(request: Promise<T>, timeoutMs: number, signal: AbortSignal): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  let onAbort: (() => void) | undefined
  try {
    return await Promise.race([
      request,
      new Promise<never>((_, reject) => {
        onAbort = () => reject(inactiveProviderError())
        signal.addEventListener('abort', onAbort, { once: true })
        if (signal.aborted) onAbort()
        timer = setTimeout(() => reject(new ApiError(0, 'CART_TIMEOUT', 'Сервер не ответил вовремя')), timeoutMs)
      }),
    ])
  } finally {
    clearTimeout(timer)
    if (onAbort) signal.removeEventListener('abort', onAbort)
  }
}

export function CartProvider({ children, requestTimeoutMs = REQUEST_TIMEOUT_MS }: {
  children: ReactNode
  requestTimeoutMs?: number
}) {
  const { session, isCurrentSession, refreshSession } = useAuth()
  const [snapshot, setSnapshot] = useState<{
    session: typeof session
    cart: Cart | null
    isLoading: boolean
    loadError: string | null
    readError: Error | null
  } | null>(null)
  const deniedRead = useRef<{ session: typeof session; error: ApiError } | null>(null)
  const api = cartApi()
  const gate = documentWriteGate
  const writeError = useSyncExternalStore(gate.subscribe, gate.getError)
  const activeLifetime = useRef<CartLifetime | null>(null)
  const [lifetime, setLifetime] = useState<CartLifetime | null>(null)
  const owner = useRef<{ session: typeof session; lifetime: CartLifetime; value: string } | null>(null)
  const capturedOwner = useCallback(() => {
    if (!usesCartOwnerContext()) return undefined
    if (session.user) return 'u.' + encodeURIComponent(JSON.stringify([
      session.user.id, session.user.role, session.user.proStatus ?? 'none',
    ]))
    return owner.current?.session === session && owner.current.lifetime === lifetime ? owner.current.value : undefined
  }, [session, lifetime])

  useLayoutEffect(() => {
    const setup: CartLifetime = { tail: Promise.resolve(), transports: new Map() }
    activeLifetime.current = setup
    setLifetime(setup)
    return () => {
      if (activeLifetime.current === setup) activeLifetime.current = null
      for (const [controller, outcome] of setup.transports) {
        if (outcome && !outcome.settledOnServer) gate.setPending(outcome)
        controller.abort()
      }
      setup.transports.clear()
    }
  }, [gate])

  const isActive = useCallback(() => !!lifetime && activeLifetime.current === lifetime, [lifetime])
  const assertActive = useCallback(() => {
    if (!isActive()) throw inactiveProviderError()
    if (session.status !== 'ready' || !isCurrentSession(session)) throw changedSessionError()
  }, [isActive, isCurrentSession, session])

  // Serialize reads and mutations across every consumer, not just one drawer.
  // A later operation must include all earlier server changes in its snapshot.
  const enqueue = useCallback(async (operation: (setup: CartLifetime, expectedOwner?: string) => Promise<void>) => {
    if (!lifetime) throw inactiveProviderError()
    assertActive()
    const expectedOwner = capturedOwner()
    const result = lifetime.tail.then(() => {
      assertActive()
      if (expectedOwner !== capturedOwner()) throw changedSessionError()
      return operation(lifetime, expectedOwner)
    })
    lifetime.tail = result.catch(() => {}) // Keep the queue usable; caller still receives rejection.
    return result
  }, [assertActive, lifetime, capturedOwner])

  const commitCart = useCallback((data: Cart, expectedOwner?: string, establishing = false) => {
    assertActive()
    if (usesCartOwnerContext()) {
      const returned = cartOwnerContext(data)
      const guest = returned === 'g.none' || /^g\.[a-f0-9]{64}$/.test(returned ?? '')
      const valid = session.user ? returned === capturedOwner() : guest
      const matches = expectedOwner === undefined || returned === expectedOwner
        || (establishing && expectedOwner === 'g.none' && /^g\.[a-f0-9]{64}$/.test(returned ?? ''))
      if (!valid || !matches || !returned || !lifetime) throw changedSessionError()
      owner.current = { session, lifetime, value: returned }
    }
    deniedRead.current = null
    setSnapshot({ session, cart: data, isLoading: false, loadError: null, readError: null })
  }, [assertActive, session, capturedOwner, lifetime])

  const readCart = useCallback(async (reconcile: boolean) => {
    try {
      await enqueue(async (setup, expectedOwner) => {
        const controller = new AbortController()
        setup.transports.set(controller, null)
        const pending = gate.getPending()
        const canReconcile = reconcile && pending?.settledOnServer
        setSnapshot(previous => ({
          session, cart: previous?.session === session ? previous.cart : null, isLoading: true, loadError: null, readError: null,
        }))
        try {
          commitCart(requireSnapshot(await beforeDeadline(api.getCart(controller.signal, expectedOwner), requestTimeoutMs, controller.signal)), expectedOwner)
          if (canReconcile && gate.getPending() === pending) gate.setPending(null)
        } catch (error) {
          if (isActive() && isCurrentSession(session)) {
            const denied = error instanceof ApiError && (error.status === 401 || error.status === 403)
            if (denied) deniedRead.current = { session, error }
            const readError = error instanceof Error ? error : new Error('Не удалось загрузить корзину')
            setSnapshot(previous => ({
              session, cart: !denied && previous?.session === session ? previous.cart : null, isLoading: false,
              loadError: 'Не удалось загрузить корзину. ' + readError.message,
              readError,
            }))
            if (error instanceof ApiError && error.status === 409 && error.code === 'OWNER_CONTEXT_CHANGED') {
              // A read can discover a raw cookie change before any write. New
              // identity generation bootstraps the owner; never replay old intents.
              void refreshSession()
            }
          }
        } finally {
          setup.transports.delete(controller)
          controller.abort()
        }
      })
    } catch (error) {
      if (!(error instanceof ApiError && ['CART_SESSION_CHANGED', 'CART_PROVIDER_INACTIVE'].includes(error.code))) throw error
    }
  }, [api, enqueue, commitCart, gate, isActive, isCurrentSession, refreshSession, requestTimeoutMs, session])

  const refresh = useCallback(async () => {
    if (!isActive() || !isCurrentSession(session)) return
    if (session.status === 'unknown') await refreshSession()
    else await readCart(true)
  }, [isActive, isCurrentSession, readCart, refreshSession, session])

  useEffect(() => {
    if (lifetime && session.status === 'ready') void readCart(false)
  }, [lifetime, readCart, session])

  const mutate = (operation: (signal: AbortSignal, expectedOwner?: string) => Promise<Cart>) => enqueue(async (setup, expectedOwner) => {
    if (gate.getPending()) throw unknownWriteError()
    if (deniedRead.current?.session === session) throw deniedRead.current.error
    if (usesCartOwnerContext() && !expectedOwner) throw changedSessionError()

    const outcome = { settledOnServer: false }
    const controller = new AbortController()
    setup.transports.set(controller, outcome)
    let rejectedWithoutEffect = false
    let deadlineElapsed = false
    // Keep observing the original response after the UI deadline. Only a
    // subsequent read started after a definitive response can reconcile it.
    const request = async () => {
      try {
        const data = await operation(controller.signal, expectedOwner)
        outcome.settledOnServer = true
        return requireSnapshot(data)
      } catch (error) {
        rejectedWithoutEffect = error instanceof ApiError && (ITEM_REJECTIONS.get(error.code) === error.status
          // A failed local setItem has no remote commit to reconcile.
          || (!isLiveCart() && error.status === 507 && error.code === 'CART_STORAGE_ERROR'))
        if (deadlineElapsed && rejectedWithoutEffect && error instanceof ApiError && error.code.startsWith('OWNER_CONTEXT_') && isActive() && isCurrentSession(session)) {
          // The UI already timed out; still recover the captured owner on a late terminal response.
          void refreshSession()
        }
        // The API's own 500 confirms completion, but the item write may
        // have committed before preparing the response. Gateway failures
        // and transport loss cannot prove the original request completed.
        outcome.settledOnServer = rejectedWithoutEffect
          || (error instanceof ApiError && error.status === 500 && error.code === 'INTERNAL_ERROR')
        if (!rejectedWithoutEffect) gate.setPending(outcome)
        throw error
      } finally {
        setup.transports.delete(controller)
      }
    }
    let data: Cart
    try {
      data = await beforeDeadline(request(), requestTimeoutMs, controller.signal)
    } catch (error) {
      deadlineElapsed = error instanceof ApiError && error.code === 'CART_TIMEOUT'
      if (!isActive()) throw inactiveProviderError()
      if (!deadlineElapsed && rejectedWithoutEffect) {
        // A rejection belongs to its captured actor/generation, just like data.
        assertActive()
        if (error instanceof ApiError && error.code.startsWith('OWNER_CONTEXT_')) void refreshSession()
        throw error
      }
      gate.setPending(outcome) // Document safety survives a viewer transition.
      assertActive()
      throw unknownWriteError()
    }
    try {
      commitCart(data, expectedOwner, true)
    } catch (error) {
      if (isActive() && isCurrentSession(session)) gate.setPending(outcome)
      throw error
    }
  })

  const addItem = (variantId: string, quantity: number) => mutate((signal, expectedOwner) => api.addItem(variantId, quantity, signal, expectedOwner))
  const updateItem = (itemId: string, quantity: number) => mutate((signal, expectedOwner) => api.updateItem(itemId, quantity, signal, expectedOwner))
  const removeItem = (itemId: string) => mutate((signal, expectedOwner) => api.removeItem(itemId, signal, expectedOwner))

  const visible = snapshot?.session === session ? snapshot : null
  const cart = visible?.cart ?? null

  return (
    <CartContext.Provider
      value={{
        cart,
        isLoading: visible?.isLoading ?? session.status !== 'unknown',
        loadError: session.status === 'unknown' ? 'Не удалось проверить сессию. Повторите попытку.' : visible?.loadError ?? null,
        readError: visible?.readError ?? null,
        writeError,
        getWriteError: gate.getError,
        count: cart?.itemsCount ?? 0,
        addItem,
        updateItem,
        removeItem,
        refresh,
      }}
    >
      {children}
    </CartContext.Provider>
  )
}

export function useCart(): CartContextType {
  const context = useContext(CartContext)
  if (!context) {
    throw new Error('useCart must be used within CartProvider')
  }
  return context
}
