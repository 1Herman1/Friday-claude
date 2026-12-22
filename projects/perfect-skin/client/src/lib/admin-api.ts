import { ApiError, assertNetworkMethod, fetchApi, fetchBlob, getApiUrl } from './api'
import type { ProductDetails } from '@/types/api'

/**
 * Тип заказа на странице админа
 */
export interface AdminOrder {
  id: string
  number: string
  createdAt: string
  status: string
  user: {
    name: string
    phone: string
    email?: string
  }
  total: number
  adminNote?: string
  paymentStatus?: string
  deliveryTrackNumber?: string
}

/**
 * Детальный заказ администратора
 */
export interface AdminCdek {
  enabled: boolean
  state: 'creating' | 'accepted' | 'created' | 'invalid' | null
  uuid: string | null
  number: string | null
  statusCode: string | null
  statusName: string | null
  statusAt: string | null
  error: string | null
  tariffCode: number | null
  cityCode: number | null
  point: { code: string; type: string; name: string; address: string; workTime: string | null } | null
  quote: {
    source: string
    cdekSum: number | null
    periodMin: number | null
    periodMax: number | null
    weightGrams: number | null
    calculatedAt: string
  } | null
  canSubmit: boolean
  awaitingPayment: boolean
  history: { code: string; name: string | null; city: string | null; occurredAt: string }[]
}

export interface AdminOrderDetail extends AdminOrder {
  cdek: AdminCdek
  deliveredAt: string | null
  bonusAccrualDueAt: string | null
  bonus: AdminOrderBonus | null
  items: {
    productName: string
    brandName?: string | null
    volumeLabel?: string | null
    price: number
    quantity: number
    lineTotal: number
  }[]
  subtotal: number
  discount?: number
  deliveryCost: number
  deliveryMethod: string
  deliveryAddress?: {
    city: string
    street: string
    house: string
    apartment?: string | null
    postalCode?: string | null
  } | null
  cdekPvzCode?: string | null
  comment?: string
}

/**
 * Список заказов с фильтрацией
 */
export interface AdminOrdersResponse {
  items: AdminOrder[]
  total: number
  skip: number
  limit: number
}

/**
 * Вариант товара (для админки)
 */
export interface AdminVariant {
  id: string
  productId: string
  product: {
    id: string
    name: string
    slug: string
    isProfessional?: boolean
    brand: {
      id: string
      name: string
    } | null
  }
  volumeValue: number
  volumeUnit: 'ml' | 'g' | 'pcs'
  volumeLabel: string | null
  retailPrice: number
  oldRetailPrice: number | null
  wholesalePrice?: number | null
  stock: number
  sku: string | null
  isActive: boolean
  createdAt: string
  updatedAt: string
}

/**
 * Товар для админки
 */
export interface AdminProduct {
  id: string
  slug: string
  name: string
  brand: string
  description?: string
  variants: AdminVariant[]
  isActive: boolean
  isProfessional?: boolean
}

/**
 * Ответ дашборда
 */
export interface AdminDashboardData {
  ordersByStatus: {
    new: number
    confirmed: number
    packed: number
    in_transit: number
    delivered: number
    cancelled: number
  }
  revenue: {
    today: number
    week: number
    month: number
  }
  recentOrders: Array<{
    id: string
    number: string
    createdAt: string
    recipientName: string
    total: number
    status: string
    paymentStatus: string
  }>
  lowStock: Array<{
    variantId: string
    productName: string
    volumeLabel: string
    stock: number
  }>
  salesByDay: Array<{
    date: string
    ordersCount: number
    revenue: number
  }>
}

// ============ Функции API ============

/**
 * Получить список заказов
 */
export async function adminListOrders(
  params?: {
    status?: string
    search?: string
    skip?: number
    limit?: number
  },
  signal?: AbortSignal
): Promise<AdminOrdersResponse> {
  const query = new URLSearchParams()
  if (params?.status) query.append('status', params.status)
  if (params?.search) query.append('search', params.search)
  if (params?.skip !== undefined) query.append('skip', String(params.skip))
  if (params?.limit !== undefined) query.append('limit', String(params.limit))

  const url = `/api/v1/admin/orders${query.toString() ? `?${query.toString()}` : ''}`
  return fetchApi<AdminOrdersResponse>(url, { signal })
}

/**
 * Получить заказ по номеру
 */
