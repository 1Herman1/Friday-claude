import { it, expect, vi, afterEach } from 'vitest'
const f = vi.hoisted(() => {
  const rawOrder = { id: 'o', number: 'PS-000001', status: 'new', paymentStatus: 'pending', paymentId: 'private-id',
    createdAt: new Date(), items: [], subtotal: 12345, total: 12345, promoDiscount: 0, deliveryCost: 0,
    bonusSpent: 0, bonusDiscount: 0, bonusAccrualPlanned: 0, bonusAccruedAt: null, deliveryMethod: 'pickup',
    deliveryPoint: null, deliveryQuote: null }
  const tx = { user: { updateMany: vi.fn() }, productVariant: { updateMany: vi.fn(async () => ({ count: 1 })) },
    $queryRaw: vi.fn(async () => [{ next_val: 1 }]), $executeRaw: vi.fn(async () => 1), order: { create: vi.fn(async () => rawOrder) },
    orderItem: { create: vi.fn() }, cartItem: { deleteMany: vi.fn() } }
  const variant = { id: 'v', isActive: true, deletedAt: null, retailPrice: 12345, wholesalePrice: null, stock: 5,
    product: { isActive: true, deletedAt: null, name: 'Private product', brand: null }, volumeUnit: 'ml' }
  const db = { cart: { findUnique: vi.fn(async () => ({ id: 'cart', items: [{ id: 'i', productVariant: variant, productVariantId: 'v', productId: 'p', quantity: 1 }] })) },
    order: { findUnique: vi.fn(async () => rawOrder) }, $transaction: vi.fn(async (action: (t: typeof tx) => unknown) => action(tx)) }
  return { db, tx, rawOrder }
})
vi.mock('../lib/db.js', () => ({ db: f.db }))
vi.mock('../services/bonus.service.js', () => ({ bonusService: { planOrderBonus: vi.fn(async () => ({ spendPoints: 0, spendDiscount: 0, accrualPlanned: 0 })) } }))
vi.mock('../services/loyalty-settings.service.js', () => ({ loyaltySettingsService: { get: vi.fn(async () => ({})) } }))
vi.mock('../services/cdek/quote.service.js', () => ({ deliveryQuote: () => ({ resolveForOrder: async () => ({ paidCost: 0, tariffCode: null, cityCode: null, point: null, quote: null }) }) }))
import { OrderService } from '../services/order.service.js'
import { PaymentService } from '../services/payment/payment.service.js'
afterEach(() => { vi.unstubAllEnvs() })
it('binds guest payment authorization to actual checkout session in the order transaction and preserves trusted amount/stock', async () => {
  const order = await new OrderService().createOrder({ customerId: 'email-customer', cart: { sessionId: 'actual-guest-session' } }, {
    deliveryMethod: 'pickup', recipient: { name: 'Fixture', phone: '+79999999999', email: 'fixture@example.com' }, expectedTotal: 12345,
  }, null, { warn: vi.fn() })
  expect(order.total).toBe(12345)
  expect(f.tx.$executeRaw.mock.calls).toContainEqual([expect.anything(), 'o', PaymentService.guestHash('actual-guest-session')])
  expect(f.tx.productVariant.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { stock: { decrement: 1 } } }))
})
it('DTO reports truthful disabled/test availability and never includes provider IDs or confirmation URLs', () => {
  const service = new OrderService()
  expect(service.formatOrderResponse(f.rawOrder as never).payment).toMatchObject({ status: 'disabled', confirmationUrl: null })
  vi.stubEnv('PS_YOOKASSA_MODE', 'test'); vi.stubEnv('PS_YOOKASSA_DEMO_SHOP_CONFIRMED', 'true')
  vi.stubEnv('PS_YOOKASSA_SHOP_ID', '123'); vi.stubEnv('PS_YOOKASSA_SECRET_KEY', 'fixture-only'); vi.stubEnv('PS_YOOKASSA_RETURN_BASE', 'https://shop.example')
  const payment = service.formatOrderResponse(f.rawOrder as never).payment
  expect(payment.status).toBe('test_available'); expect(payment.confirmationUrl).toBeNull()
  expect(JSON.stringify(payment)).not.toContain('private-id'); expect(JSON.stringify(payment)).not.toContain('fixture-only')
})
