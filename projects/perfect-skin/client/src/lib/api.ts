import { z } from 'zod'

const facetRows = z.array(z.object({ value: z.string().min(1), label: z.string().min(1), count: z.number().int().nonnegative() }))
const facetsSchema = z.object({
  categories: facetRows, brands: facetRows, lines: facetRows, needs: facetRows, skinTypes: facetRows, actives: facetRows.optional(),
  price: z.object({ min: z.number().int().nonnegative(), max: z.number().int().nonnegative() }),
})
function validateCatalogResponse<T>(path: string, data: unknown): T {
  if (path.split('?')[0] === '/api/v1/products/facets') {
    const parsed = facetsSchema.safeParse(data)
    if (!parsed.success) throw new ApiError(502, 'INVALID_FACETS', 'Некорректный ответ фильтров')
    return parsed.data as T
  }
  return data as T
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: Record<string, unknown>,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

interface ErrorResponse {
  error: {
    code: string
    message: string
    details?: Record<string, unknown>
  }
}

export const getApiUrl = (): string => {
  const envUrl = import.meta.env.VITE_API_URL
  if (envUrl) return envUrl
  // Прод без явного адреса — свой же сервер: работает и по IP, и по домену
  return import.meta.env.DEV ? 'http://localhost:3000' : window.location.origin
}

const isSnapshot = import.meta.env.VITE_API_MODE === 'snapshot'
const isRead = (method: string) => method === 'GET' || method === 'HEAD'

export function assertNetworkMethod(method: string) {
  if (isSnapshot && !isRead(method.toUpperCase())) {
    throw new ApiError(0, 'SNAPSHOT_READ_ONLY', 'Запись недоступна в режиме снимка')
  }
}

export async function fetchApi<T>(
  path: string,
  options?: RequestInit,
  onResponse?: (headers: Headers) => void,
): Promise<T> {
  const request = { ...options }
  const cancelled = () => request.signal?.reason ?? new DOMException('Загрузка отменена', 'AbortError')
  if (request.signal?.aborted) throw cancelled()
  const method = (request.method ?? 'GET').toUpperCase()
  // The current production server has no active-component filter contract.
  // Reject bookmarked preview filters rather than returning an unfiltered list.
  if (!isSnapshot && /^\/api\/v1\/products(?:\?|\/facets(?:\?|$))/.test(path)
    && new URL(path, 'https://catalog.invalid').searchParams.has('active')) {
    throw new ApiError(400, 'FILTER_UNAVAILABLE', 'Подбор по активным компонентам пока недоступен. Сбросьте этот фильтр.')
  }
  if (isSnapshot) {
    const synthetic = import.meta.env.VITE_PRIVATE_PREVIEW !== '1' && (
      (method === 'PATCH' && path === '/api/v1/auth/me/marketing') ||
      (method === 'POST' && path === '/api/v1/pro/apply'))
    if (!synthetic) assertNetworkMethod(method)
    if (synthetic || (method === 'GET' && path.startsWith('/api/') && !path.includes('\\'))) {
      const { resolveFromSnapshot } = await import('./snapshot')
      return validateCatalogResponse<T>(path, await resolveFromSnapshot<unknown>(path, { ...request, method }))
    }
  }
  const baseUrl = getApiUrl()
  const url = new URL(path, baseUrl)

  const headers: Record<string, string> = {}

  // Если body это FormData, браузер сам добавит Content-Type с boundary.
  // Для остальных случаев ставим application/json.
  if (request.body != null && !(request.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json'
  }

  // Токен не хранится на клиенте: вход держится на куке ps_auth с httpOnly,
  // её браузер прикладывает сам благодаря credentials: 'include' ниже.
  // Хранить копию токена в localStorage значило бы отдать сессию любому XSS.

  // Мержим с пользовательскими headers
  if (request.headers) {
    const customHeaders = request.headers as Record<string, string>
    Object.assign(headers, customHeaders)
  }

  let response: Response
  try {
    response = await fetch(url.toString(), {
      ...request,
      credentials: 'include',
      headers,
    })
  } catch {
    if (request.signal?.aborted) throw cancelled()
    throw new ApiError(0, 'NETWORK_ERROR', 'Нет соединения с сервером')
  }

  if (request.signal?.aborted) throw cancelled()
  if (response.ok && (response.status === 204 || response.status === 205 || method === 'HEAD')) {
    onResponse?.(response.headers)
    return undefined as T
  }
  let data: unknown

  try {
    data = await response.json()
  } catch {
    if (request.signal?.aborted) throw cancelled()
    throw new ApiError(response.status, 'PARSE_ERROR', response.status >= 500
      ? 'Сервер временно недоступен. Повторите попытку.'
      : 'Сервер вернул некорректный ответ. Повторите попытку.')
  }

  if (request.signal?.aborted) throw cancelled()
  if (!response.ok) {
    const parsed = z.object({ error: z.object({
      code: z.string().min(1).optional(),
      message: z.string().min(1).optional(),
      details: z.record(z.unknown()).optional(),
    }) }).safeParse(data)
    const errorData = parsed.success ? parsed.data.error : null
    throw new ApiError(
      response.status,
      errorData?.code ?? 'UNKNOWN_ERROR',
      errorData?.message ?? (response.status >= 500
        ? 'Сервер временно недоступен. Повторите попытку.' : 'Не удалось выполнить запрос. Повторите попытку.'),
      errorData?.details,
    )
  }

  onResponse?.(response.headers)
  return validateCatalogResponse<T>(path, data)
}

export async function fetchBlob(path: string, init?: RequestInit): Promise<Blob> {
  assertNetworkMethod(init?.method ?? 'GET')
  const baseUrl = getApiUrl()
  const url = new URL(path, baseUrl)

  let response: Response
  try {
    response = await fetch(url.toString(), {
      credentials: 'include',
      ...init,
    })
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Нет соединения с сервером')
  }

  if (!response.ok) {
    // Пытаемся спарсить JSON для ошибки
    let errorData: ErrorResponse | null = null
    try {
      errorData = await response.json()
    } catch {
      // Если не JSON, создаём ошибку с текстом ответа
      throw new ApiError(response.status, 'BLOB_ERROR', `Ошибка загрузки: ${response.statusText}`)
    }
    if (errorData) {
      throw new ApiError(
        response.status,
        errorData?.error?.code || 'UNKNOWN_ERROR',
        errorData?.error?.message || 'Ошибка при загрузке файла',
        errorData?.error?.details,
      )
    }
    throw new ApiError(response.status, 'BLOB_ERROR', `Ошибка при загрузке файла`)
  }

  return response.blob()
}