export async function adminGetOrder(number: string, signal?: AbortSignal): Promise<AdminOrderDetail> {
  return fetchApi<AdminOrderDetail>(`/api/v1/admin/orders/${encodeURIComponent(number)}`, { signal })
}

/**
 * Обновить заказ
 */
export async function adminUpdateOrder(
  number: string,
  body: {
    status?: string
    adminNote?: string
    paymentStatus?: string
    deliveryTrackNumber?: string
  }
): Promise<AdminOrderDetail> {
  return fetchApi<AdminOrderDetail>(
    `/api/v1/admin/orders/${encodeURIComponent(number)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(body),
    }
  )
}

/**
 * Получить варианты товаров (постраничное)
 */
export async function adminListVariants(
  params?: {
    search?: string
    isActive?: boolean
    lowStock?: boolean
    offset?: number
    limit?: number
  },
  signal?: AbortSignal,
): Promise<{
  items: AdminVariant[]
  total: number
  limit: number
  offset: number
}> {
  const query = new URLSearchParams()
  if (params?.search) query.append('search', params.search)
  if (params?.isActive !== undefined) query.append('isActive', String(params.isActive))
  if (params?.lowStock !== undefined) query.append('lowStock', String(params.lowStock))
  if (params?.offset !== undefined) query.append('offset', String(params.offset))
  if (params?.limit !== undefined) query.append('limit', String(params.limit))

  const url = `/api/v1/admin/variants${query.toString() ? `?${query.toString()}` : ''}`
  return fetchApi<{ items: AdminVariant[]; total: number; limit: number; offset: number }>(url, { signal })
}

/**
 * Обновить вариант товара
 */
export async function adminUpdateVariant(
  id: string,
  body: {
    stock?: number
    retailPrice?: number
    wholesalePrice?: number
    isActive?: boolean
  }
): Promise<AdminVariant> {
  return fetchApi<AdminVariant>(
    `/api/v1/admin/variants/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(body),
    }
  )
}

/**
 * Обновить товар
 */
export async function adminUpdateProduct(
  id: string,
  body: {
    name?: string
    description?: string
    isActive?: boolean
    isFeatured?: boolean
    isProfessional?: boolean
  }
): Promise<AdminProduct> {
  return fetchApi<AdminProduct>(
    `/api/v1/admin/products/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(body),
    }
  )
}

/**
 * Получить данные дашборда
 */
export async function adminDashboard(signal?: AbortSignal): Promise<AdminDashboardData> {
  return fetchApi<AdminDashboardData>('/api/v1/admin/dashboard', { signal })
}

// ============ Партнёры и промокоды ============

export interface AdminPartner {
  id: string
  name: string
  contact: string | null
  commissionPercent: number
  isActive: boolean
  codesCount: number
  createdAt: string
  updatedAt: string
}

export interface AdminPromoCode {
  id: string
  code: string
  percent: number
  partner: { id: string; name: string } | null
  maxRedemptions: number | null
  usedCount: number
  minOrderAmount: number | null
  startsAt: string | null
  expiresAt: string | null
  isActive: boolean
  createdAt: string
}

export interface PayoutReportRow {
  partnerId: string
  partnerName: string
  commissionPercent: number
  ordersCount: number
  paidOrdersCount: number
  revenue: number
  clientDiscount: number
  payout: number
}

export interface PayoutReport {
  rows: PayoutReportRow[]
  totals: {
    ordersCount: number
    paidOrdersCount: number
    revenue: number
    clientDiscount: number
    payout: number
  }
}

/**
 * Получить список партнёров
 */
export async function adminListPartners(signal?: AbortSignal): Promise<AdminPartner[]> {
  return fetchApi<AdminPartner[]>('/api/v1/admin/partners', { signal })
}

/**
 * Создать партнёра
 */
export async function adminCreatePartner(body: {
  name: string
  contact?: string
  commissionPercent: number
}): Promise<AdminPartner> {
  return fetchApi<AdminPartner>('/api/v1/admin/partners', {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

/**
 * Обновить партнёра
 */
export async function adminUpdatePartner(
  id: string,
  body: {
    name?: string
    contact?: string
    commissionPercent?: number
    isActive?: boolean
  }
): Promise<AdminPartner> {
  return fetchApi<AdminPartner>(
    `/api/v1/admin/partners/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(body),
    }
  )
}

/**
 * Получить список промокодов
 */
