import { it, expect, vi } from 'vitest'
vi.mock('../services/order-lifecycle.service.js', () => ({ markOrderPaid: vi.fn(async () => true) }))
import { markOrderPaid } from '../services/order-lifecycle.service.js'
import { PrismaPaymentStore } from '../services/payment/store.js'
import type { PrismaClient } from '../lib/db.js'
import type { Attempt } from '../services/payment/payment.service.js'
import { PaymentService } from '../services/payment/payment.service.js'

const attempt: Attempt = { orderId: 'o', key: 'key', startedAt: new Date(), amount: 12345,
  shopId: '123', returnUrl: 'https://shop.example/checkout', providerId: null, status: 'unknown' }
function delegates() {
  const order = { id: 'o', number: 'PS-000001', userId: 'u', total: 12345, paymentStatus: 'pending', status: 'new',
    paymentId: null as string | null, paidAt: null as Date | null }
  const saved = { ...attempt }
  vi.mocked(markOrderPaid).mockImplementation(async () => {
    order.paymentStatus = 'paid'; order.paidAt = new Date(); return true
  })
  const calls: string[] = []
  const raw = vi.fn(async (sql: TemplateStringsArray, ..._values: unknown[]) => {
    calls.push(sql.join('?'))
    if (sql.join('').includes('JOIN orders')) return [{ ...saved, paymentId: order.paymentId,
      orderStatus: order.status, orderPaymentStatus: order.paymentStatus, paidAt: order.paidAt }]
    if (sql.join('').includes('payment_attempts')) return [{ ...saved }]
    return [{ guestHash: 'bound-session-hash' }]
  })
  const execute = vi.fn(async (_sql: TemplateStringsArray, providerId: string, status: string) => {
    Object.assign(saved, { providerId, status }); return 1
  })
  const tx = { order: { findUnique: vi.fn(async () => ({ ...order })),
    update: vi.fn(async ({ data }: { data: Partial<typeof order> }) => Object.assign(order, data)) }, $queryRaw: raw, $executeRaw: execute }
  const client = { ...tx, $transaction: vi.fn(async (action: (t: typeof tx) => unknown) => action(tx)) }
  // Deliberately partial Prisma delegate fake; never a PrismaClient connected to a database.
  return { store: new PrismaPaymentStore(client as unknown as PrismaClient), client, tx, calls }
}
it('loads guest binding without exposing it through the API and prepares persisted key before the provider transaction', async () => {
  const f = delegates(); const order = await f.store.find('PS-000001')
  expect(order?.guestHash).toBe('bound-session-hash')
  const prepared = await f.store.prepare(order!, attempt)
  expect(prepared.key).toBe('key'); expect(f.tx.$queryRaw.mock.calls.some(c => c[0].join('').includes('ON CONFLICT'))).toBe(true)
})
it('locks order row and runs lifecycle and attempt write in the same transaction', async () => {
  const f = delegates()
  await f.store.locked('PS-000001', async tx => { await tx.paid(); await tx.save({ ...attempt, providerId: 'p', status: 'succeeded' }) })
  expect(f.calls[0]).toContain('FOR UPDATE')
  expect(markOrderPaid).toHaveBeenCalledWith(f.tx, expect.objectContaining({ orderId: 'o' }))
  expect(f.tx.order.update).toHaveBeenCalledWith({ where: { id: 'o' }, data: { paymentId: 'p' } })
  expect(f.tx.$executeRaw).toHaveBeenCalledTimes(1)
})
it('propagates failed lifecycle/DB transition; never acknowledges it as a paid success', async () => {
  const f = delegates(); vi.mocked(markOrderPaid).mockRejectedValueOnce(Error('DB transition failed'))
  await expect(f.store.locked('PS-000001', tx => tx.paid())).rejects.toThrow('DB transition failed')
  expect(f.tx.$executeRaw).not.toHaveBeenCalled()
})

