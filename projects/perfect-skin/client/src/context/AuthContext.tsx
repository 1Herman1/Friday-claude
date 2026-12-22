import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, ReactNode } from 'react'
import { fetchApi, ApiError } from '@/lib/api'

export interface User {
  id: string
  name: string
  phone: string
  email?: string
  role: string
  proStatus?: 'none' | 'pending' | 'approved' | 'rejected'
  companyName?: string
  inn?: string
  specialization?: string
  proRejectReason?: string
}

interface SendOtpResponse {
  channel: string
  expiresIn: number
  resendAfter: number
}

interface VerifyOtpResponse {
  token: string
  user: User
  cartMerged?: boolean
}

interface SignInConsents {
  consentPd: 'true'
  consentMarketing: 'true' | 'false'
}

interface AuthSession {
  status: 'checking' | 'ready' | 'unknown'
  user: User | null
  error?: ApiError | null
}

interface AuthContextType {
  user: User | null
  isLoading: boolean
  isAuthed: boolean
  session: AuthSession
  sessionEpoch: number
  viewerKey: string | null
  sessionError: ApiError | null
  retrySession: () => void
  isCurrentSession: (session: AuthSession) => boolean
  refreshSession: () => Promise<void>
  sendOtp: (email: string) => Promise<SendOtpResponse>
  verifyOtp: (email: string, code: string, consents: SignInConsents) => Promise<VerifyOtpResponse>
  logout: () => Promise<void>
  staffLogin: (login: string, password: string) => Promise<void>
}

const AuthContext = createContext<AuthContextType | null>(null)
const AUTH_READ_TIMEOUT_MS = 8_000
const AUTH_WRITE_WAIT_TIMEOUT = Symbol()
const UNKNOWN_SESSION: AuthSession = { status: 'unknown', user: null }

// Cookie-changing requests are shared by this document, including provider remounts.
let authWriteTail: Promise<void> = Promise.resolve()
let authWriteUnconfirmed = false

const COOKIE_REJECTIONS: ReadonlyMap<string, number> = new Map([
  ['INVALID_CREDENTIALS', 401],
  ['OTP_INVALID', 400],
  ['VALIDATION_ERROR', 400],
  ['OTP_BLOCKED', 429],
  ['RATE_LIMITED', 429],
])

function inactiveAuthError() {
  return new ApiError(0, 'AUTH_PROVIDER_INACTIVE', 'Проверка сессии отменена')
}

function unconfirmedAuthError() {
  return new ApiError(0, 'AUTH_WRITE_UNCONFIRMED', 'Сервер не подтвердил изменение сессии')
}

function requireViewer(user: User): User {
  if (!user?.id || typeof user.role !== 'string') {
    throw new ApiError(0, 'AUTH_INVALID_VIEWER', 'Сервер не вернул данные сессии')
  }
  return user
}

async function readViewer(signal: AbortSignal): Promise<User | null> {
  try {
    return requireViewer(await fetchApi<User>('/api/v1/auth/me', { cache: 'no-store', signal }))
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null
    throw error
  }
}

async function readAfterWrites(
  controller: AbortController,
  timeoutMs: number,
  previous: Promise<void>,
): Promise<User | null> {
  const { signal } = controller
  let waitingForWrites = true
  const read = async () => {
    await previous
    waitingForWrites = false
    if (signal.aborted) throw inactiveAuthError()
    if (authWriteUnconfirmed) throw unconfirmedAuthError()
    return readViewer(signal)
  }
  let onAbort: (() => void) | undefined
  const timer = setTimeout(() => {
    controller.abort(waitingForWrites ? AUTH_WRITE_WAIT_TIMEOUT : undefined)
  }, timeoutMs)
  try {
    return await Promise.race([
      read(),
      new Promise<never>((_, reject) => {
        onAbort = () => reject(inactiveAuthError())
        signal.addEventListener('abort', onAbort, { once: true })
        if (signal.aborted) onAbort()
      }),
    ])
  } finally {
    clearTimeout(timer)
    if (onAbort) signal.removeEventListener('abort', onAbort)
  }
}