export async function adminListPromoCodes(signal?: AbortSignal): Promise<AdminPromoCode[]> {
  return fetchApi<AdminPromoCode[]>('/api/v1/admin/promo-codes', { signal })
}

/**
 * Создать промокод
 */
export async function adminCreatePromoCode(body: {
  code: string
  percent: number
  partnerId?: string
  maxRedemptions?: number
  minOrderAmount?: number
  startsAt?: string
  expiresAt?: string
}): Promise<AdminPromoCode> {
  return fetchApi<AdminPromoCode>('/api/v1/admin/promo-codes', {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

/**
 * Обновить промокод
 */
export async function adminUpdatePromoCode(
  id: string,
  body: {
    percent?: number
    partnerId?: string | null
    isActive?: boolean
    maxRedemptions?: number | null
    minOrderAmount?: number | null
    startsAt?: string
    expiresAt?: string
  }
): Promise<AdminPromoCode> {
  return fetchApi<AdminPromoCode>(
    `/api/v1/admin/promo-codes/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(body),
    }
  )
}

/**
 * Получить отчёт по выплатам партнёрам
 */
export async function adminGetPayoutReport(from: string, to: string, signal?: AbortSignal): Promise<PayoutReport> {
  const query = new URLSearchParams()
  query.append('from', from)
  query.append('to', to)

  return fetchApi<PayoutReport>(`/api/v1/admin/partners/report?${query.toString()}`, { signal })
}

// ============ Статьи (Posts) ============

export type PostKind = 'article' | 'news'

export interface AdminPost {
  id: string
  slug: string
  title: string
  excerpt: string | null
  body: string
  coverImage: string | null
  audience: 'public' | 'retail'
  kind: PostKind
  isAd: boolean
  advertiser: string | null
  erid: string | null
  seoTitle: string | null
  seoDescription: string | null
  publishedAt: string | null
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface AdminPostsListResponse {
  items: AdminPost[]
  total: number
  limit: number
  offset: number
}

/**
 * Получить список статей (админ)
 */
export async function fetchAdminPosts(params?: {
  published?: boolean
  kind?: PostKind
  limit?: number
  offset?: number
}, signal?: AbortSignal): Promise<AdminPostsListResponse> {
  const query = new URLSearchParams()
  if (params?.published !== undefined) query.append('published', String(params.published))
  if (params?.kind !== undefined) query.append('kind', params.kind)
  if (params?.limit !== undefined) query.append('limit', String(params.limit))
  if (params?.offset !== undefined) query.append('offset', String(params.offset))

  const url = `/api/v1/admin/posts${query.toString() ? `?${query.toString()}` : ''}`
  return fetchApi<AdminPostsListResponse>(url, { signal })
}

/**
 * Получить статью по ID (админ)
 */
export async function fetchAdminPostDetail(id: string, signal?: AbortSignal): Promise<AdminPost> {
  return fetchApi<AdminPost>(`/api/v1/admin/posts/${encodeURIComponent(id)}`, { signal })
}

/**
 * Создать статью
 */
export async function createAdminPost(body: {
  title: string
  slug: string
  body: string
  excerpt?: string | null
  coverImage?: string
  audience?: 'public' | 'retail'
  kind?: PostKind
  isAd?: boolean
  advertiser?: string | null
  erid?: string | null
  seoTitle?: string
  seoDescription?: string
  publishedAt?: string | null
}): Promise<AdminPost> {
  return fetchApi<AdminPost>('/api/v1/admin/posts', {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

/**
 * Обновить статью
 */
export async function updateAdminPost(
  id: string,
  body: {
    title?: string
    slug?: string
    body?: string
    excerpt?: string | null
    coverImage?: string | null
    audience?: 'public' | 'retail'
    kind?: PostKind
    isAd?: boolean
    advertiser?: string | null
    erid?: string | null
    seoTitle?: string | null
    seoDescription?: string | null
    publishedAt?: string | null
    isActive?: boolean
  }
): Promise<AdminPost> {
  return fetchApi<AdminPost>(
    `/api/v1/admin/posts/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(body),
    }
  )
}

/**
 * Удалить статью (soft delete)
 */
export async function deleteAdminPost(id: string): Promise<void> {
  return fetchApi<void>(`/api/v1/admin/posts/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })
}

/**
 * Получить список опубликованных статей (публик)
 */
export interface PublicPostListItem {
  id: string
  slug: string
  title: string
  excerpt: string | null
  coverImage: string | null
  kind: PostKind
  publishedAt: string
  createdAt: string
  isAd: boolean
  advertiser: string | null
  erid: string | null
}

export interface PublicPostsListResponse {
  items: PublicPostListItem[]
  total: number
  limit: number
  offset: number
}

export async function fetchPublicPosts(params?: {
  kind?: PostKind
  limit?: number
  offset?: number
}, signal?: AbortSignal): Promise<PublicPostsListResponse> {
  const query = new URLSearchParams()
  if (params?.kind !== undefined) query.append('kind', params.kind)
  if (params?.limit !== undefined) query.append('limit', String(params.limit))
  if (params?.offset !== undefined) query.append('offset', String(params.offset))

  const url = `/api/v1/posts${query.toString() ? `?${query.toString()}` : ''}`
  return fetchApi<PublicPostsListResponse>(url, { signal })
}

export interface PublicPost extends AdminPost {
  products: Array<{
    id: string
    slug: string
    name: string
    image: string | null
    minPrice: number
    brand: { id: string; name: string; slug: string } | null
  }>
}

/**
 * Получить опубликованную статью по слагу (публик)
 */
export async function fetchPublicPostBySlug(slug: string, signal?: AbortSignal): Promise<PublicPost> {
  return fetchApi<PublicPost>(`/api/v1/posts/${encodeURIComponent(slug)}`, { signal })
}

/**
 * Поиск товаров (публик) для вставки в статью
 */
export interface ProductSearchHit {
  id: string
  slug: string
  name: string
  image: string | null
  minPrice: number
  brand: { id: string; name: string; slug: string } | null
}

export async function searchPublicProducts(query: string, signal?: AbortSignal): Promise<ProductSearchHit[]> {
  const params = new URLSearchParams()
  params.append('q', query)
  params.append('limit', '10')

  const result = await fetchApi<{ items?: ProductSearchHit[] }>(`/api/v1/products?${params.toString()}`, { signal })
  return result.items ?? []
}

// ============ Синхронизация с 1С ============

/**
 * Запись журнала синхронизации
 */
export interface SyncLogItem {
  id: string
  direction: 'import' | 'export' | 'auth'
  status: 'success' | 'failed' | 'pending'
  itemsCount: number
  errorText?: string | null
  createdAt: string
}

/**
 * Получить журнал синхронизации
 */
export async function getSyncLog(signal?: AbortSignal): Promise<{ items: SyncLogItem[] }> {
  return fetchApi<{ items: SyncLogItem[] }>('/api/v1/admin/sync-log', { signal })
}

// ============ Заявки на консультацию и Отдел заботы ============

export interface AdminConsultation {
  id: string
  name: string
  phone: string
  email: string | null
  channel: string | null
  message: string | null
  skinType: string | null
  concern: string | null
  source: string | null
  status: 'new' | 'contacted' | 'scheduled' | 'done' | 'cancelled'
  adminNote: string | null
  marketingConsent: 'yes' | 'revoked' | 'no'
  anonymizedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface AdminConsultationsResponse {
  items: AdminConsultation[]
  total: number
  skip: number
  limit: number
}

/**
 * Отметить отзыв рекламного согласия по заявке
 */
export async function adminRevokeConsultationMarketing(id: string): Promise<{ ok: boolean }> {
  // fetchApi шлёт JSON-заголовок, а Fastify отвергает пустое JSON-тело — нужен хотя бы {}
  return fetchApi<{ ok: boolean }>(
    `/api/v1/admin/consultations/${encodeURIComponent(id)}/marketing-revoke`,
    {
      method: 'PATCH',
      body: JSON.stringify({}),
    }
  )
}

// ============ Популярные товары ============

export interface PopularProduct {
  id: string
  name: string
  slug: string
  image: string | null
  minPrice: number
  popularPin: number
}

/**
 * Получить список закреплённых популярных товаров
 */
export async function adminGetPopular(signal?: AbortSignal): Promise<PopularProduct[]> {
  return fetchApi<PopularProduct[]>('/api/v1/admin/popular', { signal })
}

/**
 * Установить порядок популярных товаров
 */
export async function adminSetPopular(productIds: string[]): Promise<{ success: boolean }> {
  return fetchApi<{ success: boolean }>(
    '/api/v1/admin/popular',
    {
      method: 'PUT',
      body: JSON.stringify({ productIds }),
    }
  )
}

// ============ Управление товарами (редактирование) ============

export interface ProductVariant {
  id: string
  productId: string
  volumeValue: number
  volumeUnit: 'ml' | 'g' | 'pcs'
  volumeLabel?: string | null
  retailPrice: number
  wholesalePrice?: number | null
  stock: number
  sku?: string | null
  isActive: boolean
  isProfessional: boolean
  createdAt: string
  updatedAt: string
}

export interface ProductEditData {
  id: string
  name: string
  slug: string
  previousSlugs: string[]
  shortDescription?: string | null
  description: string
  brandId?: string | null
  lineId?: string | null
  categoryIds: string[]
  skinTypes: string[]
  concerns: string[]
  images: string[]
  usage?: string | null
  inciText?: string | null
  seoTitle?: string | null
  seoDescription?: string | null
  details?: ProductDetails | null
  isActive: boolean
  isFeatured: boolean
  isProfessional: boolean
  minPrice: number
  maxPrice: number
  variants: ProductVariant[]
  brand?: { id: string; name: string } | null
  line?: { id: string; name: string } | null
}

export interface ProductDictionaries {
  brands: Array<{ id: string; name: string }>
  lines: Array<{ id: string; brandId: string; name: string }>
  categories: Array<{ id: string; name: string; slug: string }>
}

/**
 * Получить справочники для формы товара
 */
export async function adminGetProductDictionaries(signal?: AbortSignal): Promise<ProductDictionaries> {
  return fetchApi<ProductDictionaries>('/api/v1/admin/product-dictionaries', { signal })
}

/**
 * Получить товар для редактирования
 */
export async function adminGetProduct(id: string, signal?: AbortSignal): Promise<ProductEditData> {
  return fetchApi<ProductEditData>(`/api/v1/admin/products/${encodeURIComponent(id)}`, { signal })
}

/**
 * Создать товар
 */
export async function adminCreateProduct(body: {
  name: string
  slug: string
  description: string
  shortDescription?: string
  brandId?: string | null
  lineId?: string | null
  categoryIds?: string[]
  skinTypes?: string[]
  concerns?: string[]
  usage?: string
  inciText?: string
  seoTitle?: string
  seoDescription?: string
}): Promise<ProductEditData> {
  return fetchApi<ProductEditData>('/api/v1/admin/products', {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

/**
 * Обновить товар (полное редактирование)
 */
export async function adminUpdateProductFull(
  id: string,
  body: {
    name?: string
    slug?: string
    shortDescription?: string | null
    description?: string
    brandId?: string | null
    lineId?: string | null
    categoryIds?: string[]
    skinTypes?: string[]
    concerns?: string[]
    usage?: string | null
    inciText?: string | null
    seoTitle?: string | null
    seoDescription?: string | null
    isActive?: boolean
    isFeatured?: boolean
    isProfessional?: boolean
    details?: ProductDetails | null
  }
): Promise<ProductEditData> {
  return fetchApi<ProductEditData>(
    `/api/v1/admin/products/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(body),
    }
  )
}

/**
 * Создать фасовку товара
 */
export async function adminCreateVariant(
  productId: string,
  body: {
    volumeValue: number
    volumeUnit: 'ml' | 'g' | 'pcs'
    volumeLabel?: string
    retailPrice: number
    wholesalePrice?: number | null
    stock?: number
    sku?: string
    isActive?: boolean
    isProfessional?: boolean
  }
): Promise<ProductVariant> {
  return fetchApi<ProductVariant>(
    `/api/v1/admin/products/${encodeURIComponent(productId)}/variants`,
    {
      method: 'POST',
      body: JSON.stringify(body),
    }
  )
}

/**
 * Обновить фасовку товара
 */
export async function adminUpdateVariantFull(
  id: string,
  body: {
    volumeLabel?: string
    sku?: string
    retailPrice?: number
    wholesalePrice?: number | null
    stock?: number
    isActive?: boolean
    isProfessional?: boolean
  }
): Promise<ProductVariant> {
  return fetchApi<ProductVariant>(
    `/api/v1/admin/variants/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(body),
    }
  )
}

/**
 * Удалить фасовку товара
 */
export async function adminDeleteVariant(id: string): Promise<void> {
  return fetchApi<void>(`/api/v1/admin/variants/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })
}

