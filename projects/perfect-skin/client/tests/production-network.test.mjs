// Offline production-contract regression. No browser, listener, database or live API.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { build } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
const root = new URL('../', import.meta.url).pathname
const require = createRequire(import.meta.url)
async function bundle(contents, env = {}, plugins = []) {
  const result = await build({ stdin: { contents, resolveDir: root, loader: 'tsx' },
    bundle: true, write: false, format: 'cjs', platform: 'node', packages: 'external',
    jsx: 'automatic', alias: { '@': root + 'src', '@ps/shared': root + '../shared/src' }, plugins,
    define: { 'import.meta.env': JSON.stringify({ DEV: false, PROD: true, VITE_API_MODE: 'network', VITE_API_URL: 'https://fake.invalid', ...env }) },
  })
  const module = { exports: {} }
  new Function('require', 'module', 'exports', result.outputFiles[0].text)(require, module, module.exports)
  return module.exports
}
const client = () => bundle("export * from './src/lib/api'; export * from './src/lib/cart-api'; export * from './src/lib/demo-mode'")
async function coldCartProducer() {
  const server = await bundle("export { default as cartRoutes } from '../server/src/routes/cart/index'", {}, [{
    name: 'fake-database-boundary', setup(build) {
      build.onResolve({ filter: /(?:^|\/)lib\/db(?:\.js)?$/ }, () => ({ path: 'fake-db', namespace: 'fake' }))
      build.onLoad({ filter: /.*/, namespace: 'fake' }, () => ({ contents: 'export const db = new Proxy({}, {get(){throw Error("FAKE DB: unexpected cold guest database call")}})', loader: 'js' }))
    },
  }])
  let handler
  await server.cartRoutes({
    get(path, _options, fn) { if (path === '/api/v1/cart') handler = fn },
    post() {}, patch() {}, delete() {}, authenticateOptional() {},
  })
  assert.equal(typeof handler, 'function')
  const headers = new Map()
  let body, status
  const reply = { header(name, value) { headers.set(name.toLowerCase(), value); return this },
    status(code) { status = code; return this }, send(value) { body = value; return this } }
  await handler({ cookies: {} }, reply)
  assert.equal(status, 200)
  assert.equal(headers.has('x-ps-owner-context'), false)
  return body
}


test('current deploy getFacets producer flows intact through production fetchApi', async t => {
  const producer = await bundle("export { getFacets } from '../server/src/services/catalog.service'")
  const queries = []
  const fakeDB = { product: { findMany: async query => {
    queries.push(query)
    return [{ id: 'FAKE-product', ingredients: [], details: null, brandId: null, lineId: null, concerns: ['hydration'], skinTypes: ['dry'], categories: [], variants: [{ retailPrice: 12500 }] }]
  } } }
  const actual = await producer.getFacets(fakeDB, {}, null)
  assert.deepEqual(actual.actives, [], 'no explicit active data means an empty supported facet')
  assert(queries.every(q => q.where.AND?.length), 'real visibility predicate retained')
  const api = await client(), original = globalThis.fetch
  t.after(() => { globalThis.fetch = original })
  globalThis.fetch = async () => new Response(JSON.stringify(actual))
  const consumed = await api.fetchApi('/api/v1/products/facets?skin=dry')
  assert.deepEqual(consumed, actual, 'no fabricated active facet or replaced producer payload')
  const { actives, ...legacy } = actual
  globalThis.fetch = async () => Response.json(legacy) // Explicit missing-capability fault.
  await assert.rejects(api.fetchApi('/api/v1/products/facets'), e => e.code === 'INVALID_FACETS')
})

test('legacy cart works without owner headers; advertised owner capability never silently downgrades', async t => {
  const api = await client(), original = globalThis.fetch, calls = []
  t.after(() => { globalThis.fetch = original })
  const cart = await coldCartProducer() // Entire actual legacy route response, no success projection.
  let owner = null
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options })
    return new Response(JSON.stringify(cart), { headers: owner ? { 'X-PS-Owner-Context': owner } : {} })
  }
  assert.equal(api.usesCartOwnerContext(), false)
  assert.deepEqual(await api.cartApi().getCart(), cart)
  assert.equal(api.usesCartOwnerContext(), false)
  assert.equal(api.cartOwnerContext(await api.cartApi().addItem('FAKE-variant', 1)), undefined)
  assert.equal(calls.at(-1).options.method, 'POST')
  assert.equal(calls.at(-1).options.credentials, 'include')
  assert.equal(calls.at(-1).options.headers['X-PS-Expected-Owner'], undefined)
  owner = 'g.none'
  const bound = await api.cartApi().getCart()
  assert.equal(api.cartOwnerContext(bound), owner)
  assert.equal(api.usesCartOwnerContext(), true)
  owner = null
  await api.cartApi().getCart()
  assert.equal(api.usesCartOwnerContext(), true)
})

