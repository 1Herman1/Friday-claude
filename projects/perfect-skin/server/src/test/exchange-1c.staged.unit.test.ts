import fs from 'node:fs'
import path from 'node:path'
import Fastify, { type FastifyInstance } from 'fastify'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The legacy singleton must also use only our private inbox, even during RED.
vi.mock('os', () => ({ default: { tmpdir: () => process.env.PS_ONEC_TEST_TMP! } }))
const fake = vi.hoisted(() => ({
  syncLog: { create: vi.fn() },
  productVariant: { findUnique: vi.fn(), update: vi.fn() },
  $executeRaw: vi.fn(),
  $transaction: vi.fn(),
  order: { findMany: vi.fn() },
}))
vi.mock('../lib/db.js', () => ({ db: fake }))
import route from '../routes/exchange-1c.js'
import { exchange1cService } from '../services/exchange-1c.service.js'

const privateRoot = process.env.PS_ONEC_TEST_TMP!
if (!privateRoot || !path.isAbsolute(privateRoot)) throw Error('Explicit private fixture root required')
const inbox = path.join(privateRoot, 'ps-1c')
const auth = `Basic ${Buffer.from('synthetic-login:synthetic-password').toString('base64')}`
const xml = (sku = 'fixture-sku', quantity = 7) =>
  `<КоммерческаяИнформация><Товары><Товар><Артикул>${sku}</Артикул><Количество>${quantity}</Количество><ЦенаЗаЕдиницу>123.45</ЦенаЗаЕдиницу></Товар></Товары></КоммерческаяИнформация>`
let app: FastifyInstance
let stock: number

async function command(mode: string, filename: string | undefined, method: 'GET' | 'POST' = 'POST', payload?: string, authorization: string | null = auth) {
  const query = new URLSearchParams({ type: 'catalog', mode })
  if (filename !== undefined) query.set('filename', filename)
  return app.inject({ method, url: `/exchange/1c?${query}`, headers: {
    ...(authorization ? { authorization } : {}), ...(payload !== undefined ? { 'content-type': 'application/xml' } : {}),
  }, ...(payload !== undefined ? { payload } : {}) })
}
function noImportWrites() {
  expect(fake.$transaction).not.toHaveBeenCalled()
  expect(fake.productVariant.update).not.toHaveBeenCalled()
  expect(fake.$executeRaw).not.toHaveBeenCalled()
  expect(fake.syncLog.create.mock.calls.some(([arg]) => arg.data.direction === 'import' && arg.data.status === 'success')).toBe(false)
}

beforeEach(async () => {
  vi.resetAllMocks()
  vi.stubEnv('PS_1C_LOGIN', 'synthetic-login')
  vi.stubEnv('PS_1C_PASSWORD', 'synthetic-password')
  fs.rmSync(inbox, { recursive: true, force: true })
  fs.mkdirSync(inbox, { recursive: true })
  stock = 1
  fake.productVariant.findUnique.mockImplementation(async ({ where }) =>
    where.sku === 'fixture-sku' || where.externalId === 'fixture-id' ? { id: 'v1', productId: 'p1' } : null)
  fake.productVariant.update.mockImplementation(async ({ data }) => { stock = data.stock; return { id: 'v1' } })
  fake.$executeRaw.mockResolvedValue(1)
  fake.$transaction.mockImplementation(async (fn) => fn(fake))
  fake.syncLog.create.mockResolvedValue({})
  fake.order.findMany.mockResolvedValue([])
  app = Fastify({ logger: false })
  await app.register(route)
  await app.ready()
})
afterEach(async () => {
  await app.close()
  vi.unstubAllEnvs()
  fs.rmSync(inbox, { recursive: true, force: true })
  for (const name of ['outside.xml', 'bad_name.xml', 'bad-name.xml']) fs.rmSync(path.join(privateRoot, name), { force: true })
})

