import Fastify from 'fastify'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
const f = vi.hoisted(() => ({
  create: vi.fn(), smtp: vi.fn(), transport: vi.fn(), dev: false,
  db: { order: { findUnique: vi.fn(), findMany: vi.fn(), count: vi.fn() } },
}))
vi.mock('nodemailer', () => ({ default: { createTransport: f.transport } }))
vi.mock('../lib/env.js', () => ({ get isDevelopment() { return f.dev } }))
vi.mock('../services/order.service.js', () => ({ orderService: { createOrder: f.create } }))
vi.mock('../services/otp.service.js', () => ({ otpService: { findOrCreateUser: vi.fn(async () => ({ id: 'guest' })) } }))
vi.mock('../services/cart.service.js', () => ({ cartService: { resolveCartOwner: vi.fn(() => ({ sessionId: 'private' })) } }))
vi.mock('../lib/db.js', () => ({ db: f.db }))
import orders from '../routes/orders/index.js'
import { registerCommonSchemas } from '../schemas/common.js'
import { ProductionMailSender } from '../services/mail/index.js'
const recipient = { name: 'Private fixture', phone: '+79999999999', email: 'fixture@example.invalid' }
const saved = { id: '00000000-0000-4000-8000-000000000001', number: 'PS-000001', status: 'new',
  createdAt: '2026-12-24T00:00:00Z', deliveryMethod: 'pickup', recipient, items: [], subtotal: 12500, deliveryCost: 0, total: 12500,
  delivery: { trackNumber: null, trackUrl: null, carrierStatus: null, carrierStatusAt: null, point: null, periodMin: null, periodMax: null },
  payment: { status: 'test_available', provider: 'yookassa', confirmationUrl: null, paymentStatus: 'pending' },
}
const apps: ReturnType<typeof Fastify>[] = []
beforeEach(() => {
  vi.stubEnv('PS_ORDER_CONFIRMATION_EMAIL', 'on'); vi.stubEnv('SMTP_HOST', 'smtp.example.invalid')
  f.dev = false; f.create.mockResolvedValue(saved)
  f.transport.mockReturnValue({ sendMail: f.smtp }); f.smtp.mockResolvedValue({ accepted: [recipient.email], rejected: [] })
})
afterEach(async () => { for (const app of apps.splice(0)) await app.close(); vi.clearAllMocks(); vi.unstubAllEnvs(); vi.restoreAllMocks() })
async function post() {
  const app = Fastify(); apps.push(app); registerCommonSchemas(app)
  app.decorate('authenticateOptional', async () => {})
  app.decorate('authenticate', async () => {})
  app.decorate('telegram', { onNewOrder: async () => {} } as never)
  await app.register(orders)
  return app.inject({ method: 'POST', url: '/api/v1/orders', payload: { deliveryMethod: 'pickup', recipient, expectedTotal: 12500, consentGiven: true, consentOffer: true } })
}
it('actual sendPlain awaits fake SMTP acceptance and sends only bounded content', async () => {
  let accept!: (info: object) => void
  f.smtp.mockReturnValueOnce(new Promise(resolve => { accept = resolve }))
  let settled = false
  const response = post().then(res => { settled = true; return res })
  await vi.waitFor(() => expect(f.smtp).toHaveBeenCalledTimes(1))
  expect(settled).toBe(false); expect(f.create).toHaveBeenCalledTimes(1)
  accept({ accepted: [recipient.email], rejected: [] })
  const res = await response
  expect(res.statusCode).toBe(201); expect(res.json().confirmationEmail).toBe('smtp_accepted')
  expect(f.smtp).toHaveBeenCalledWith({ from: undefined, to: recipient.email, subject: 'Заказ PS-000001 принят', text: 'Ваш заказ PS-000001 принят.\nPerfect Skin' })
  expect(f.create).toHaveBeenCalledTimes(1)
})
it('missing SMTP is a failed notice on 201, never another order', async () => {
  delete process.env.SMTP_HOST
  const res = await post()
  expect(res.statusCode).toBe(201); expect(res.json().confirmationEmail).toBe('failed')
  expect(f.transport).not.toHaveBeenCalled(); expect(f.create).toHaveBeenCalledTimes(1)
})
it('SMTP rejection keeps order and payment without exposing error', async () => {
  f.smtp.mockRejectedValueOnce(new Error('private SMTP recipient password'))
  const res = await post()
  expect(res.statusCode).toBe(201); expect(res.json()).toMatchObject({ confirmationEmail: 'failed', payment: saved.payment })
  expect(res.body).not.toContain('password'); expect(f.create).toHaveBeenCalledTimes(1); expect(f.smtp).toHaveBeenCalledTimes(1)
})
it.each([{ accepted: [], rejected: [recipient.email] }, { accepted: ['other@example.invalid'] }, {}])('SMTP result %j without matching acceptance cannot claim acceptance', async info => {
  f.smtp.mockResolvedValueOnce(info)
  const res = await post()
  expect(res.statusCode).toBe(201); expect(res.json().confirmationEmail).toBe('failed')
  expect(f.create).toHaveBeenCalledTimes(1); expect(f.smtp).toHaveBeenCalledTimes(1)
})
it('development preview uses existing adapter without SMTP and cannot claim delivery', async () => {
  f.dev = true; const log = vi.spyOn(console, 'log').mockImplementation(() => {})
  const res = await post()
  expect(res.statusCode).toBe(201); expect(res.json().confirmationEmail).toBe('preview')
  expect(f.transport).not.toHaveBeenCalled(); expect(log.mock.calls.flat().join('')).not.toMatch(/fixture@|PS-000001|sent successfully|код/)
})
it('OTP send keeps existing rejection policy', async () => {
  f.smtp.mockRejectedValueOnce(new Error('private OTP failure'))
  await expect(new ProductionMailSender().send(recipient.email, '123456')).rejects.toThrow('private OTP failure')
})
it('acceptance matches normalized domain while preserving local-part case', async () => {
  f.smtp.mockResolvedValueOnce({ accepted: ['Fixture@example.invalid'], rejected: [] })
  await expect(new ProductionMailSender().sendPlain('Fixture@EXAMPLE.INVALID', 'private', 'private')).resolves.toBe('smtp_accepted')
})
it('receipt reporting leaves legacy callers free to ignore an unconfirmed receipt', async () => {
  f.smtp.mockResolvedValueOnce({ accepted: [], rejected: [] })
  await expect(new ProductionMailSender().sendPlain(recipient.email, 'private', 'private')).resolves.toBeUndefined()
})
