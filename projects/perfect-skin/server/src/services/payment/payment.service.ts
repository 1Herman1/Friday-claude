import { createHash, randomUUID } from 'node:crypto'
import { z } from 'zod'
import { ApiError } from '../../lib/errors.js'

export type PaymentConfig = { shopId: string; secretKey: string; returnBase: string }
export function paymentConfig(env: Record<string, string | undefined>): PaymentConfig | null {
  if (env.PS_YOOKASSA_MODE !== 'test' || env.PS_YOOKASSA_DEMO_SHOP_CONFIRMED !== 'true') return null
  const shopId = env.PS_YOOKASSA_SHOP_ID ?? ''
  const secretKey = env.PS_YOOKASSA_SECRET_KEY ?? ''
  if (!/^\d+$/.test(shopId) || !secretKey || /[\s\x00-\x1f]/.test(secretKey)) return null
  try {
    const url = new URL(env.PS_YOOKASSA_RETURN_BASE ?? '')
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/') return null
    return { shopId, secretKey, returnBase: url.origin }
  } catch { return null }
}

export type PaymentIdentity = { userId?: string; sessionId?: string }
export type PaymentOrder = { id: string; number: string; userId: string; total: number;
  status: string; paymentStatus: string; guestHash: string | null }
export type Attempt = { orderId: string; key: string; startedAt: Date; amount: number;
  shopId: string; returnUrl: string; providerId: string | null; status: string }
export type PaymentTx = { order: PaymentOrder; attempt: Attempt | null;
  save(attempt: Attempt): Promise<void>; paid(): Promise<void> }
export type PaymentStore = {
  find(number: string): Promise<PaymentOrder | null>
  findProvider(id: string): Promise<string | null>
  prepare(order: PaymentOrder, initial: Attempt): Promise<Attempt>
  locked<T>(number: string, action: (tx: PaymentTx) => Promise<T>): Promise<T>
}
export type CreatePayment = { amount: { value: string; currency: 'RUB' }; capture: true;
  confirmation: { type: 'redirect'; return_url: string }; metadata: { order_id: string; attempt_key: string } }
export type PaymentTransport = { create(body: CreatePayment, key: string): Promise<unknown>; get(id: string): Promise<unknown> }
export type PaymentView = { status: string; test: true; confirmationUrl: string | null }

const providerSchema = z.object({
  id: z.string().min(1).max(64).regex(/^[A-Za-z0-9-]+$/), test: z.literal(true),
  status: z.enum(['pending', 'waiting_for_capture', 'succeeded', 'canceled']), paid: z.boolean(),
  amount: z.object({ value: z.string(), currency: z.literal('RUB') }),
  recipient: z.object({ account_id: z.string() }),
  metadata: z.object({ order_id: z.string(), attempt_key: z.string() }),
  confirmation: z.object({ type: z.literal('redirect'), confirmation_url: z.string() }).optional(),
})

export class PaymentService {
  constructor(private config: PaymentConfig | null, private store: PaymentStore,
    private transport: PaymentTransport, private now = () => new Date()) {}

  static guestHash(sessionId: string): string { return createHash('sha256').update(sessionId).digest('hex') }

  private authorize(order: PaymentOrder | null, identity: PaymentIdentity): asserts order is PaymentOrder {
    const allowed = order && (identity.userId ? identity.userId === order.userId :
      identity.sessionId && order.guestHash === PaymentService.guestHash(identity.sessionId))
    if (!allowed) throw new ApiError(404, 'ORDER_NOT_FOUND', 'Заказ не найден')
  }