/**
 * Загрузить фото товара
 */
export async function adminUploadProductImage(
  productId: string,
  file: File
): Promise<{ url: string }> {
  assertNetworkMethod('POST')
  const formData = new FormData()
  formData.append('file', file)

  const response = await fetch(`/api/v1/admin/products/${encodeURIComponent(productId)}/images`, {
    method: 'POST',
    body: formData,
    credentials: 'include',
  })

  if (!response.ok) {
    const error = await response.json().catch(() => ({}))
    throw new Error(error.message || 'Ошибка при загрузке фото')
  }

  return response.json()
}

/**
 * Удалить фото товара
 */
export async function adminDeleteProductImage(productId: string, url: string): Promise<void> {
  return fetchApi<void>(
    `/api/v1/admin/products/${encodeURIComponent(productId)}/images`,
    {
      method: 'DELETE',
      body: JSON.stringify({ url }),
    }
  )
}

/**
 * Переставить фото товара
 */
export async function adminReorderProductImages(
  productId: string,
  images: string[]
): Promise<void> {
  return fetchApi<void>(
    `/api/v1/admin/products/${encodeURIComponent(productId)}/images/order`,
    {
      method: 'PATCH',
      body: JSON.stringify({ images }),
    }
  )
}

// ============ Видеоотзывы ============

