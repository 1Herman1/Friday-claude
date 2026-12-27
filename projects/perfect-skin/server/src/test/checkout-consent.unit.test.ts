import Fastify from 'fastify'
import cookie from '@fastify/cookie'
import rateLimit from '@fastify/rate-limit'
import jwt from 'jsonwebtoken'
import { readFileSync } from 'node:fs'
import { afterEach, expect, it, vi } from 'vitest'
const f = vi.hoisted(() => ({
  create: vi.fn(), guest: vi.fn(async () => ({ id: 'guest-customer' })),
  cart: vi.fn(() => ({ sessionId: 'private-session' })), notify: vi.fn(async () => {}),
  db: { order: { findUnique: vi.fn(), findMany: vi.fn(), count: vi.fn() } },
  user: vi.fn(async () => ({ id: 'member', isActive: true, deletedAt: null, tokenVersion: 0, role: 'customer' })),
}))
vi.mock('../services/order.service.js', () => ({ orderService: { createOrder: f.create } }))
vi.mock('../services/otp.service.js', () => ({ otpService: { findOrCreateUser: f.guest } }))
vi.mock('../services/cart.service.js', () => ({ cartService: { resolveCartOwner: f.cart } }))
vi.mock('../lib/db.js', () => ({ db: f.db }))
import orders from '../routes/orders/index.js'
import authenticate from '../plugins/authenticate.js'
import { registerCommonSchemas } from '../schemas/common.js'
import { ApiError, errorResponse } from '../lib/errors.js'

const payload = () => ({ deliveryMethod: 'pickup', recipient: { name: 'Private fixture', phone: '+79999999999', email: 'fixture@example.invalid' }, expectedTotal: 12500, consentGiven: true, consentOffer: true })
const apps: ReturnType<typeof Fastify>[] = []
afterEach(async () => { for (const app of apps.splice(0)) await app.close(); vi.clearAllMocks(); vi.unstubAllEnvs() })
async function fixture(member: boolean) {
  // index.ts sets these options and leaves AJV at Fastify defaults (coerceTypes: 'array').
  const source = readFileSync(new URL('../index.ts', import.meta.url), 'utf8')
  expect(source).not.toMatch(/ajv\s*:|setValidatorCompiler/)
  const app = Fastify({ trustProxy: 'loopback', maxParamLength: 200 })
  apps.push(app)
  registerCommonSchemas(app)
  await app.register(cookie, { secret: 'private-fixture-cookie-secret', hook: 'preHandler' })
  await app.register(rateLimit, { max: 10000, timeWindow: '1 minute' })
  app.decorate('prisma', { user: { findUnique: f.user } } as never)
  app.decorate('telegram', { onNewOrder: f.notify } as never)
  vi.stubEnv('JWT_SECRET', 'private-fixture-jwt-secret')
  await app.register(authenticate)
  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof ApiError) return reply.status(error.status).send(errorResponse(error))
    if (error.validation) return reply.status(400).send(errorResponse(new ApiError(400, 'VALIDATION_ERROR', 'Неверные данные')))
    return reply.status(500).send({ message: error.message })
  })
  await app.register(orders)
  f.create.mockRejectedValue(new ApiError(409, 'PRIVATE_BOUNDARY', 'Private order boundary reached'))
  await app.ready()
  const cookies = { ps_sid: app.signCookie('private-session'), ...(member ? { ps_auth: jwt.sign({ userId: 'member', role: 'customer', tv: 0 }, 'private-fixture-jwt-secret') } : {}) }
  return { app, cookies }
}
const invalid = [undefined, false, 'true', 'false', 1, 0, null, '', [], [true], ['true'], {}]
for (const member of [false, true]) {
  for (const field of ['consentGiven', 'consentOffer'] as const) {
    it.each(invalid)(`${member ? 'member' : 'guest'} rejects ${field}=%j before auth/customer/cart/order/notification boundaries`, async value => {
      const { app, cookies } = await fixture(member)
      const body: Record<string, unknown> = payload()
      if (value === undefined) delete body[field]; else body[field] = value
      const before = JSON.stringify(body)
      const res = await app.inject({ method: 'POST', url: '/api/v1/orders', cookies, payload: body })
      expect(res.statusCode).toBe(400)
      expect(f.user).not.toHaveBeenCalled(); expect(f.guest).not.toHaveBeenCalled()
      expect(f.cart).not.toHaveBeenCalled(); expect(f.create).not.toHaveBeenCalled(); expect(f.notify).not.toHaveBeenCalled()
      for (const spy of Object.values(f.db.order)) expect(spy).not.toHaveBeenCalled()
      expect(JSON.stringify(body)).toBe(before)
    })
  }
  it(`${member ? 'member' : 'guest'} explicit true choices preserve owner, recipient and total`, async () => {
    const { app, cookies } = await fixture(member)
    const body = payload()
    if (member) delete (body.recipient as { email?: string }).email
    const res = await app.inject({ method: 'POST', url: '/api/v1/orders', cookies, payload: body })
    expect(res.statusCode).toBe(409); expect(res.json().error.code).toBe('PRIVATE_BOUNDARY')
    expect(f.create).toHaveBeenCalledTimes(1)
    expect(f.create).toHaveBeenCalledWith(
      member ? { customerId: 'member', cart: { userId: 'member' } } : { customerId: 'guest-customer', cart: { sessionId: 'private-session' } },
      body, member ? { role: 'customer', proStatus: null } : null, expect.anything())
    expect(f.guest).toHaveBeenCalledTimes(member ? 0 : 1)
    expect(f.cart).toHaveBeenCalledTimes(member ? 0 : 1)
  })
}

