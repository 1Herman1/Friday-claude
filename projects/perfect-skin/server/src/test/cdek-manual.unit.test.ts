import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import Fastify, { type FastifyInstance } from 'fastify'
import { readFileSync } from 'node:fs'
import { cdekAdminRoutes } from '../routes/admin/cdek.js'
import { checkRole } from '../middleware/check-role.js'
import { ApiError, errorResponse } from '../lib/errors.js'
import { CdekOrderSync } from '../services/cdek/order-sync.js'
import { parseCdekConfig } from '../services/cdek/config.js'
import { CdekClient, type CdekOrderInfo } from '../services/cdek/client.js'
import { CdekHttp, CdekUnavailableError, CdekRejectedError } from '../services/cdek/http.js'
import { setCdekSync } from '../services/cdek/registry.js'

const fake = vi.hoisted(() => ({
  order: { findUnique: vi.fn(), findUniqueOrThrow: vi.fn(), updateMany: vi.fn(), update: vi.fn() },
  getOrder: vi.fn(),
}))
vi.mock('../lib/db.js', () => ({ db: { order: fake.order } }))
vi.mock('../services/order-lifecycle.service.js', () => ({ changeOrderStatus: vi.fn() }))
vi.mock('../services/admin-order.service.js', () => ({ adminOrderService: { getOrder: fake.getOrder } }))

const id = '11111111-1111-4111-8111-111111111111'
const uuid = '22222222-2222-4222-8222-222222222222'
const now = Date.parse('2026-12-24T09:00:00Z')
const config = parseCdekConfig({ PS_CDEK_CLIENT_ID: 'fixture', PS_CDEK_CLIENT_SECRET: 'fixture', PS_CDEK_AUTO_CREATE: 'off' }, 'offline')!
const info: CdekOrderInfo = { uuid, number: 'fixture', cdekNumber: null, requestState: 'ACCEPTED', requestErrors: [], statuses: [] }
const client = new CdekClient(new CdekHttp(config, async () => { throw new Error('Unexpected provider call') }), config)
const create = vi.spyOn(client, 'createOrder')
const poll = vi.spyOn(client, 'getOrder')
const lookup = vi.spyOn(client, 'findOrderByNumber')
const notifier = { onCdekProblem: vi.fn() }
const mail = { send: vi.fn(), sendPlain: vi.fn() }
const log = { info: vi.fn(), warn: vi.fn() }
const sync = () => new CdekOrderSync({ cdek: { config, client }, notifier, mail, log, publicUrl: '', now: () => now, sleep: async () => {} })

type Row = {
  status: string; paymentStatus: string; deliveryMethod: string; cdekState: string | null;
  cdekUuid: string | null; cdekRequestedAt: Date | null; cdekError: string | null;
  cdekNumber: string | null; recipientEmail: null; user: { email: null };
}
let row: Row
let app: FastifyInstance

beforeEach(async () => {
  vi.clearAllMocks()
  row = {
    status: 'packed', paymentStatus: 'paid', deliveryMethod: 'cdek_pvz', cdekState: null,
    cdekUuid: null, cdekRequestedAt: null, cdekError: null, cdekNumber: null, recipientEmail: null, user: { email: null },
  }
  fake.order.findUnique.mockImplementation(async () => ({ ...row }))
  // Stateful repository boundary: evaluates the actual claim predicates rather than queuing success counts.
  fake.order.updateMany.mockImplementation(async ({ where, data }) => {
    const stateMatches = where.OR?.some((part: { cdekState: string | null; cdekRequestedAt?: { lt: Date } }) =>
      part.cdekState === row.cdekState && (!part.cdekRequestedAt || (row.cdekRequestedAt !== null && row.cdekRequestedAt < part.cdekRequestedAt.lt))) ?? where.cdekState === row.cdekState
    const eligible = stateMatches && (!where.deliveryMethod || row.deliveryMethod !== where.deliveryMethod.not) &&
      (!where.status || !where.status.notIn.includes(row.status)) && (!where.paymentStatus || where.paymentStatus === row.paymentStatus)
    if (!eligible) return { count: 0 }
    Object.assign(row, data)
    return { count: 1 }
  })
  fake.order.update.mockImplementation(async ({ data }) => { Object.assign(row, data); return { ...row } })
  fake.order.findUniqueOrThrow.mockResolvedValue({
    number: 'PS-FIXTURE', deliveryMethod: 'cdek_pvz', cdekPvzCode: 'FIXTURE', cdekCityCode: 44,
    cdekTariffCode: 136, deliveryAddress: null, recipientName: 'Fixture', recipientPhone: '+79990000000', items: [],
  })
  fake.getOrder.mockImplementation(async () => ({ id, cdek: { uuid: row.cdekUuid, state: row.cdekState } }))
  create.mockResolvedValue({ uuid })
  poll.mockResolvedValue(info)
  lookup.mockResolvedValue(null)
  setCdekSync(sync())
  app = Fastify({ logger: false })
  app.addSchema({ $id: 'ps.adminOrder', type: 'object', additionalProperties: true })
  app.addSchema({ $id: 'ps.error', type: 'object', additionalProperties: true })
  app.setErrorHandler((error, _req, reply) => {
    if (error instanceof ApiError) return reply.code(error.status).send(errorResponse(error))
    return reply.code(error.statusCode ?? 500).send({ error: { code: 'UNEXPECTED_ERROR' } })
  })
  app.addHook('onRequest', async (request) => {
    const role = request.headers['x-fixture-role']
    if (typeof role === 'string') request.user = {
      id: 'fixture-staff', role, email: 'fixture@example.invalid', name: 'Fixture', phone: '+79990000000',
      proStatus: null, tokenVersion: 0,
    }
  })
  await cdekAdminRoutes(app, [checkRole(['super_admin', 'orders_manager'])])
  await app.ready()
})
afterEach(async () => { setCdekSync(null); await app.close() })