export interface PublicVideoReview {
  id: string
  authorName: string
  caption: string | null
  mp4Url: string
  webmUrl: string | null
  posterUrl: string
  product: { slug: string; name: string } | null
}

/**
 * Опубликованные видеоотзывы (витрина)
 */
export async function fetchVideoReviews(params?: {
  limit?: number
}, signal?: AbortSignal): Promise<{ items: PublicVideoReview[] }> {
  const query = new URLSearchParams()
  if (params?.limit !== undefined) query.append('limit', String(params.limit))

  const url = `/api/v1/video-reviews${query.toString() ? `?${query.toString()}` : ''}`
  return fetchApi<{ items: PublicVideoReview[] }>(url, { signal })
}

export type VideoMediaSlot = 'mp4' | 'webm' | 'poster'

export type VideoPublishBlocker = 'mp4' | 'poster' | 'consent' | 'consentDoc' | 'site' | 'review' | 'revoked' | 'expired'

export interface AdminVideoReview {
  id: string
  authorName: string
  caption: string | null
  mp4Url: string | null
  webmUrl: string | null
  posterUrl: string | null
  product: { id: string; slug: string; name: string } | null
  sortOrder: number
  isActive: boolean
  consentConfirmed: boolean
  consentConfirmedAt: string | null
  consentConfirmedBy: { id: string; name: string } | null
  hasConsentDoc: boolean
  consentTemplateVersion: string | null
  consentAllowSite: boolean
  consentAllowSocial: boolean
  consentAllowAds: boolean
  consentExpiresAt: string | null
  consentRevokedAt: string | null
  consentNote: string | null
  contentReviewed: boolean
  contentReviewedAt: string | null
  publishable: boolean
  publishBlockers: VideoPublishBlocker[]
  createdAt: string
  updatedAt: string
}