describe('actual staged route -> private file -> real parser/service -> fake DB', () => {
  it.each(['GET', 'POST'] as const)('imports exact uploaded XML via %s without a body and permits repeat import', async (method) => {
    expect((await command('file', 'import.xml', 'POST', xml())).body).toBe('success')
    expect(fs.readFileSync(path.join(inbox, 'import.xml'), 'utf8')).toBe(xml())
    for (let n = 0; n < 2; n++) expect((await command('import', 'import.xml', method)).body).toBe('success')
    expect(stock).toBe(7)
    expect(fake.productVariant.update).toHaveBeenCalledTimes(2)
    expect(fake.productVariant.update).toHaveBeenCalledWith({ where: { id: 'v1' }, data: { stock: 7, retailPrice: 12345 } })
    expect(fake.$executeRaw).toHaveBeenCalledTimes(2)
    expect(fake.syncLog.create).toHaveBeenLastCalledWith({ data: { direction: 'import', status: 'success', itemsCount: 1, errorText: null } })
  })
  it('ignores a different import request body and uses the named staged source', async () => {
    await command('file', 'import.xml', 'POST', xml())
    expect((await command('import', 'import.xml', 'POST', xml('fixture-sku', 999))).body).toBe('success')
    expect(stock).toBe(7)
  })
  it('does not replace a missing file with a valid XML request body', async () => {
    expect((await command('import', 'missing.xml', 'POST', xml())).body).toMatch(/^failure\n/)
    noImportWrites()
  })
  it.each(['', '<Каталог/>', '<Предложения><Предложение><Ид>fixture-id</Ид></Предложение></Предложения>', '<Товар><Артикул>fixture-sku</Артикул>'])('reports empty/unsupported/truncated staged source as failure: %s', async (content) => {
    // On the old source the body is deliberately also invalid, exposing ignored result.error.
    fs.writeFileSync(path.join(inbox, 'import.xml'), content)
    expect((await command('import', 'import.xml', 'POST', content)).body).toMatch(/^failure\n/)
    noImportWrites()
    expect(fake.syncLog.create).not.toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'success' }) }))
  })
  it('returns the real service empty-result error', async () => {
    expect(await exchange1cService.importCatalog('')).toEqual({ imported: 0, skipped: 0, error: 'No catalog items found in XML' })
    noImportWrites()
  })
  it('reports real delegate failure and a failed log', async () => {
    await command('file', 'import.xml', 'POST', xml())
    fake.$transaction.mockRejectedValueOnce(Error('synthetic DB failure'))
    expect((await command('import', 'import.xml')).body).toMatch(/^failure\n/)
    expect(fake.syncLog.create).toHaveBeenLastCalledWith({ data: expect.objectContaining({ direction: 'import', status: 'failed', itemsCount: 0 }) })
  })
  it('keeps skipped item counts truthful', async () => {
    await command('file', 'import.xml', 'POST', xml('unknown-sku'))
    expect((await command('import', 'import.xml')).body).toBe('success')
    expect(fake.productVariant.update).not.toHaveBeenCalled()
    expect(fake.syncLog.create).toHaveBeenLastCalledWith({ data: { direction: 'import', status: 'success', itemsCount: 0, errorText: '1 items skipped' } })
  })
})

