import Fastify from 'fastify'
import cookie from '@fastify/cookie'
import { it, expect, vi } from 'vitest'
import { registerPaymentRoutes } from '../routes/payments.js'
import { ApiError } from '../lib/errors.js'

async function fixture() {
  const app = Fastify()
  await app.register(cookie, { secret: 'fixture-only-cookie-signing-secret' })
  app.decorate('authenticateOptional', async (request: { user?: { id: string }; headers: Record<string, unknown> }) => {
    if (request.headers['x-fixture-user']) request.user = { id: String(request.headers['x-fixture-user']) }
  })
  app.setErrorHandler((err, _req, reply) => reply.status(err instanceof ApiError ? err.status : 500).send({ error: { code: err instanceof ApiError ? err.code : 'INTERNAL_ERROR' } }))
  const service = { start: vi.fn(async (_number: string, _identity: unknown) => ({ status: 'pending', test: true as const, confirmationUrl: 'https://yoomoney.ru/fixture' })),
    webhook: vi.fn(async (_id: string) => {}) }
  registerPaymentRoutes(app, service)
  await app.ready()
  return { app, service }
}
it('passes only authenticated user or verified signed guest session; marks response no-store', async () => {
  const { app, service } = await fixture()
  try {
    const url = '/api/v1/orders/PS-000001/payment'
    const signed = app.signCookie('checkout-session')
    const guest = await app.inject({ method: 'POST', url, cookies: { ps_sid: signed }, payload: { email: 'victim@example.com', userId: 'victim' } })
    expect(guest.statusCode).toBe(200); expect(guest.headers['cache-control']).toBe('no-store')
    expect(service.start).toHaveBeenLastCalledWith('PS-000001', { sessionId: 'checkout-session' })
    await app.inject({ method: 'POST', url, cookies: { ps_sid: 'forged' } })
    expect(service.start).toHaveBeenLastCalledWith('PS-000001', {})
    await app.inject({ method: 'POST', url, headers: { 'x-fixture-user': 'owner' }, cookies: { ps_sid: signed } })
    expect(service.start).toHaveBeenLastCalledWith('PS-000001', { userId: 'owner' })
  } finally { await app.close() }
})
it('webhook accepts only a bounded ID hint, ignores forged success fields and propagates verification failures', async () => {
  const { app, service } = await fixture()
  try {
    const url = '/api/v1/payments/yookassa/webhook'
    const payload = { type: 'notification', event: 'payment.succeeded', object: { id: 'provider-1', test: true, paid: true, amount: { value: '999.00' } } }
    const response = await app.inject({ method: 'POST', url, payload })
    expect(response.statusCode).toBe(200); expect(service.webhook).toHaveBeenCalledWith('provider-1')
    service.webhook.mockRejectedValueOnce(new ApiError(502, 'PAYMENT_UNVERIFIED', 'Не подтверждено'))
    expect((await app.inject({ method: 'POST', url, payload })).statusCode).toBe(502)
    expect((await app.inject({ method: 'POST', url, payload: { ...payload, object: { id: '../refunds' } } })).statusCode).toBe(400)
  } finally { await app.close() }
})