// Transaction resolution and committed storage are independent boundaries here.
// A resolved callback can be discarded, as observed in the genuine deferred-COMMIT run.
function durabilityFixture() {
  const initial = { ...attempt, startedAt: new Date('2026-12-23T12:00:00.123Z') }
  let now = initial.startedAt
  const order = { id: 'o', number: 'PS-000001', userId: 'u', total: 12345,
    paymentStatus: 'pending', status: 'new', paymentId: null as string | null, paidAt: null as Date | null }
  let committed = { order: { ...order }, attempt: { ...initial } }
  let discard = false
  let readFailure = false
  let afterCommit = () => {}
  const reads: string[] = []
  function reader(state: typeof committed) {
    return vi.fn(async (sql: TemplateStringsArray) => {
      const text = sql.join('?')
      if (text.includes('SELECT o.number')) return [{ number: state.order.number }]
      if (text.includes('JOIN orders')) return [{ ...state.attempt, paymentId: state.order.paymentId,
        orderStatus: state.order.status, orderPaymentStatus: state.order.paymentStatus, paidAt: state.order.paidAt }]
      if (text.includes('payment_attempts')) return [{ ...state.attempt }]
      return []
    })
  }
  const client = {
    order: { findUnique: vi.fn(async () => ({ ...committed.order })) },
    $queryRaw: vi.fn(async (sql: TemplateStringsArray) => {
      reads.push(sql.join('?'))
      if (readFailure) throw Error('private database diagnostic')
      return reader(committed)(sql)
    }),
    $transaction: vi.fn(async (action: (tx: unknown) => Promise<unknown>) => {
      const working = { order: { ...committed.order }, attempt: { ...committed.attempt } }
      const tx = {
        order: { findUnique: vi.fn(async () => ({ ...working.order })),
          update: vi.fn(async ({ data }: { data: Partial<typeof order> }) => Object.assign(working.order, data)) },
        $queryRaw: reader(working),
        $executeRaw: vi.fn(async (_sql: TemplateStringsArray, providerId: string, status: string) => {
          Object.assign(working.attempt, { providerId, status }); return 1
        }),
      }
      vi.mocked(markOrderPaid).mockImplementation(async () => {
        working.order.paymentStatus = 'paid'; working.order.paidAt ??= new Date(); return true
      })
      const result = await action(tx)
      if (!discard) committed = working
      afterCommit()
      return result
    }),
  }
  const response = () => ({ id: 'p', test: true, status: 'succeeded', paid: true,
      amount: { value: '123.45', currency: 'RUB' }, recipient: { account_id: '123' },
      metadata: { order_id: 'o', attempt_key: 'key' } })
  const transport = { create: vi.fn(async () => response()), get: vi.fn(async () => response()) }
  const store = new PrismaPaymentStore(client as unknown as PrismaClient)
  const service = new PaymentService({ shopId: '123', secretKey: 'fixture-only', returnBase: 'https://shop.example' },
    store, transport, () => now)
  return { store, client, transport, service, reads, initial,
    get committed() { return committed },
    discard(value = true) { discard = value }, failRead() { readFailure = true },
    advance(ms: number) { now = new Date(initial.startedAt.getTime() + ms) },
    afterCommit(action: () => void) { afterCommit = action } }
}

it.each(['succeeded', 'pending'])('rejects resolved but rolled-back %s instead of returning a trusted payment view', async status => {
  const f = durabilityFixture(); f.discard()
  f.transport.create.mockImplementation(async () => ({ id: 'p', test: true, status, paid: status === 'succeeded',
    amount: { value: '123.45', currency: 'RUB' }, recipient: { account_id: '123' },
    metadata: { order_id: 'o', attempt_key: 'key' },
    confirmation: { type: 'redirect', confirmation_url: 'https://yoomoney.ru/checkout/fixture' } }))
  await expect(f.service.start('PS-000001', { userId: 'u' })).rejects.toMatchObject({ code: 'PAYMENT_RECONCILIATION_REQUIRED' })
  expect(f.committed.order).toMatchObject({ paymentStatus: 'pending', paymentId: null, paidAt: null })
  expect(f.committed.attempt).toEqual(f.initial)
  expect(f.transport.create).toHaveBeenCalledTimes(1)
  expect(f.client.$transaction).toHaveBeenCalledTimes(1)
})

