import { describe, it, expect, vi } from 'vitest'
import Fastify from 'fastify'
import { registerPaymentRoutes } from '../routes/payments.js'
import { ApiError } from '../lib/errors.js'
import { PaymentService, paymentConfig, type Attempt, type PaymentOrder, type PaymentStore, type PaymentTx } from '../services/payment/payment.service.js'

const config = () => paymentConfig({ PS_YOOKASSA_MODE: 'test', PS_YOOKASSA_DEMO_SHOP_CONFIRMED: 'true',
  PS_YOOKASSA_SHOP_ID: '123', PS_YOOKASSA_SECRET_KEY: 'fixture-only', PS_YOOKASSA_RETURN_BASE: 'https://shop.example' })!

// In-memory transactional store fixture, NOT PostgreSQL concurrency evidence.
function fixture() {
  const order: PaymentOrder = { id: 'order-1', number: 'PS-000001', userId: 'owner', total: 12345,
    status: 'new', paymentStatus: 'pending', guestHash: null }
  let attempt: Attempt | null = null
  let queue = Promise.resolve()
  let paidCount = 0
  let failSave = false
  let afterPrepare = () => {}
  const store: PaymentStore = {
    async find() { return { ...order } },
    async findProvider(id) { return attempt?.providerId === id ? order.number : null },
    async prepare(_order, initial) { attempt ??= { ...initial }; afterPrepare(); return { ...attempt } },
    async locked(_number, action) {
      const previous = queue; let release!: () => void
      queue = new Promise<void>(r => { release = r }); await previous
      const saved = attempt ? { ...attempt } : null; const status = order.paymentStatus; const count = paidCount
      try {
        const tx: PaymentTx = { order: { ...order }, attempt: attempt && { ...attempt },
          async save(next) { if (failSave) throw Error('DB fixture failure'); attempt = { ...next } },
          async paid() { if (order.paymentStatus !== 'paid') { paidCount++; order.paymentStatus = 'paid' } } }
        return await action(tx)
      } catch (e) { attempt = saved; order.paymentStatus = status; paidCount = count; throw e }
      finally { release() }
    },
  }
  const result = () => ({ id: 'provider-1', test: true, status: 'pending', paid: false,
    amount: { value: '123.45', currency: 'RUB' }, metadata: { order_id: order.id, attempt_key: attempt!.key },
    recipient: { account_id: '123' }, confirmation: { type: 'redirect', confirmation_url: 'https://yoomoney.ru/checkout/fixture' } })
  const transport = { create: vi.fn(async () => result()), get: vi.fn(async () => result()) }
  let now = new Date('2026-01-01T00:00:00Z')
  const service = new PaymentService(config(), store, transport, () => now)
  return { order, service, transport, result, get attempt() { return attempt },
    get paidCount() { return paidCount }, failSave: () => { failSave = true }, recover: () => { failSave = false },
    afterPrepare: (action: () => void) => { afterPrepare = action },
    advance: () => { now = new Date(now.getTime() + 24 * 3600000) } }
}