test('actual registered producer responses reach fetchApi for repeated active filters', async t => {
  const server = await bundle(`
    export { fakeCatalog } from '../server/src/test/catalog-actives.fixture'
    export { default as productsRoutes } from '../server/src/routes/products/index'
    export { registerCommonSchemas } from '../server/src/schemas/common'
    export { ApiError, errorResponse } from '../server/src/lib/errors'
  `)
  const app = require('fastify')()
  server.registerCommonSchemas(app)
  app.decorate('prisma', server.fakeCatalog())
  app.decorate('authenticateOptional', async () => {})
  app.setErrorHandler((error, _request, reply) => reply.status(error.status ?? 500).send(server.errorResponse(error)))
  await app.register(server.productsRoutes, { prefix: '/api/v1/products' })
  const api = await client(), original = globalThis.fetch, actual = []
  t.after(async () => { globalThis.fetch = original; await app.close() })
  globalThis.fetch = async (url, init) => {
    assert.equal(init.credentials, 'include')
    const parsed = new URL(url)
    const response = await app.inject(parsed.pathname + parsed.search)
    const payload = response.json(); actual.push(payload)
    return Response.json(payload, { status: response.statusCode })
  }
  const query = '?active=retinol&active=detail%3A%D0%9F%D0%B5%D0%BF%D1%82%D0%B8%D0%B4%D1%8B&need=hydration&skin=dry'
  const list = await api.fetchApi('/api/v1/products' + query)
  assert.deepEqual(list, actual.at(-1))
  assert.deepEqual(list.items.map(p => p.id), ['a', 'd'])
  const facets = await api.fetchApi('/api/v1/products/facets' + query)
  assert.deepEqual(facets, actual.at(-1), 'no replaced or projected producer payload')
  assert(facets.actives.some(r => r.value === 'detail:Пептиды' && r.count === 2))
  const { SkinFilters } = await bundle("export { SkinFilters } from './src/components/catalog/SkinFilters'")
  const html = renderToStaticMarkup(React.createElement(SkinFilters, { facets, filters: {}, loading: false, error: null, retry() {}, onChange() {} }))
  assert(html.includes('Пептиды'))
  assert(!html.includes('Подбор по активным компонентам пока недоступен'))
  await assert.rejects(api.fetchApi('/api/v1/products?active=unknown'), e => e.status === 400 && e.details.field === 'active')
})

test('public production cannot enable demo video reviews using deploy flag or query', async () => {
  for (const mode of ['network', undefined]) {
    const api = await bundle("export * from './src/lib/demo-mode'", { VITE_DEMO_VIDEO_REVIEWS: '1', VITE_API_MODE: mode })
    assert.equal(api.isDemoVideoReviewsBuild(), false)
  }
})

test('network index does not preload the captured catalogue', () => {
  const html = readFileSync(root + 'index.html', 'utf8')
  assert(!html.includes('href="/snapshot/catalog.json"'))
})

test('bodyless DELETE and network failure preserve existing production transport', async t => {
  const api = await client(), original = globalThis.fetch
  t.after(() => { globalThis.fetch = original })
  globalThis.fetch = async (_url, options) => {
    assert.equal(options.headers['Content-Type'], undefined)
    assert.equal(options.credentials, 'include')
    return new Response(null, { status: 204 })
  }
  assert.equal(await api.fetchApi('/api/v1/cart/items/FAKE', { method: 'DELETE' }), undefined)
  globalThis.fetch = async () => { throw new Error('FAKE connection failure') }
  await assert.rejects(api.fetchApi('/api/v1/cart'), e => e.code === 'NETWORK_ERROR')
})
