import Fastify from 'fastify'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
const f = vi.hoisted(() => ({
  create: vi.fn(), guest: vi.fn(async () => ({ id: 'guest' })), cart: vi.fn(() => ({ sessionId: 'private' })),
  staff: vi.fn(async () => {}), plain: vi.fn(), sender: vi.fn(),
  db: { order: { findUnique: vi.fn(), findMany: vi.fn(), count: vi.fn() } },
}))
vi.mock('../services/order.service.js', () => ({ orderService: { createOrder: f.create } }))
vi.mock('../services/otp.service.js', () => ({ otpService: { findOrCreateUser: f.guest } }))
vi.mock('../services/cart.service.js', () => ({ cartService: { resolveCartOwner: f.cart } }))
vi.mock('../lib/db.js', () => ({ db: f.db }))
vi.mock('../services/mail/index.js', () => ({ createMailSender: f.sender }))
import orders from '../routes/orders/index.js'
import { registerCommonSchemas } from '../schemas/common.js'
import { ApiError, errorResponse } from '../lib/errors.js'
const payload = () => ({ deliveryMethod: 'pickup', recipient: { name: 'Private fixture', phone: '+79999999999', email: 'request@example.invalid' }, expectedTotal: 12500, consentGiven: true, consentOffer: true })
const saved = () => ({ id: '00000000-0000-4000-8000-000000000001', number: 'PS-000001', status: 'new',
  createdAt: '2026-12-24T00:00:00Z', deliveryMethod: 'pickup', recipient: { ...payload().recipient, email: 'saved@example.invalid' as string | null },
  items: [], subtotal: 12300, deliveryCost: 0, total: 12300,
  delivery: { trackNumber: null, trackUrl: null, carrierStatus: null, carrierStatusAt: null, point: null, periodMin: null, periodMax: null },
  payment: { status: 'test_available', provider: 'yookassa', confirmationUrl: null, paymentStatus: 'pending' },
})
const apps: ReturnType<typeof Fastify>[] = []
beforeEach(() => {
  vi.stubEnv('PS_ORDER_CONFIRMATION_EMAIL', 'on')
  f.guest.mockResolvedValue({ id: 'guest' }); f.cart.mockReturnValue({ sessionId: 'private' }); f.staff.mockResolvedValue(undefined)
  f.create.mockResolvedValue(saved()); f.plain.mockResolvedValue('smtp_accepted')
  f.sender.mockReturnValue({ sendPlain: f.plain })
})
afterEach(async () => { for (const app of apps.splice(0)) await app.close(); vi.resetAllMocks(); vi.unstubAllEnvs() })
async function fixture(member = false) {
  const logs: string[] = []
  const app = Fastify({ logger: { level: 'warn', stream: { write(line: string) { logs.push(line) } } } }); apps.push(app)
  registerCommonSchemas(app)
  app.decorate('authenticateOptional', async (req: any) => { if (member) req.user = { id: 'member', role: 'customer', proStatus: null } })
  app.decorate('authenticate', async () => {})
  app.decorate('telegram', { onNewOrder: f.staff } as never)
  app.setErrorHandler((error, _request, reply) => error instanceof ApiError
    ? reply.status(error.status).send(errorResponse(error)) : reply.status(error.validation ? 400 : 500).send(errorResponse(new ApiError(error.validation ? 400 : 500, 'PRIVATE_ERROR', 'private error'))))
  await app.register(orders); await app.ready()
  return { app, logs, post: (body: object = payload()) => app.inject({ method: 'POST', url: '/api/v1/orders', payload: body }) }
}
for (const flag of [undefined, '', 'off', 'true', '1']) {
  it(`default/unknown flag ${flag} disables customer mail and preserves 201`, async () => {
    if (flag === undefined) delete process.env.PS_ORDER_CONFIRMATION_EMAIL; else vi.stubEnv('PS_ORDER_CONFIRMATION_EMAIL', flag)
    const { post } = await fixture(); const res = await post()
    expect(res.statusCode).toBe(201); expect(res.json().confirmationEmail).toBe('disabled')
    expect(f.sender).not.toHaveBeenCalled(); expect(f.plain).not.toHaveBeenCalled(); expect(f.create).toHaveBeenCalledTimes(1)
  })
}
for (const member of [false, true]) {
  it(`${member ? 'member' : 'guest'} sends exactly once after saved result; real formatter has no links/secrets`, async () => {
    const { post } = await fixture(member)
    let commit!: (value: ReturnType<typeof saved>) => void
    const pending = new Promise<ReturnType<typeof saved>>(resolve => { commit = resolve })
    f.create.mockReturnValueOnce(pending)
    const response = post().then(res => res); await vi.waitFor(() => expect(f.create).toHaveBeenCalledTimes(1))
    expect(f.plain).not.toHaveBeenCalled(); commit(saved())
    const res = await response
    expect(res.statusCode).toBe(201)
    expect(res.json()).toMatchObject({ number: 'PS-000001', total: 12300, confirmationEmail: 'smtp_accepted', payment: saved().payment })
    expect(f.plain).toHaveBeenCalledTimes(1)
    expect(f.plain).toHaveBeenCalledWith('saved@example.invalid', 'Заказ PS-000001 принят', 'Ваш заказ PS-000001 принят.\nPerfect Skin')
    expect(f.staff).toHaveBeenCalledTimes(1); expect(f.create).toHaveBeenCalledTimes(1)
    expect(f.guest).toHaveBeenCalledTimes(member ? 0 : 1)
    for (const spy of Object.values(f.db.order)) expect(spy).not.toHaveBeenCalled()
  })
  for (const field of ['consentGiven', 'consentOffer']) {
    it(`${member ? 'member' : 'guest'} invalid ${field} never creates or mails`, async () => {
      const { post } = await fixture(member); const res = await post({ ...payload(), [field]: false })
      expect(res.statusCode).toBe(400); expect(f.create).not.toHaveBeenCalled(); expect(f.sender).not.toHaveBeenCalled()
    })
  }
  it(`${member ? 'member' : 'guest'} create failure never mails`, async () => {
    f.create.mockRejectedValueOnce(new ApiError(409, 'TOTAL_MISMATCH', 'private'))
    const { post } = await fixture(member); expect((await post()).statusCode).toBe(409)
    expect(f.sender).not.toHaveBeenCalled(); expect(f.staff).not.toHaveBeenCalled()
  })
}
it('member without saved email reports unavailable with no account fallback', async () => {
  const order = saved(); order.recipient.email = null; f.create.mockResolvedValueOnce(order)
  const body = payload(); delete (body.recipient as { email?: string }).email
  const { post } = await fixture(true); const res = await post(body)
  expect(res.statusCode).toBe(201); expect(res.json().confirmationEmail).toBe('unavailable'); expect(f.sender).not.toHaveBeenCalled()
})
for (const mode of ['reject', 'throw', 'factory', 'unknown', 'preview']) {
  it(`${mode} mail outcome keeps created order/payment and exposes no provider details`, async () => {
    const secret = 'smtp-private-secret saved@example.invalid https://private.invalid/otp'
    if (mode === 'reject') f.plain.mockRejectedValueOnce(new Error(secret))
    if (mode === 'throw') f.plain.mockImplementationOnce(() => { throw new Error(secret) })
    if (mode === 'factory') f.sender.mockImplementationOnce(() => { throw new Error(secret) })
    if (mode === 'unknown') f.plain.mockResolvedValueOnce(undefined)
    if (mode === 'preview') f.plain.mockResolvedValueOnce('preview')
    const { post, logs } = await fixture(); const res = await post()
    expect(res.statusCode).toBe(201)
    expect(res.json()).toMatchObject({ number: 'PS-000001', payment: saved().payment, confirmationEmail: mode === 'preview' ? 'preview' : 'failed' })
    expect(f.create).toHaveBeenCalledTimes(1); expect(f.staff).toHaveBeenCalledTimes(1)
    expect(f.plain).toHaveBeenCalledTimes(mode === 'factory' ? 0 : 1)
    expect(logs.join('')).not.toMatch(/saved@|private-secret|private.invalid|SMTP/)
    expect(res.body).not.toContain(secret)
    if (mode !== 'preview') expect(logs.join('')).toContain('Order confirmation email failed')
  })
}
it('unsafe order number cannot inject headers or unchecked content', async () => {
  f.create.mockResolvedValueOnce({ ...saved(), number: 'PS-000001\r\nBcc: other@example.invalid' })
  const { post } = await fixture(); const res = await post()
  expect(res.statusCode).toBe(201); expect(res.json().confirmationEmail).toBe('failed'); expect(f.plain).not.toHaveBeenCalled()
})