export interface AdminVideoReviewPatch {
  authorName?: string
  caption?: string | null
  productId?: string | null
  consentNote?: string | null
  consentTemplateVersion?: string | null
  consentAllowSite?: boolean
  consentAllowSocial?: boolean
  consentAllowAds?: boolean
  consentExpiresAt?: string | null
  consentConfirmed?: boolean
  contentReviewed?: boolean
  consentRevoked?: true
  isActive?: boolean
}

export interface VideoMediaUploadResult {
  slot: VideoMediaSlot
  url: string
  warnings: string[]
}

interface ApiErrorBody {
  error?: { code?: string; message?: string; details?: Record<string, unknown> }
}

function parseErrorBody(text: string): ApiErrorBody {
  try {
    return JSON.parse(text) as ApiErrorBody
  } catch {
    return {}
  }
}

/**
 * Загрузка файла с прогрессом: fetch прогресс не отдаёт, поэтому XMLHttpRequest
 */
async function postFile<T>(
  path: string,
  file: File,
  limitMb: number,
  onProgress?: (ratio: number) => void,
): Promise<T> {
  assertNetworkMethod('POST')
  const form = new FormData()
  form.append('file', file)

  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', new URL(path, getApiUrl()).toString())
    xhr.withCredentials = true
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(event.loaded / event.total)
    }
    xhr.onerror = () => reject(new ApiError(0, 'NETWORK_ERROR', 'Нет соединения с сервером'))
    xhr.onload = () => {
      // Лимит размера отдаёт nginx HTML-страницей, поэтому статус проверяем до разбора тела
      if (xhr.status === 413) {
        reject(new ApiError(413, 'PAYLOAD_TOO_LARGE', `Файл больше ${limitMb} МБ`))
        return
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve((xhr.responseText ? JSON.parse(xhr.responseText) : {}) as T)
        return
      }
      const body = parseErrorBody(xhr.responseText)
      reject(
        new ApiError(
          xhr.status,
          body.error?.code || 'UNKNOWN_ERROR',
          body.error?.message || 'Не удалось загрузить файл',
          body.error?.details,
        ),
      )
    }
    xhr.send(form)
  })
}