  async start(number: string, identity: PaymentIdentity): Promise<PaymentView> {
    if (!this.config) throw new ApiError(503, 'PAYMENT_DISABLED', 'Тестовая оплата пока недоступна')
    const order = await this.store.find(number)
    this.authorize(order, identity)
    if (order.paymentStatus === 'paid') return this.store.locked(number, async tx => {
      this.authorize(tx.order, identity)
      if (!tx.attempt?.providerId) throw this.unverified()
      return this.verify(tx)
    })
    if (order.status === 'cancelled' || !Number.isSafeInteger(order.total) || order.total <= 0)
      throw new ApiError(409, 'PAYMENT_ORDER_UNAVAILABLE', 'Заказ недоступен для оплаты')
    await this.store.prepare(order, { orderId: order.id, key: randomUUID(), startedAt: this.now(),
      amount: order.total, shopId: this.config.shopId, returnUrl: `${this.config.returnBase}/checkout?payment=${encodeURIComponent(order.number)}`,
      providerId: null, status: 'unknown' })
    return this.store.locked(number, async tx => {
      this.authorize(tx.order, identity)
      if (tx.order.status === 'cancelled') throw new ApiError(409, 'PAYMENT_ORDER_UNAVAILABLE', 'Заказ недоступен для оплаты')
      return this.verify(tx)
    })
  }

  async webhook(providerId: string): Promise<void> {
    if (!this.config) throw new ApiError(503, 'PAYMENT_DISABLED', 'Тестовая оплата пока недоступна')
    const number = await this.store.findProvider(providerId)
    if (!number) return // Unknown callback cannot initiate a payment.
    await this.store.locked(number, async tx => {
      if (tx.attempt?.providerId !== providerId) throw this.unverified()
      await this.verify(tx)
    })
  }

  private unverified() { return new ApiError(502, 'PAYMENT_UNVERIFIED', 'Тестовая оплата не прошла проверку') }

  private async verify(tx: PaymentTx): Promise<PaymentView> {
    const a = tx.attempt
    if (!a || !this.config || a.orderId !== tx.order.id || a.amount !== tx.order.total || a.shopId !== this.config.shopId)
      throw this.unverified()
    if (tx.order.paymentStatus === 'paid' && !a.providerId) throw this.unverified()
    // Keep the persisted attempt for manual reconciliation; cancellation must not dispatch paid effects.
    if (tx.order.status === 'cancelled' || !['pending', 'paid'].includes(tx.order.paymentStatus))
      throw new ApiError(409, 'PAYMENT_RECONCILIATION_REQUIRED', 'Требуется ручная сверка тестовой оплаты')
    if (!a.providerId && this.now().getTime() - a.startedAt.getTime() >= 23 * 3600000)
      throw new ApiError(409, 'PAYMENT_RECONCILIATION_REQUIRED', 'Требуется ручная сверка тестовой оплаты')
    const amount = `${Math.floor(a.amount / 100)}.${String(a.amount % 100).padStart(2, '0')}`
    let raw: unknown
    try {
      raw = a.providerId ? await this.transport.get(a.providerId) : await this.transport.create({
        amount: { value: amount, currency: 'RUB' }, capture: true,
        confirmation: { type: 'redirect', return_url: a.returnUrl },
        metadata: { order_id: a.orderId, attempt_key: a.key },
      }, a.key)
    } catch { throw new ApiError(502, 'PAYMENT_PROVIDER_UNAVAILABLE', 'Не удалось проверить тестовую оплату') }
    const parsed = providerSchema.safeParse(raw)
    if (!parsed.success) throw this.unverified()
    const p = parsed.data
    if ((a.providerId && a.providerId !== p.id) || p.amount.value !== amount || p.recipient.account_id !== a.shopId ||
      p.metadata.order_id !== a.orderId || p.metadata.attempt_key !== a.key || (p.status === 'succeeded' && !p.paid)) throw this.unverified()
    if ((tx.order.paymentStatus === 'paid' && p.status !== 'succeeded') ||
      (['succeeded', 'canceled'].includes(a.status) && p.status !== a.status)) throw this.unverified()
    let url: string | null = null
    if (p.status === 'pending') {
      try {
        const u = new URL(p.confirmation?.confirmation_url ?? '')
        if (u.protocol !== 'https:' || u.username || u.password || !['yoomoney.ru', 'yookassa.ru'].includes(u.hostname)) throw Error()
        url = u.href
      } catch { throw this.unverified() }
    }
    // Both writes share one transaction. markOrderPaid owns bonus idempotence; stock was deducted at checkout.
    if (p.status === 'succeeded') await tx.paid()
    await tx.save({ ...a, providerId: p.id, status: p.status })
    return { status: p.status, test: true, confirmationUrl: url }
  }
}