// Read only the order fixture objects; never import integration setup or connect to its DB.
// This checks consent plumbing against the registered route, not the integration scenarios.
import ts from 'typescript'
for (const name of ['checkout', 'checkout-cdek', 'bonus-checkout', 'pro', 'admin']) {
  it(`${name} existing order fixtures pass the consent boundary without masking their original scenarios`, async () => {
    const source = ts.createSourceFile(name, readFileSync(new URL(`./${name}.integration.test.ts`, import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true)
    const choices: Record<string, unknown>[] = []
    const visit = (node: ts.Node) => {
      if (ts.isObjectLiteralExpression(node)) {
        const properties = node.properties.filter(ts.isPropertyAssignment)
        const keys = properties.map(p => p.name.getText(source))
        if (keys.includes('recipient') && (keys.includes('expectedTotal') || keys.includes('deliveryMethod'))) {
          const consent: Record<string, unknown> = {}
          for (const p of properties) {
            if (['consentGiven', 'consentOffer'].includes(p.name.getText(source)))
              consent[p.name.getText(source)] = p.initializer.kind === ts.SyntaxKind.TrueKeyword
          }
          choices.push(consent)
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(source)
    expect(choices.length).toBeGreaterThan(0)
    const { app, cookies } = await fixture(true)
    for (const consent of choices) {
      const { consentGiven: _pd, consentOffer: _offer, ...base } = payload()
      const res = await app.inject({ method: 'POST', url: '/api/v1/orders', cookies, payload: { ...base, ...consent } })
      expect(res.statusCode).toBe(409)
      expect(res.json().error.code).toBe('PRIVATE_BOUNDARY')
    }
    expect(f.create).toHaveBeenCalledTimes(choices.length)
  })
}

for (const member of [false, true]) {
  it(`${member ? 'member' : 'guest'} accepted choices permit one private success and notification`, async () => {
    const { app, cookies } = await fixture(member)
    f.create.mockResolvedValueOnce({
      id: '00000000-0000-4000-8000-000000000001', number: 'PS-000001', status: 'new',
      createdAt: '2026-12-24T00:00:00Z', deliveryMethod: 'pickup', recipient: payload().recipient,
      items: [], subtotal: 12500, deliveryCost: 0, total: 12500,
      delivery: { trackNumber: null, trackUrl: null, carrierStatus: null, carrierStatusAt: null, point: null, periodMin: null, periodMax: null },
      payment: { status: 'disabled', provider: 'yookassa', confirmationUrl: null, paymentStatus: 'pending' },
    })
    const res = await app.inject({ method: 'POST', url: '/api/v1/orders', cookies, payload: payload() })
    expect(res.statusCode).toBe(201)
    expect(res.json()).toMatchObject({ number: 'PS-000001', total: 12500, payment: { confirmationUrl: null } })
    expect(f.create).toHaveBeenCalledTimes(1); expect(f.notify).toHaveBeenCalledTimes(1)
    expect(f.notify).toHaveBeenCalledWith('00000000-0000-4000-8000-000000000001')
  })
}
it('accepted choices do not bypass the existing guest email requirement', async () => {
  const { app, cookies } = await fixture(false)
  const body = payload(); delete (body.recipient as { email?: string }).email
  const res = await app.inject({ method: 'POST', url: '/api/v1/orders', cookies, payload: body })
  expect(res.statusCode).toBe(400); expect(res.json().error.code).toBe('EMAIL_REQUIRED')
  expect(f.guest).not.toHaveBeenCalled(); expect(f.cart).not.toHaveBeenCalled()
  expect(f.create).not.toHaveBeenCalled(); expect(f.notify).not.toHaveBeenCalled()
})