it('binds the original Date with explicit UTC conversion and never extends an existing attempt on prepare', async () => {
  const f = delegates(); const order = await f.store.find('PS-000001')
  const date = new Date('2026-12-23T23:59:59.123Z')
  await f.store.prepare(order!, { ...attempt, startedAt: date })
  const insert = f.tx.$queryRaw.mock.calls.find(c => c[0].join('').includes('INSERT INTO'))!
  expect(insert[0].join('?')).toContain("(?::timestamptz AT TIME ZONE 'UTC')")
  expect(insert[1 + 2]).toBe(date)
  const repeated = await f.store.prepare(order!, { ...attempt, key: 'replacement', startedAt: new Date(date.getTime() + 3600000) })
  expect(repeated).toEqual(attempt)
  expect(insert[0].join('')).toContain('ON CONFLICT ("orderId") DO NOTHING')
})

it.each([23 * 3600000 - 1, 23 * 3600000, 23 * 3600000 + 1])('enforces the persisted 23h idempotency boundary at %ims', async age => {
  const f = durabilityFixture(); f.advance(age)
  if (age < 23 * 3600000) {
    await expect(f.service.start('PS-000001', { userId: 'u' })).resolves.toMatchObject({ status: 'succeeded' })
    expect(f.transport.create).toHaveBeenCalledTimes(1)
  } else {
    await expect(f.service.start('PS-000001', { userId: 'u' })).rejects.toMatchObject({ code: 'PAYMENT_RECONCILIATION_REQUIRED' })
    expect(f.transport.create).not.toHaveBeenCalled()
  }
  expect(f.committed.attempt.startedAt).toEqual(f.initial.startedAt)
  expect(f.committed.attempt.key).toBe(f.initial.key)
})

it('returns success only after committed readback and permits identical paid replays', async () => {
  const f = durabilityFixture()
  await expect(f.service.start('PS-000001', { userId: 'u' })).resolves.toMatchObject({ status: 'succeeded' })
  const saved = { ...f.committed.attempt }; const paidAt = f.committed.order.paidAt
  await expect(f.service.start('PS-000001', { userId: 'u' })).resolves.toMatchObject({ status: 'succeeded' })
  expect(f.reads.filter(s => s.includes('JOIN orders'))).toHaveLength(2)
  expect(f.committed.attempt).toEqual(saved); expect(f.committed.order.paidAt).toEqual(paidAt)
  expect(f.transport.create).toHaveBeenCalledTimes(1)
  expect(f.transport.get).toHaveBeenCalledTimes(1)
})

it('readback failure is controlled reconciliation and preserves committed provider and paid history', async () => {
  const f = durabilityFixture(); f.afterCommit(() => f.failRead())
  await expect(f.service.start('PS-000001', { userId: 'u' })).rejects.toMatchObject({
    code: 'PAYMENT_RECONCILIATION_REQUIRED', status: 409 })
  expect(f.committed.order.paymentStatus).toBe('paid'); expect(f.committed.order.paidAt).toBeInstanceOf(Date)
  expect(f.committed.attempt).toMatchObject({ providerId: 'p', status: 'succeeded', key: 'key' })
  expect(f.client.$transaction).toHaveBeenCalledTimes(1)
})

