import { DemoCartApi } from './cart-demo'
import { fetchApi } from './api'
import type { Cart } from '@/types/api'

export type QuoteSource = 'fixed' | 'cdek' | 'fallback' | 'free' | 'needs_city' | 'unavailable'

export interface DeliveryMethod {
  code: string
  title: string
  hint?: string
  /** null — цену пока нельзя назвать (не выбран город или нет тарифа). */
  cost: number | null
  isFree: boolean
  freeFrom?: number
  amountToFree?: number
  requiresAddress: boolean
  requiresPvzCode?: boolean
  requiresCity?: boolean
  available?: boolean
  quoteSource?: QuoteSource
  periodMin?: number | null
  periodMax?: number | null
  costByPointType?: { PVZ: number | null; POSTAMAT: number | null } | null
}

export interface DeliveryQuote {
  subtotal: number
  promo: { code: string; percent: number; discount: number; subtotal: number } | null
  goodsAfterDiscount: number
  cdekEnabled?: boolean
  methods: DeliveryMethod[]
}

export interface PromoResult {
  code: string
  percent: number
  discount: number
  subtotal: number
}

const ownerContexts = new WeakMap<Cart, string>()
export const cartOwnerContext = (cart: Cart): string | undefined => ownerContexts.get(cart)
export const isLiveCart = () => import.meta.env.VITE_API_MODE !== 'snapshot'
// Legacy production responses have no owner token. Once a server advertises
// this protocol, missing tokens remain errors for the rest of the document.
let ownerContextAdvertised = false
export const usesCartOwnerContext = () => isLiveCart() && ownerContextAdvertised


async function fetchCart(path: string, options: RequestInit, expectedOwner?: string): Promise<Cart> {
  let owner: string | null = null
  const data = await fetchApi<Cart>(path, {
    ...options,
    ...(expectedOwner !== undefined ? { headers: { 'X-PS-Expected-Owner': expectedOwner } } : {}),
  }, headers => { owner = headers.get('X-PS-Owner-Context') })
  if (data && typeof data === 'object' && owner) {
    ownerContextAdvertised = true
    ownerContexts.set(data, owner)
  }
  return data
}

export interface CartApi {
  getCart(signal?: AbortSignal, expectedOwner?: string): Promise<Cart>
  addItem(variantId: string, quantity: number, signal?: AbortSignal, expectedOwner?: string): Promise<Cart>
  updateItem(itemId: string, quantity: number, signal?: AbortSignal, expectedOwner?: string): Promise<Cart>
  removeItem(itemId: string, signal?: AbortSignal, expectedOwner?: string): Promise<Cart>
  clear(signal?: AbortSignal, expectedOwner?: string): Promise<void | Cart>
  getDeliveryMethods(promoCode?: string, cityCode?: number, signal?: AbortSignal): Promise<DeliveryQuote>
  validatePromo(code: string): Promise<PromoResult>
}

// Live-реализация поверх API сервера
class LiveCartApi implements CartApi {
  async getCart(signal?: AbortSignal, expectedOwner?: string): Promise<Cart> {
    return fetchCart('/api/v1/cart', { signal, cache: 'no-store' }, expectedOwner)
  }

  async addItem(variantId: string, quantity: number, signal?: AbortSignal, expectedOwner?: string): Promise<Cart> {
    return fetchCart('/api/v1/cart/items', {
      method: 'POST', body: JSON.stringify({ variantId, quantity }), signal,
    }, expectedOwner)
  }

  async updateItem(itemId: string, quantity: number, signal?: AbortSignal, expectedOwner?: string): Promise<Cart> {
    return fetchCart(`/api/v1/cart/items/${itemId}`, {
      method: 'PATCH', body: JSON.stringify({ quantity }), signal,
    }, expectedOwner)
  }

  async removeItem(itemId: string, signal?: AbortSignal, expectedOwner?: string): Promise<Cart> {
    return fetchCart(`/api/v1/cart/items/${itemId}`, { method: 'DELETE', signal }, expectedOwner)
  }

  async clear(signal?: AbortSignal, expectedOwner?: string): Promise<Cart> {
    return fetchCart('/api/v1/cart', { method: 'DELETE', signal }, expectedOwner)
  }

  async getDeliveryMethods(promoCode?: string, cityCode?: number, signal?: AbortSignal): Promise<DeliveryQuote> {
    const params = new URLSearchParams()
    if (promoCode) params.append('promo', promoCode)
    if (cityCode !== undefined) params.append('cityCode', String(cityCode))
    return fetchApi<DeliveryQuote>(`/api/v1/delivery/methods?${params}`, { signal })
  }

  async validatePromo(code: string): Promise<PromoResult> {
    return fetchApi<PromoResult>('/api/v1/promo/validate', {
      method: 'POST',
      body: JSON.stringify({ code }),
    })
  }
}

// Singleton для повторного использования
let instance: CartApi | undefined

export function cartApi(): CartApi {
  if (!instance) {
    const apiMode = import.meta.env.VITE_API_MODE
    if (apiMode === 'snapshot') {
      // В демо-режиме используем DemoCartApi (статический импорт: require
      // в браузерной сборке не существует, а Vite вырежет неиспользуемую
      // ветку из live-бандла по константе VITE_API_MODE).
      instance = new DemoCartApi()
    } else {
      instance = new LiveCartApi()
    }
  }
  return instance as CartApi
}