export function AuthProvider({ children, readTimeoutMs = AUTH_READ_TIMEOUT_MS }: {
  children: ReactNode
  readTimeoutMs?: number
}) {
  const [session, setSession] = useState<AuthSession>({ status: 'checking', user: null })
  const [isLoading, setIsLoading] = useState(true)
  const current = useRef(session)
  const confirmed = useRef<AuthSession>(UNKNOWN_SESSION)
  const activeRead = useRef<AbortController | null>(null)
  const activeSetup = useRef<symbol | null>(null)
  const [setup, setSetup] = useState<symbol | null>(null)

  useLayoutEffect(() => {
    const lifetime = Symbol()
    activeSetup.current = lifetime
    setSetup(lifetime)
    return () => {
      if (activeSetup.current !== lifetime) return
      activeSetup.current = null
      current.current = UNKNOWN_SESSION
      activeRead.current?.abort()
      activeRead.current = null
    }
  }, [])

  const isActive = useCallback(() => setup !== null && activeSetup.current === setup, [setup])
  const isCurrentSession = useCallback((expected: AuthSession) =>
    activeSetup.current !== null && current.current === expected, [])

  const beginTransition = useCallback(() => {
    // Object identity is the generation. Invalidate it before a request can
    // rotate cookies, including when the next response contains the same user.
    const checking: AuthSession = { status: 'checking', user: null }
    setIsLoading(true)
    current.current = checking
    setSession(checking)
    activeRead.current?.abort()
    return checking
  }, [])

  const publishIfCurrent = useCallback((checking: AuthSession) => {
    if (!isActive() || current.current !== checking) return
    const next = { ...confirmed.current }
    current.current = next
    setSession(next)
    setIsLoading(false)
    return next
  }, [isActive])

  const transition = useCallback(async <T,>(
    operation: () => Promise<{ user?: User | null; result: T }>,
    keepViewerOnRejection = false,
  ): Promise<T> => {
    if (!isActive()) throw inactiveAuthError()
    const checking = beginTransition()
    const previous = authWriteTail
    const execute = async () => {
      await previous
      try {
        if (!isActive()) throw inactiveAuthError()
        if (authWriteUnconfirmed) throw unconfirmedAuthError()
        const { user, result } = await operation()
        if (isActive()) confirmed.current = user === undefined ? UNKNOWN_SESSION : { status: 'ready', user }
        return result
      } catch (error) {
        if (error instanceof ApiError && error.code === 'AUTH_PROVIDER_INACTIVE') throw error
        const rejected = error instanceof ApiError && COOKIE_REJECTIONS.get(error.code) === error.status
        if (!rejected) authWriteUnconfirmed = true
        if (isActive() && (!keepViewerOnRejection || !rejected)) confirmed.current = UNKNOWN_SESSION
        throw error
      } finally {
        publishIfCurrent(checking)
      }
    }
    const result = execute()
    authWriteTail = result.then(() => {}, () => {})
    return result
  }, [beginTransition, isActive, publishIfCurrent])

  const refreshSession = useCallback(async function refresh() {
    if (!isActive()) return
    const checking = beginTransition()
    const controller = new AbortController()
    activeRead.current = controller
    const previous = authWriteTail
    try {
      const user = await readAfterWrites(controller, readTimeoutMs, previous)
      if (isActive() && current.current === checking) confirmed.current = { status: 'ready', user }
    } catch (error) {
      if (isActive() && current.current === checking) confirmed.current = { ...UNKNOWN_SESSION, error: error instanceof ApiError ? error : new ApiError(0, 'SESSION_UNAVAILABLE', 'Не удалось проверить сессию') }
    } finally {
      if (activeRead.current === controller) activeRead.current = null
      const published = publishIfCurrent(checking)
      if (published && current.current === published && controller.signal.reason === AUTH_WRITE_WAIT_TIMEOUT) {
        // Recheck the actual cookie only while this expired refresh still owns
        // the generation. A newer transition owns its own result and reads.
        const recheck = async () => {
          await previous
          if (!isActive() || current.current !== published || authWriteTail !== previous || authWriteUnconfirmed) return
          await refresh()
        }
        void recheck()
      }
    }
  }, [beginTransition, isActive, publishIfCurrent, readTimeoutMs])

  useEffect(() => { void refreshSession() }, [refreshSession])

  const sendOtp = async (email: string): Promise<SendOtpResponse> => {
    const response = await fetchApi<SendOtpResponse>('/api/v1/auth/send-otp', {
      method: 'POST',
      body: JSON.stringify({ email }),
    })
    return response
  }

  const verifyOtp = (email: string, code: string, consents: SignInConsents) => transition(async () => {
    const response = await fetchApi<VerifyOtpResponse>('/api/v1/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ email, code, ...consents }),
    })

    // Токен из ответа намеренно не сохраняем: сервер уже поставил куку
    // ps_auth с httpOnly. Копия в localStorage свела бы эту защиту на нет.
    return { user: requireViewer(response.user), result: response }
  }, true)

  const logout = () => transition(async () => {
    try {
      await fetchApi<void>('/api/v1/auth/logout', {
        method: 'POST',
      })
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401 && error.code === 'UNAUTHORIZED')) throw error
    }
    return { user: null, result: undefined }
  })

  const staffLogin = (login: string, password: string) => transition(async () => {
    await fetchApi('/api/v1/auth/staff-login', {
      method: 'POST',
      body: JSON.stringify({ login, password }),
    })
    // The caller reloads and the next provider reads the new viewer.
    return { result: undefined }
  }, true)

  const scopes = useRef(new WeakMap<AuthSession, number>())
  const sequence = useRef(0)
  if (!scopes.current.has(session)) scopes.current.set(session, ++sequence.current)
  const sessionEpoch = scopes.current.get(session)!
  const viewerKey = session.status === 'ready' ? `viewer:${sessionEpoch}` : null

  return (
    <AuthContext.Provider
      value={{
        user: session.user,
        isLoading,
        isAuthed: !!session.user,
        session,
        sessionEpoch,
        viewerKey,
        sessionError: session.status === 'unknown' ? session.error ?? unconfirmedAuthError() : null,
        retrySession: () => { void refreshSession() },
        isCurrentSession,
        refreshSession,
        sendOtp,
        verifyOtp,
        logout,
        staffLogin,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider')
  }
  return context
}

export const STAFF_ROLES = ['super_admin', 'orders_manager', 'products_manager', 'content_manager']

export function isStaff(user: User | null): boolean {
  return !!user && STAFF_ROLES.includes(user.role)
}

export function isApprovedPro(user: User | null): boolean {
  return user?.role === 'professional' && user?.proStatus === 'approved'
}
