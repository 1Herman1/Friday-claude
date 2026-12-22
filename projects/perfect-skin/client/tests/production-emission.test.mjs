// Inspects and executes the genuine production emission without a browser/server.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import ts from 'typescript'
import Fastify from 'fastify'
const root = new URL('../', import.meta.url).pathname
const dist = root + 'dist/'
const assets = readdirSync(dist + 'assets/').filter(n => n.endsWith('.js'))
const js = assets.map(n => readFileSync(dist + 'assets/' + n, 'utf8')).join('\n')

test('genuine public emission excludes preview selection, snapshot transport and fabricated reviews', () => {
  for (const fragment of ['/__preview/', '/__catalog-group-review/', '/product-angles/', 'employee-native.png', 'demo-v1', 'Пример отзыва', 'ps_demo_cart', 'SNAPSHOT_READ_ONLY', '/snapshot/catalog.json']) {
    assert(!js.includes(fragment), 'unexpected private/demo/snapshot runtime: ' + fragment)
  }
  assert(js.includes('https://t.me/isseimi_and_glacce'))
  assert(!js.includes('https://t.me/isseimi_and_glacee'))
  assert(!js.includes('FILTER_UNAVAILABLE'))
  assert(!assets.some(n => /^(?:home-demo|snapshot|snapshot-bootstrap)-/.test(n)))
  const html = readFileSync(dist + 'index.html', 'utf8')
  assert(!html.includes('/snapshot/catalog.json'))
  for (const forbidden of ['__preview', '__catalog-group-review', 'product-angles', 'gallery-review-sources']) {
    assert(!readdirSync(dist).includes(forbidden))
  }
})

test('exact emitted fetchApi sends cookie requests to the current origin and retains real errors', async t => {
  const name = assets.find(n => n.startsWith('api-') && !/-r[a-f0-9]{20}-/.test(n))
  assert(name)
  const source = readFileSync(dist + 'assets/' + name, 'utf8')
  const ast = ts.createSourceFile(name, source, ts.ScriptTarget.Latest, true)
  const declaration = ast.statements.find(n => ts.isFunctionDeclaration(n) && n.getText(ast).includes('NETWORK_ERROR'))
  assert(declaration)
  const exports = ast.statements.find(n => ts.isExportDeclaration(n) && n.exportClause?.elements?.some(e => e.propertyName?.text === declaration.name.text))
  const exported = exports.exportClause.elements.find(e => e.propertyName?.text === declaration.name.text).name.text
  const api = (await import(pathToFileURL(dist + 'assets/' + name)))[exported]
  const originalFetch = globalThis.fetch, originalWindow = globalThis.window
  t.after(() => { globalThis.fetch = originalFetch; globalThis.window = originalWindow })
  globalThis.window = { location: { origin: 'https://fake.invalid', search: '?demo=sections' } }
  const actual = { id: null, items: [], itemsCount: 0, subtotal: 0, warnings: [] }
  const calls = []
  globalThis.fetch = async (url, init) => { calls.push({url, init}); return Response.json(actual) }
  assert.deepEqual(await api('/api/v1/cart'), actual)
  assert.equal(calls[0].url, 'https://fake.invalid/api/v1/cart')
  assert.equal(calls[0].init.credentials, 'include')
  await api('/api/v1/cart/items/FAKE', { method: 'DELETE' })
  assert.equal(calls[1].init.method, 'DELETE')
  assert.equal(calls[1].init.headers['Content-Type'], undefined)
  // The actual production server output flows through its registered response
  // serializer into the exact emitted network client. Only Prisma is fake.
  const { fakeCatalog } = await import('../../server/dist/test/catalog-actives.fixture.js')
  const { default: routes } = await import('../../server/dist/routes/products/index.js')
  const { registerCommonSchemas } = await import('../../server/dist/schemas/common.js')
  const app = Fastify()
  registerCommonSchemas(app)
  app.decorate('prisma', fakeCatalog())
  app.decorate('authenticateOptional', async () => {})
  await app.register(routes, { prefix: '/api/v1/products' })
  t.after(() => app.close())
  let produced
  globalThis.fetch = async url => {
    const parsed = new URL(url)
    const result = await app.inject(parsed.pathname + parsed.search)
    produced = result.json()
    return Response.json(produced, { status: result.statusCode })
  }
  const facets = await api('/api/v1/products/facets?active=retinol&skin=dry')
  assert.deepEqual(facets, produced)
  assert(facets.actives.some(row => row.value === 'detail:Пептиды' && row.count === 2))
  const list = await api('/api/v1/products?active=retinol&skin=dry')
  assert.deepEqual(list, produced)
  assert.deepEqual(list.items.map(p => p.id), ['a'])
  globalThis.fetch = async () => Response.json({ error: { code: 'OUT_OF_STOCK', message: 'FAKE stock rejection' } }, { status: 409 })
  await assert.rejects(api('/api/v1/cart/items', { method: 'POST', body: '{}' }), e => e.code === 'OUT_OF_STOCK' && e.status === 409)
})