const submit = (role: string | null = 'orders_manager', force = false) => app.inject({
  method: 'POST', url: `/orders/${id}/cdek`, payload: { force },
  headers: role === null ? {} : { 'x-fixture-role': role },
})

it('unpaid order is denied without provider request', async () => {
  row.paymentStatus = 'pending'
  const res = await submit()
  expect(res.statusCode).toBe(409)
  expect(res.json().error.code).toBe('ORDER_NOT_PAID')
  expect(create).not.toHaveBeenCalled()
})

it('paid manual request creates once and returns the saved UUID', async () => {
  const res = await submit()
  expect(res.statusCode).toBe(200)
  expect(res.json().cdek.uuid).toBe(uuid)
  expect(create).toHaveBeenCalledTimes(1)
  expect(row.cdekState).toBe('accepted')
})

it('confirmed provider number is saved and repeat returns the same created shipment', async () => {
  poll.mockResolvedValueOnce({ ...info, cdekNumber: 'FIXTURE-TRACK', requestState: 'SUCCESSFUL' })
  expect((await submit()).statusCode).toBe(200)
  expect(row.cdekState).toBe('created')
  expect(row.cdekNumber).toBe('FIXTURE-TRACK')
  expect((await submit()).json().cdek.uuid).toBe(uuid)
  expect(create).toHaveBeenCalledTimes(1)
  expect(mail.sendPlain).not.toHaveBeenCalled()
})

it('pickup order never creates a shipment', async () => {
  row.deliveryMethod = 'pickup'
  expect((await submit()).json().error.code).toBe('CDEK_NOT_APPLICABLE')
  expect(create).not.toHaveBeenCalled()
})

it('disabled integration denies the manual route', async () => {
  setCdekSync(null)
  expect((await submit()).json().error.code).toBe('CDEK_DISABLED')
  expect(create).not.toHaveBeenCalled()
})

it('second click returns the existing UUID without another create', async () => {
  expect((await submit()).statusCode).toBe(200)
  const again = await submit()
  expect(again.statusCode).toBe(200)
  expect(again.json().cdek.uuid).toBe(uuid)
  expect(create).toHaveBeenCalledTimes(1)
})

it('simultaneous request cannot create twice; unresolved claim reports conflict', async () => {
  let release!: () => void
  let entered!: () => void
  const started = new Promise<void>((resolve) => { entered = resolve })
  const blocked = new Promise<void>((resolve) => { release = resolve })
  create.mockImplementationOnce(async () => { entered(); await blocked; return { uuid } })
  const first = submit().then((res) => res)
  await started
  const second = await submit()
  expect(second.statusCode).toBe(409)
  expect(second.json().error.code).toBe('CDEK_ALREADY_SUBMITTED')
  expect(second.json().cdek).toBeUndefined()
  release()
  expect((await first).statusCode).toBe(200)
  expect(create).toHaveBeenCalledTimes(1)
  expect((await submit()).json().cdek.uuid).toBe(uuid)
})

it.each(['cancelled', 'delivered'])('%s order is excluded', async (status) => {
  row.status = status
  expect((await submit()).json().error.code).toBe('CDEK_NOT_APPLICABLE')
  expect(create).not.toHaveBeenCalled()
})