describe('literal filename identity and containment', () => {
  const unsafe = [undefined, '', '.', '..', '../outside.xml', '/outside.xml', 'a/b.xml', 'a\\b.xml', 'a..xml', 'bad name.xml', 'bad%2fname.xml', 'bad\0name.xml']
  it.each(unsafe)('rejects upload identifier %j without normalizing or writing', async (filename) => {
    const result = await command('file', filename, 'POST', xml())
    expect(result.body).toMatch(/^failure\n/)
    expect(fs.readdirSync(inbox)).toEqual([])
    noImportWrites()
  })
  it.each(unsafe)('rejects import identifier %j even with valid body', async (filename) => {
    expect((await command('import', filename, 'POST', xml())).body).toMatch(/^failure\n/)
    noImportWrites()
  })
  it('service itself rejects traversal on write', () => {
    expect(() => exchange1cService.saveXmlFile('../outside.xml', xml())).toThrow()
    expect(fs.existsSync(path.join(privateRoot, 'outside.xml'))).toBe(false)
  })
  it.each(['file', 'import'])('rejects symlink targets for %s and preserves the private outside witness', async (mode) => {
    const outside = path.join(privateRoot, 'outside.xml')
    fs.writeFileSync(outside, xml('fixture-sku', 2))
    fs.symlinkSync(outside, path.join(inbox, 'import.xml'))
    expect((await command(mode, 'import.xml', 'POST', xml())).body).toMatch(/^failure\n/)
    expect(fs.readFileSync(outside, 'utf8')).toBe(xml('fixture-sku', 2))
    noImportWrites()
  })
  it.each(['file', 'import'])('rejects nonregular directory for %s', async (mode) => {
    fs.mkdirSync(path.join(inbox, 'import.xml'))
    expect((await command(mode, 'import.xml', 'POST', xml())).body).toMatch(/^failure\n/)
    noImportWrites()
  })
  it('accepts an upload above Fastify default but within the announced limit', async () => {
    const content = xml() + ' '.repeat(1_100_000)
    expect((await command('file', 'import.xml', 'POST', content)).body).toBe('success')
    expect((await command('import', 'import.xml')).body).toBe('success')
    expect(stock).toBe(7)
  })
  it('rejects an oversized staged file before any import', async () => {
    fs.writeFileSync(path.join(inbox, 'import.xml'), xml() + ' '.repeat(10_000_001))
    expect((await command('import', 'import.xml', 'POST', xml())).body).toMatch(/^failure\n/)
    noImportWrites()
  })
  it('does not expose filesystem paths or arbitrary delegate errors', async () => {
    const missing = await command('import', 'missing.xml')
    expect(missing.body).toMatch(/^failure\n/)
    expect(missing.body).not.toContain(privateRoot)
    await command('file', 'import.xml', 'POST', xml())
    fake.$transaction.mockRejectedValueOnce(Error('synthetic-sensitive-error'))
    const failed = await command('import', 'import.xml', 'POST', xml())
    expect(failed.body).toMatch(/^failure\n/)
    expect(failed.body).not.toContain('synthetic-sensitive-error')
    expect(fake.syncLog.create).toHaveBeenLastCalledWith({ data: expect.objectContaining({ status: 'failed', errorText: 'Import failed' }) })
  })
  it('preserves exact allowed basename', async () => {
    expect((await command('file', 'Import_2026-12.xml', 'POST', xml())).body).toBe('success')
    expect((await command('import', 'Import_2026-12.xml')).body).toBe('success')
    expect(fs.readdirSync(inbox)).toEqual(['Import_2026-12.xml'])
  })
  it('rejects an oversized service upload without creating a file', () => {
    expect(() => exchange1cService.saveXmlFile('large.xml', 'я'.repeat(5_000_001))).toThrow()
    expect(fs.existsSync(path.join(inbox, 'large.xml'))).toBe(false)
  })
})

describe('existing protocol and authorization controls', () => {
  it.each(['GET', 'POST'] as const)('denies unauthenticated %s import with no writes', async (method) => {
    expect((await command('import', 'import.xml', method, undefined, null)).statusCode).toBe(403)
    noImportWrites()
  })
  it('denies bad or unconfigured auth and upload without creating a file', async () => {
    expect((await command('file', 'import.xml', 'POST', xml(), 'Basic YmFkOmJhZA==')).statusCode).toBe(403)
    vi.stubEnv('PS_1C_PASSWORD', '')
    expect((await command('file', 'import.xml', 'POST', xml())).statusCode).toBe(403)
    expect(fs.readdirSync(inbox)).toEqual([])
    noImportWrites()
  })
  it.each(['GET', 'POST'] as const)('unknown %s mode never becomes a success', async (method) => {
    const result = await command('unknown', 'import.xml', method)
    expect(result.statusCode).toBe(400)
    expect(result.body).toBe('failure\nUnknown mode')
    noImportWrites()
  })
  it('preserves checkauth, init and sale export conventions', async () => {
    expect((await command('checkauth', undefined, 'GET')).body).toBe('success\nPHPSESSID\n')
    expect((await command('init', undefined, 'GET')).body).toBe('zip=no\nfile_limit=10000000')
    const result = await app.inject({ method: 'GET', url: '/exchange/1c?type=sale&mode=query', headers: { authorization: auth } })
    expect(result.statusCode).toBe(200)
    expect(result.headers['content-type']).toContain('application/xml')
    expect(result.body).toContain('<Документы>')
    expect(fake.order.findMany).toHaveBeenCalledOnce()
    expect((await app.inject({ method: 'POST', url: '/exchange/1c?type=sale&mode=success', headers: { authorization: auth } })).body).toBe('success')
  })
})