/**
 * Получить список видеоотзывов (админ), в порядке показа
 */
export async function adminListVideoReviews(signal?: AbortSignal): Promise<{ items: AdminVideoReview[] }> {
  return fetchApi<{ items: AdminVideoReview[] }>('/api/v1/admin/video-reviews', { signal })
}

/**
 * Получить видеоотзыв (админ)
 */
export async function adminGetVideoReview(id: string, signal?: AbortSignal): Promise<AdminVideoReview> {
  return fetchApi<AdminVideoReview>(`/api/v1/admin/video-reviews/${encodeURIComponent(id)}`, { signal })
}

/**
 * Создать видеоотзыв
 */
export async function adminCreateVideoReview(body: {
  authorName: string
  caption?: string | null
  productId?: string | null
}): Promise<AdminVideoReview> {
  return fetchApi<AdminVideoReview>('/api/v1/admin/video-reviews', {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

/**
 * Обновить видеоотзыв. Публикация (isActive: true) может вернуть 409 VIDEO_NOT_READY
 */
export async function adminUpdateVideoReview(
  id: string,
  body: AdminVideoReviewPatch,
): Promise<AdminVideoReview> {
  return fetchApi<AdminVideoReview>(`/api/v1/admin/video-reviews/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  })
}

/**
 * Задать порядок показа: ids в нужной последовательности
 */
export async function adminReorderVideoReviews(ids: string[]): Promise<void> {
  return fetchApi<void>('/api/v1/admin/video-reviews/order', {
    method: 'PUT',
    body: JSON.stringify({ ids }),
  })
}

/**
 * Загрузить ролик (mp4 / webm) или постер
 */
export function uploadVideoMedia(
  id: string,
  slot: VideoMediaSlot,
  file: File,
  onProgress?: (ratio: number) => void,
): Promise<VideoMediaUploadResult> {
  return postFile<VideoMediaUploadResult>(
    `/api/v1/admin/video-reviews/${encodeURIComponent(id)}/media/${slot}`,
    file,
    60,
    onProgress,
  )
}

/**
 * Удалить ролик или постер
 */
export async function adminDeleteVideoMedia(id: string, slot: VideoMediaSlot): Promise<void> {
  return fetchApi<void>(
    `/api/v1/admin/video-reviews/${encodeURIComponent(id)}/media/${slot}`,
    { method: 'DELETE' },
  )
}

/**
 * Загрузить документ согласия (pdf / jpg / png)
 */
export function uploadConsentDoc(
  id: string,
  file: File,
  onProgress?: (ratio: number) => void,
): Promise<void> {
  return postFile<void>(
    `/api/v1/admin/video-reviews/${encodeURIComponent(id)}/consent-doc`,
    file,
    10,
    onProgress,
  )
}

/**
 * Скачать документ согласия
 */
export async function downloadConsentDoc(id: string): Promise<Blob> {
  return fetchBlob(`/api/v1/admin/video-reviews/${encodeURIComponent(id)}/consent-doc`)
}

/**
 * Передать заказ в СДЭК (ручной путь)
 */
export async function adminCdekSubmit(id: string, force = false): Promise<AdminOrderDetail> {
  return fetchApi<AdminOrderDetail>(`/api/v1/admin/orders/${encodeURIComponent(id)}/cdek`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ force }),
  })
}

/**
 * Обновить статус доставки из СДЭК сейчас
 */
export async function adminCdekRefresh(id: string): Promise<AdminOrderDetail> {
  return fetchApi<AdminOrderDetail>(`/api/v1/admin/orders/${encodeURIComponent(id)}/cdek/refresh`, { method: 'POST' })
}

/**
 * Скачать накладную или штрихкод (PDF)
 */
export async function adminCdekPrint(id: string, kind: 'waybill' | 'barcode'): Promise<Blob> {
  return fetchBlob(`/api/v1/admin/orders/${encodeURIComponent(id)}/cdek/print`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind }),
  })
}

export interface AdminOrderBonus {
  spent: number
  discount: number
  accrualPlanned: number
  accrualStatus: 'none' | 'pending' | 'accrued' | 'cancelled'
}

export interface AdminBonusSettings {
  enabled: boolean
  accrualPercent: number
  accrualBase: 'paid_goods' | 'after_promo' | 'gross'
  accrualTrigger: 'delivered' | 'paid'
  accrualDelayDays: number
  excludeProfessionalProducts: boolean
  accrueWithPromo: boolean
  kopecksPerBonus: number
  maxSpendPercent: number
  minOrderForSpend: number
  allowSpendWithPromo: boolean
  bonusTtlDays: number
  refundMinTtlDays: number
  welcomeBonus: number
  welcomeTtlDays: number
  reviewBonus: number
  reviewTtlDays: number
  expiryNoticeKind: 'service' | 'advertising'
  expiryNoticeDaysBefore: number
  updatedAt: string
  updatedBy: { id: string; name: string } | null
}

export type AdminBonusSettingsBody = Omit<AdminBonusSettings, 'updatedAt' | 'updatedBy'> & {
  expectedUpdatedAt: string
}

export interface AdminBonusSettingsResponse {
  settings: AdminBonusSettings
  changes: {
    id: string
    createdAt: string
    changedBy: { id: string; name: string }
    before: Partial<AdminBonusSettings>
    after: Partial<AdminBonusSettings>
  }[]
}

export interface AdminBonusTx {
  id: string
  type:
    | 'welcome'
    | 'order_accrual'
    | 'order_spend'
    | 'order_spend_refund'
    | 'order_accrual_reversal'
    | 'expiration'
    | 'manual_adjustment'
    | 'review'
    | 'birthday'
  amount: number
  remaining: number | null
  expiresAt: string | null
  createdAt: string
  orderNumber: string | null
  reason: string | null
  createdBy: { id: string; name: string } | null
}

export interface AdminBonusAccount {
  userId: string
  name: string
  email: string | null
  phone: string | null
  balance: number
  member: boolean
  joinedAt: string
  leftAt: string | null
}

export interface AdminBonusAccountList {
  items: AdminBonusAccount[]
  total: number
}

export interface AdminBonusAccountDetail {
  account: AdminBonusAccount
  nextExpiration: { amount: number; expiresAt: string } | null
  transactions: AdminBonusTx[]
  total: number
}

export interface AdminBonusAdjustment {
  transaction: AdminBonusTx
  balance: number
}

export async function adminGetBonusSettings(signal?: AbortSignal): Promise<AdminBonusSettingsResponse> {
  return fetchApi<AdminBonusSettingsResponse>('/api/v1/admin/bonus/settings', { signal })
}

export async function adminUpdateBonusSettings(body: AdminBonusSettingsBody): Promise<AdminBonusSettingsResponse> {
  return fetchApi<AdminBonusSettingsResponse>('/api/v1/admin/bonus/settings', {
    method: 'PUT',
    body: JSON.stringify(body),
  })
}

export async function adminListBonusAccounts(search: string, limit: number, offset: number, signal?: AbortSignal): Promise<AdminBonusAccountList> {
  const params = new URLSearchParams({ limit: String(limit), offset: String(offset) })
  if (search) params.set('search', search)
  return fetchApi<AdminBonusAccountList>(`/api/v1/admin/bonus/accounts?${params.toString()}`, { signal })
}

export async function adminGetBonusAccount(userId: string, limit: number, offset: number, signal?: AbortSignal): Promise<AdminBonusAccountDetail> {
  return fetchApi<AdminBonusAccountDetail>(
    `/api/v1/admin/bonus/accounts/${encodeURIComponent(userId)}?limit=${limit}&offset=${offset}`, { signal }
  )
}

export async function adminAdjustBonus(
  userId: string,
  body: { amount: number; reason: string; expiresInDays?: number; idempotencyKey: string }
): Promise<AdminBonusAdjustment> {
  return fetchApi<AdminBonusAdjustment>(`/api/v1/admin/bonus/accounts/${encodeURIComponent(userId)}/adjustments`, {
    method: 'POST',
    body: JSON.stringify(body),
  })
}