it.each([null, 'user', 'products_manager', 'content_manager'])('role %s cannot dispatch', async (role) => {
  expect((await submit(role)).statusCode).toBe(role === null ? 401 : 403)
  expect(fake.order.updateMany).not.toHaveBeenCalled()
  expect(create).not.toHaveBeenCalled()
})

it('force exception remains super_admin only', async () => {
  row.paymentStatus = 'pending'
  expect((await submit('orders_manager', true)).statusCode).toBe(403)
  expect(create).not.toHaveBeenCalled()
  expect((await submit('super_admin', true)).statusCode).toBe(200)
  expect(create).toHaveBeenCalledTimes(1)
})

it.each(['cancelled', 'delivered'])('force cannot bypass %s exclusion', async (status) => {
  row.status = status
  row.paymentStatus = 'pending'
  expect((await submit('super_admin', true)).statusCode).toBe(409)
  expect(create).not.toHaveBeenCalled()
})

it('provider unavailable leaves an uncertain claim and never reports success', async () => {
  create.mockRejectedValueOnce(new CdekUnavailableError('timeout'))
  const res = await submit()
  expect(res.statusCode).toBe(503)
  expect(row.cdekState).toBe('creating')
  expect(row.cdekUuid).toBeNull()
  expect((await submit()).statusCode).toBe(409)
  expect(create).toHaveBeenCalledTimes(1)
})

it('provider rejection returns 422 and records the error', async () => {
  create.mockRejectedValueOnce(new CdekRejectedError(400, ['fixture rejected']))
  const res = await submit()
  expect(res.statusCode).toBe(422)
  expect(row.cdekState).toBe('invalid')
  expect(row.cdekError).toBe('fixture rejected')
})

it('unexpected provider failure remains a failure without accepted UUID', async () => {
  create.mockRejectedValueOnce(new Error('fixture unexpected failure'))
  expect((await submit()).statusCode).toBe(500)
  expect(row.cdekUuid).toBeNull()
  expect(row.cdekState).toBe('creating')
})

it('stale claim adopts provider shipment by prefixed order number without another create', async () => {
  row.cdekState = 'creating'
  row.cdekRequestedAt = new Date(now - 6 * 60_000)
  lookup.mockResolvedValueOnce({ ...info, number: config.orderNumberPrefix + 'PS-FIXTURE' })
  const res = await submit()
  expect(res.statusCode).toBe(200)
  expect(res.json().cdek.uuid).toBe(uuid)
  expect(create).not.toHaveBeenCalled()
})

it('INVALID during initial polling must not become a successful manual response', async () => {
  poll.mockResolvedValueOnce({ ...info, requestState: 'INVALID', requestErrors: ['fixture invalid'] })
  const res = await submit()
  expect(res.statusCode).toBe(422)
  expect(res.json().error.code).toBe('CDEK_REJECTED')
  expect(row.cdekState).toBe('invalid')
})

it('unknown create response is rejected by the real client schema using fake HTTP', async () => {
  const fetchFixture = vi.fn(async (url: string | URL | Request) => new Response(JSON.stringify(
    String(url).endsWith('/oauth/token') ? { access_token: 'fixture-token', expires_in: 3600, token_type: 'bearer' } : { entity: {} }
  ), { status: 200, headers: { 'Content-Type': 'application/json' } }))
  const actualClient = new CdekClient(new CdekHttp(config, fetchFixture), config)
  setCdekSync(new CdekOrderSync({ cdek: { config, client: actualClient }, notifier, mail, log, publicUrl: '' }))
  const res = await submit()
  expect(res.statusCode).toBe(503)
  expect(row.cdekState).toBe('creating')
  expect(row.cdekUuid).toBeNull()
  expect(fetchFixture).toHaveBeenCalledTimes(2)
})

it('selected manual mode and default never auto-create after payment', async () => {
  expect(config.autoCreate).toBe('off')
  expect(parseCdekConfig({ PS_CDEK_CLIENT_ID: 'fixture', PS_CDEK_CLIENT_SECRET: 'fixture' })?.autoCreate).toBe('off')
  await sync().onOrderPaid(id)
  expect(fake.order.findUnique).not.toHaveBeenCalled()
  expect(create).not.toHaveBeenCalled()
})

it('source wiring registers CDEK under authentication and order-manager role guards', () => {
  const source = readFileSync(new URL('../routes/admin/index.ts', import.meta.url), 'utf8')
  expect(source).toContain("const ordersPreHandlers = [app.authenticate, checkRole(['super_admin', 'orders_manager'])]")
  expect(source).toContain('cdekAdminRoutes(instance, ordersPreHandlers)')
})