it.each(['cancel', 'attempt', 'order', 'paidAt', 'payload'])('ambiguous committed %s change fails closed without repairing or retrying', async field => {
  const f = durabilityFixture()
  f.afterCommit(() => {
    if (field === 'cancel') f.committed.order.status = 'cancelled'
    if (field === 'attempt') f.committed.attempt.providerId = 'other'
    if (field === 'order') f.committed.order.paymentId = 'other'
    if (field === 'paidAt') f.committed.order.paidAt = null
    if (field === 'payload') f.committed.attempt.amount++
  })
  await expect(f.service.start('PS-000001', { userId: 'u' })).rejects.toMatchObject({ code: 'PAYMENT_RECONCILIATION_REQUIRED' })
  expect(f.client.$transaction).toHaveBeenCalledTimes(1); expect(f.transport.create).toHaveBeenCalledTimes(1)
  expect(f.committed.order.paymentStatus).toBe('paid')
})

it('a later explicit retry after rolled-back success uses the same immutable key and payload', async () => {
  const f = durabilityFixture(); f.discard()
  await expect(f.service.start('PS-000001', { userId: 'u' })).rejects.toMatchObject({ code: 'PAYMENT_RECONCILIATION_REQUIRED' })
  f.discard(false)
  await expect(f.service.start('PS-000001', { userId: 'u' })).resolves.toMatchObject({ status: 'succeeded' })
  expect(f.transport.create.mock.calls[0]).toEqual(f.transport.create.mock.calls[1])
  expect(f.committed.attempt).toMatchObject({ key: f.initial.key, startedAt: f.initial.startedAt,
    amount: f.initial.amount, shopId: f.initial.shopId, returnUrl: f.initial.returnUrl })
})

it.each(['pending', 'waiting_for_capture', 'canceled'])('committed %s and its replay retain their normal payment semantics', async status => {
  const f = durabilityFixture()
  const response = async () => ({ id: 'p', test: true, status, paid: false,
    amount: { value: '123.45', currency: 'RUB' }, recipient: { account_id: '123' },
    metadata: { order_id: 'o', attempt_key: 'key' },
    confirmation: { type: 'redirect', confirmation_url: 'https://yoomoney.ru/checkout/fixture' } })
  f.transport.create.mockImplementation(response); f.transport.get.mockImplementation(response)
  await expect(f.service.start('PS-000001', { userId: 'u' })).resolves.toMatchObject({ status })
  f.advance(24 * 3600000)
  await expect(f.service.start('PS-000001', { userId: 'u' })).resolves.toMatchObject({ status })
  expect(f.committed.order).toMatchObject({ paymentStatus: 'pending', paidAt: null, paymentId: 'p' })
  expect(f.transport.create).toHaveBeenCalledTimes(1); expect(f.transport.get).toHaveBeenCalledTimes(1)
  expect(f.committed.attempt.startedAt).toEqual(f.initial.startedAt)
})

it('a rolled-back callback is rejected and retains the known provider identity', async () => {
  const f = durabilityFixture(); f.discard()
  Object.assign(f.committed.attempt, { providerId: 'p', status: 'pending' }); f.committed.order.paymentId = 'p'
  await expect(f.service.webhook('p')).rejects.toMatchObject({ code: 'PAYMENT_RECONCILIATION_REQUIRED' })
  expect(f.committed.attempt).toMatchObject({ providerId: 'p', status: 'pending', key: 'key' })
  expect(f.committed.order.paymentStatus).toBe('pending'); expect(f.transport.create).not.toHaveBeenCalled()
})

it('a cancelled callback remains read-only reconciliation without post-transaction writes', async () => {
  const f = durabilityFixture()
  Object.assign(f.committed.attempt, { providerId: 'p', status: 'pending' }); f.committed.order.status = 'cancelled'
  const before = structuredClone(f.committed)
  await expect(f.service.webhook('p')).rejects.toMatchObject({ code: 'PAYMENT_RECONCILIATION_REQUIRED' })
  expect(f.committed).toEqual(before); expect(f.transport.get).not.toHaveBeenCalled()
  expect(f.reads.filter(s => s.includes('SELECT a.*'))).toHaveLength(0)
})