describe('test-only payment boundary', () => {
  it('cancellation after preparation prevents creation under the order lock and retains the attempt', async () => {
    const f = fixture(); f.afterPrepare(() => { f.order.status = 'cancelled' })
    await expect(f.service.start(f.order.number, { userId: 'owner' })).rejects.toMatchObject({ code: 'PAYMENT_ORDER_UNAVAILABLE' })
    expect(f.transport.create).not.toHaveBeenCalled(); expect(f.attempt).toMatchObject({ providerId: null, status: 'unknown' })
    const saved = { ...f.attempt! }
    await expect(f.service.start(f.order.number, { userId: 'owner' })).rejects.toMatchObject({ code: 'PAYMENT_ORDER_UNAVAILABLE' })
    expect(f.attempt).toEqual(saved); expect(f.paidCount).toBe(0)
  })
  it('repeated late callbacks and owner retry retain pending evidence without paying or replacing it', async () => {
    const f = fixture(); await f.service.start(f.order.number, { userId: 'owner' })
    const saved = { ...f.attempt! }; f.order.status = 'cancelled'
    f.transport.get.mockImplementation(async () => ({ ...f.result(), status: 'succeeded', paid: true }))
    for (let i = 0; i < 2; i++)
      await expect(f.service.webhook('provider-1')).rejects.toMatchObject({ status: 409, code: 'PAYMENT_RECONCILIATION_REQUIRED' })
    await expect(f.service.start(f.order.number, { userId: 'owner' })).rejects.toMatchObject({ code: 'PAYMENT_ORDER_UNAVAILABLE' })
    expect(f.attempt).toEqual(saved); expect(f.order).toMatchObject({ status: 'cancelled', paymentStatus: 'pending' })
    expect(f.paidCount).toBe(0); expect(f.transport.create).toHaveBeenCalledTimes(1)
  })
  it('cancelled paid-start cannot return verified success and retains the genuinely paid evidence', async () => {
    const f = fixture(); await f.service.start(f.order.number, { userId: 'owner' })
    f.transport.get.mockImplementation(async () => ({ ...f.result(), status: 'succeeded', paid: true }))
    await f.service.webhook('provider-1')
    await expect(f.service.start(f.order.number, { userId: 'owner' })).resolves.toMatchObject({ status: 'succeeded' })
    const saved = { ...f.attempt! }; f.order.status = 'cancelled'
    await expect(f.service.start(f.order.number, { userId: 'owner' })).rejects.toMatchObject({ code: 'PAYMENT_RECONCILIATION_REQUIRED' })
    await expect(f.service.webhook('provider-1')).rejects.toMatchObject({ code: 'PAYMENT_RECONCILIATION_REQUIRED' })
    expect(f.attempt).toEqual(saved); expect(f.order.paymentStatus).toBe('paid'); expect(f.paidCount).toBe(1)
    expect(f.transport.create).toHaveBeenCalledTimes(1)
  })
  it('late callback HTTP response is reconciliation, never a successful ACK', async () => {
    const f = fixture(); await f.service.start(f.order.number, { userId: 'owner' })
    f.order.status = 'cancelled'
    f.transport.get.mockImplementation(async () => ({ ...f.result(), status: 'succeeded', paid: true }))
    const app = Fastify(); app.decorate('authenticateOptional', async () => {})
    app.setErrorHandler((e, _req, reply) => reply.code(e instanceof ApiError ? e.status : 500)
      .send({ error: { code: e instanceof ApiError ? e.code : 'INTERNAL_ERROR' } }))
    registerPaymentRoutes(app, f.service)
    try {
      for (let i = 0; i < 2; i++) {
        const r = await app.inject({ method: 'POST', url: '/api/v1/payments/yookassa/webhook', payload: {
          type: 'notification', event: 'payment.succeeded', object: { id: 'provider-1' } } })
        expect(r.statusCode).toBe(409); expect(r.json()).toEqual({ error: { code: 'PAYMENT_RECONCILIATION_REQUIRED' } })
      }
      expect(f.paidCount).toBe(0); expect(f.attempt).toMatchObject({ providerId: 'provider-1', status: 'pending' })
    } finally { await app.close() }
  })
  it('cancellation after an unknown provider result prevents create retry and preserves its original key', async () => {
    const f = fixture(); f.transport.create.mockRejectedValueOnce(Error('timeout fixture'))
    await expect(f.service.start(f.order.number, { userId: 'owner' })).rejects.toMatchObject({ code: 'PAYMENT_PROVIDER_UNAVAILABLE' })
    const saved = { ...f.attempt! }; f.order.status = 'cancelled'
    await expect(f.service.start(f.order.number, { userId: 'owner' })).rejects.toMatchObject({ code: 'PAYMENT_ORDER_UNAVAILABLE' })
    expect(f.attempt).toEqual(saved); expect(f.transport.create).toHaveBeenCalledTimes(1); expect(f.paidCount).toBe(0)
  })
  it.each(['failed', 'refunded'])('noncancelled %s replay still requires reconciliation', async paymentStatus => {
    const f = fixture(); await f.service.start(f.order.number, { userId: 'owner' }); f.order.paymentStatus = paymentStatus
    f.transport.get.mockImplementation(async () => ({ ...f.result(), status: 'succeeded', paid: true }))
    await expect(f.service.webhook('provider-1')).rejects.toMatchObject({ code: 'PAYMENT_RECONCILIATION_REQUIRED' })
    expect(f.order.paymentStatus).toBe(paymentStatus); expect(f.paidCount).toBe(0)
  })
  it('disabled mode returns truthful unavailability before accessing payment tables or transport', async () => {
    const find = vi.fn(async () => { throw Error('payment schema is not deployed') })
    const f = fixture()
    const store: PaymentStore = { find, findProvider: vi.fn(), prepare: vi.fn(), locked: vi.fn() }
    const disabled = new PaymentService(null, store, f.transport)
    await expect(disabled.start('PS-000001', {})).rejects.toMatchObject({ code: 'PAYMENT_DISABLED' })
    expect(find).not.toHaveBeenCalled(); expect(f.transport.create).not.toHaveBeenCalled()
  })
  it('does not present a manual paid flag as verified test payment or create another payment', async () => {
    const f = fixture(); f.order.paymentStatus = 'paid'
    await expect(f.service.start(f.order.number, { userId: 'owner' })).rejects.toMatchObject({ code: 'PAYMENT_UNVERIFIED' })
    expect(f.transport.create).not.toHaveBeenCalled()
  })
  it('rechecks paid state under the lock before creating when an admin changed it during preparation', async () => {
    const f = fixture(); f.afterPrepare(() => { f.order.paymentStatus = 'paid' })
    await expect(f.service.start(f.order.number, { userId: 'owner' })).rejects.toMatchObject({ code: 'PAYMENT_UNVERIFIED' })
    expect(f.transport.create).not.toHaveBeenCalled()
  })
  it('never restores refunded payment to paid on a replay', async () => {
    const f = fixture(); await f.service.start(f.order.number, { userId: 'owner' })
    f.order.paymentStatus = 'refunded'
    f.transport.get.mockImplementation(async () => ({ ...f.result(), status: 'succeeded', paid: true }))
    await expect(f.service.webhook('provider-1')).rejects.toMatchObject({ code: 'PAYMENT_RECONCILIATION_REQUIRED' })
    expect(f.order.paymentStatus).toBe('refunded'); expect(f.paidCount).toBe(0)
  })
  it('disabled by default; malformed, live or unattested config stays disabled', () => {
    expect(paymentConfig({})).toBeNull()
    for (const patch of [{ PS_YOOKASSA_MODE: 'live' }, { PS_YOOKASSA_DEMO_SHOP_CONFIRMED: '' },
      { PS_YOOKASSA_SHOP_ID: 'x' }, { PS_YOOKASSA_SECRET_KEY: '' },
      { PS_YOOKASSA_RETURN_BASE: 'http://shop.example' }, { PS_YOOKASSA_RETURN_BASE: 'https://evil@shop.example' }]) {
      expect(paymentConfig({ PS_YOOKASSA_MODE: 'test', PS_YOOKASSA_DEMO_SHOP_CONFIRMED: 'true',
        PS_YOOKASSA_SHOP_ID: '123', PS_YOOKASSA_SECRET_KEY: 'fixture', PS_YOOKASSA_RETURN_BASE: 'https://shop.example', ...patch })).toBeNull()
    }
  })
  it('creates a connected redirect from trusted minor units and configured return base', async () => {
    const f = fixture(); const view = await f.service.start(f.order.number, { userId: 'owner' })
    expect(view).toMatchObject({ status: 'pending', test: true, confirmationUrl: 'https://yoomoney.ru/checkout/fixture' })
    expect(f.transport.create.mock.calls[0]).toEqual([expect.objectContaining({ amount: { value: '123.45', currency: 'RUB' },
      capture: true, confirmation: { type: 'redirect', return_url: 'https://shop.example/checkout?payment=PS-000001' } }), f.attempt!.key])
  })
  it('owner and guest context isolation happens before provider access', async () => {
    const f = fixture()
    for (const identity of [{}, { userId: 'other' }, { sessionId: 'unknown' }])
      await expect(f.service.start(f.order.number, identity)).rejects.toMatchObject({ code: 'ORDER_NOT_FOUND' })
    f.order.guestHash = PaymentService.guestHash('real-session')
    await expect(f.service.start(f.order.number, { sessionId: 'real-session' })).resolves.toMatchObject({ test: true })
    expect(f.transport.create).toHaveBeenCalledTimes(1)
  })
  it.each(['test', 'id', 'amount', 'currency', 'order', 'attempt', 'recipient', 'url', 'paid'])('rejects inconsistent %s before exposing URL or marking paid', async field => {
    const f = fixture(); f.transport.create.mockImplementation(async () => {
      const r = f.result()
      if (field === 'test') r.test = false
      if (field === 'id') r.id = ''
      if (field === 'amount') r.amount.value = '1.00'
      if (field === 'currency') r.amount.currency = 'USD'
      if (field === 'order') r.metadata.order_id = 'other'
      if (field === 'attempt') r.metadata.attempt_key = 'other'
      if (field === 'recipient') r.recipient.account_id = 'other'
      if (field === 'url') r.confirmation.confirmation_url = 'javascript:alert(1)'
      if (field === 'paid') { r.status = 'succeeded'; r.paid = false }
      return r
    })
    await expect(f.service.start(f.order.number, { userId: 'owner' })).rejects.toMatchObject({ code: 'PAYMENT_UNVERIFIED' })
    expect(f.paidCount).toBe(0)
  })
  it('concurrent duplicate start creates once; repeat reads official object', async () => {
    const f = fixture(); await Promise.all([f.service.start(f.order.number, { userId: 'owner' }), f.service.start(f.order.number, { userId: 'owner' })])
    expect(f.transport.create).toHaveBeenCalledTimes(1); expect(f.transport.get).toHaveBeenCalledWith('provider-1')
  })
  it('timeout retries same persisted key and payload; expired unknown attempt never creates again', async () => {
    const f = fixture(); f.transport.create.mockRejectedValueOnce(Error('secret provider timeout'))
    await expect(f.service.start(f.order.number, { userId: 'owner' })).rejects.toMatchObject({ message: 'Не удалось проверить тестовую оплату' })
    await f.service.start(f.order.number, { userId: 'owner' })
    expect(f.transport.create.mock.calls[0]).toEqual(f.transport.create.mock.calls[1])
    const g = fixture(); g.transport.create.mockRejectedValue(Error('timeout'))
    await expect(g.service.start(g.order.number, { userId: 'owner' })).rejects.toBeDefined(); g.advance()
    await expect(g.service.start(g.order.number, { userId: 'owner' })).rejects.toMatchObject({ code: 'PAYMENT_RECONCILIATION_REQUIRED' })
    expect(g.transport.create).toHaveBeenCalledTimes(1)
  })
  it('forged webhook body is ignored, successful refetch pays at most once', async () => {
    const f = fixture(); await f.service.start(f.order.number, { userId: 'owner' })
    await f.service.webhook('provider-1'); expect(f.paidCount).toBe(0)
    f.transport.get.mockImplementation(async () => ({ ...f.result(), status: 'succeeded', paid: true }))
    await Promise.all([f.service.webhook('provider-1'), f.service.webhook('provider-1')]); expect(f.paidCount).toBe(1)
    expect(f.transport.create).toHaveBeenCalledTimes(1)
  })
  it('get rejects changed payment ID and live object', async () => {
    const f = fixture(); await f.service.start(f.order.number, { userId: 'owner' })
    for (const patch of [{ id: 'other' }, { test: false }]) {
      f.transport.get.mockImplementation(async () => ({ ...f.result(), ...patch }))
      await expect(f.service.webhook('provider-1')).rejects.toMatchObject({ code: 'PAYMENT_UNVERIFIED' })
    }
    expect(f.paidCount).toBe(0)
  })
  it('unknown webhook cannot create, canceled order cannot start, and undefined result cannot pay', async () => {
    const f = fixture(); await f.service.webhook('unknown-provider')
    expect(f.transport.create).not.toHaveBeenCalled(); expect(f.transport.get).not.toHaveBeenCalled()
    f.order.status = 'cancelled'
    await expect(f.service.start(f.order.number, { userId: 'owner' })).rejects.toMatchObject({ code: 'PAYMENT_ORDER_UNAVAILABLE' })
    f.order.status = 'new'; f.transport.create.mockResolvedValueOnce(undefined as never)
    await expect(f.service.start(f.order.number, { userId: 'owner' })).rejects.toMatchObject({ code: 'PAYMENT_UNVERIFIED' })
    expect(f.paidCount).toBe(0)
  })
  it('keeps canceled payment terminal without creating a replacement', async () => {
    const f = fixture()
    f.transport.create.mockImplementation(async () => ({ ...f.result(), status: 'canceled' }))
    f.transport.get.mockImplementation(async () => ({ ...f.result(), status: 'canceled' }))
    await f.service.start(f.order.number, { userId: 'owner' }); await f.service.start(f.order.number, { userId: 'owner' })
    expect(f.transport.create).toHaveBeenCalledTimes(1); expect(f.paidCount).toBe(0)
  })
  it.each(['pending', 'canceled', 'waiting_for_capture'])('%s does not pay or recreate', async status => {
    const f = fixture(); f.transport.create.mockImplementation(async () => ({ ...f.result(), status }))
    const view = await f.service.start(f.order.number, { userId: 'owner' }); expect(view.status).toBe(status)
    expect(f.paidCount).toBe(0)
    if (status !== 'pending') expect(view.confirmationUrl).toBeNull()
  })
  it('failed DB commit preserves the attempt key; retry cannot duplicate paid effects', async () => {
    const f = fixture(); f.failSave()
    await expect(f.service.start(f.order.number, { userId: 'owner' })).rejects.toThrow('DB fixture failure')
    const key = f.attempt!.key; f.recover()
    await f.service.start(f.order.number, { userId: 'owner' }); expect(f.attempt!.key).toBe(key)
    f.transport.get.mockImplementation(async () => ({ ...f.result(), status: 'succeeded', paid: true })); f.failSave()
    await expect(f.service.webhook('provider-1')).rejects.toThrow('DB fixture failure'); expect(f.paidCount).toBe(0)
    f.recover(); await f.service.webhook('provider-1'); await f.service.webhook('provider-1'); expect(f.paidCount).toBe(1)
  })
})
