import { describe, it, expect } from 'vitest'
import Fastify from 'fastify'
import { productSearchRank } from '@ps/shared'
import { getProducts, getFacets } from '../services/catalog.service.js'
import productsRoutes from '../routes/products/index.js'
import { registerCommonSchemas } from '../schemas/common.js'
import { ApiError, errorResponse } from '../lib/errors.js'
import { STAFF_ROLES } from '../lib/pricing.js'
import { fakeCatalog } from './catalog-actives.fixture.js'

const page = { limit: 24, offset: 0 }
const ids = (result: Awaited<ReturnType<typeof getProducts>>) => result.items.map(p => p.id)
async function fixture() {
  const db = fakeCatalog()
  // Distinct names and prices make membership mistakes visible, not just totals.
  for (const [id, name, brand] of [['a', 'Crème Glacée', 'GLACÉE'], ['b', 'Crème Acne', 'Other'], ['c', 'Neutral', 'Other'], ['d', 'Crème peptides', 'Other']]) {
    const row = await db.product.findFirst({ where: { id }, include: { brand: true, variants: true } })
    row!.name = name
    row!.brand!.name = brand
    row!.variants.forEach(v => { if (!v.isProfessional) v.retailPrice = (id === 'a' ? 100 : 300) as never })
  }
  return db
}
async function app(db = fakeCatalog()) {
  const server = Fastify()
  registerCommonSchemas(server)
  server.decorate('prisma', db)
  server.decorate('authenticateOptional', async () => {})
  server.setErrorHandler((error, _request, reply) => {
    if (error instanceof ApiError) reply.status(error.status).send(errorResponse(error))
    else reply.send(error)
  })
  await server.register(productsRoutes, { prefix: '/api/v1/products' })
  return server
}

describe('q context across real catalog producers', () => {
  it('narrows every facet group to the exact list IDs', async () => {
    const db = fakeCatalog(), filters = { q: 'without' }
    expect(ids(await getProducts(db, { ...page, ...filters }))).toEqual(['c'])
    const f = await getFacets(db, filters)
    for (const group of ['categories', 'brands', 'lines', 'needs']) expect(f[group]).toHaveLength(1)
    for (const group of ['categories', 'brands', 'lines', 'needs']) expect(f[group][0].count).toBe(1)
    expect(f.actives).toEqual([])
    expect(f.skinTypes).toEqual([]) // c has all_types
  })
  it.each(['CREME', 'glacee', 'GLACE\u0301E', 'Глейс', 'glаcеe'])('uses existing helper for Unicode/case/actual alias %s', async q => {
    const db = await fixture()
    const visible = await db.product.findMany({ where: { id: { in: ['a', 'b', 'c', 'd'] } }, include: { brand: true } })
    const expected = visible.filter(p => productSearchRank(p, q) !== null).map(p => p.id)
    expect(expected).toEqual(q === 'CREME' ? ['a', 'b', 'd'] : ['a'])
    expect(ids(await getProducts(db, { ...page, q }))).toEqual(expected)
    const f = await getFacets(db, { q })
    expect(f.brands[0].count).toBe(expected.length)
    expect(f.price).toEqual({ min: 100, max: q === 'CREME' ? 300 : 100 })
  })
  it('retains q while excluding only each own dimension; OR active and AND skin/need', async () => {
    const db = await fixture()
    const filters = { q: 'creme', active: ['retinol', 'detail:Пептиды'], skin: ['dry'], need: ['hydration'] }
    expect(ids(await getProducts(db, { ...page, ...filters }))).toEqual(['a', 'd'])
    const f = await getFacets(db, filters)
    expect(f.actives).toEqual(expect.arrayContaining([{ value: 'retinol', label: 'Ретинол', count: 1 }, { value: 'detail:Пептиды', label: 'Пептиды', count: 2 }]))
    expect(f.categories[0].count).toBe(2)
    expect(f.skinTypes.map((r: { value: string }) => r.value)).toEqual(['dry'])
    expect(f.needs.map((r: { value: string }) => r.value)).toEqual(['hydration'])
    expect(ids(await getProducts(db, { ...page, ...filters, limit: 1, offset: 1 }))).toEqual(['d'])
    expect(ids(await getProducts(db, { ...page, ...filters, sort: 'popular' }))).toEqual(['a', 'd'])
  })
  it('returns selected zero and empty search results, then restores no-query results on clearing', async () => {
    const db = fakeCatalog(), before = await getFacets(db, {})
    const filters = { q: 'unfindablezzzz', active: ['retinol'] }
    expect(ids(await getProducts(db, { ...page, ...filters }))).toEqual([])
    const f = await getFacets(db, filters)
    expect(f.actives).toEqual([{ value: 'retinol', label: 'Ретинол', count: 0 }])
    for (const group of ['categories', 'brands', 'lines', 'needs', 'skinTypes']) expect(f[group]).toEqual([])
    expect(f.price).toEqual({ min: 0, max: 0 })
    expect(await getFacets(db, { q: undefined })).toEqual(before)
    expect(await getFacets(db, { q: '' })).toEqual(before)
    expect(ids(await getProducts(db, page))).toEqual(['a', 'b', 'c', 'd'])
  })
  it.each([null, { role: 'professional', proStatus: 'pending' }, { role: 'professional', proStatus: 'approved' }, ...STAFF_ROLES.map(role => ({ role }))])('preserves same-visible-variant price privacy with q for %j', async viewer => {
    const db = await fixture(), filters = { q: 'glacee', active: ['retinol'], minPrice: 999999, maxPrice: 999999 }
    const allowed = viewer !== null && (viewer.role !== 'professional' || ('proStatus' in viewer && viewer.proStatus === 'approved'))
    const list = await getProducts(db, { ...page, ...filters }, viewer)
    expect(ids(list)).toEqual(allowed ? ['a'] : [])
    const f = await getFacets(db, filters, viewer)
    expect(f.actives).toEqual([{ value: 'retinol', label: 'Ретинол', count: allowed ? 1 : 0 }, ...(allowed ? [{ value: 'detail:Пептиды', label: 'Пептиды', count: 1 }] : [])].sort((a,b) => b.count-a.count || a.label.localeCompare(b.label)))
    expect(f.price).toEqual({ min: 100, max: allowed ? 999999 : 100 })
    const row = await db.product.findFirst({ where: { id: 'a' }, include: { variants: true } })
    row!.variants.find(v => v.id === 'private')!.retailPrice = 888888 as never
    if (!allowed) {
      expect(await getProducts(db, { ...page, ...filters }, viewer)).toEqual(list)
      expect(await getFacets(db, filters, viewer)).toEqual(f)
    }
  })
  it('propagates search delegate failure instead of returning broad or empty facets', async () => {
    const db = fakeCatalog(), failure = new Error('isolated search delegate failure')
    db.product.findMany = () => { throw failure }
    await expect(getProducts(db, { ...page, q: 'without' })).rejects.toBe(failure)
    await expect(getFacets(db, { q: 'without' })).rejects.toBe(failure)
  })
  it('does not expose hidden-only search products', async () => {
    const db = fakeCatalog()
    expect(ids(await getProducts(db, { ...page, q: 'pro' }))).toEqual([])
    expect((await getFacets(db, { q: 'pro' })).brands).toEqual([])
  })
})

describe('q through real route parsing and serialization', () => {
  it('keeps q for every facet and private cache response', async () => {
    const server = await app()
    try {
      const list = await server.inject('/api/v1/products?q=without')
      const facets = await server.inject('/api/v1/products/facets?q=without')
      expect(list.statusCode).toBe(200); expect(facets.statusCode).toBe(200)
      expect(list.json().items.map((p: { id: string }) => p.id)).toEqual(['c'])
      expect(facets.headers['cache-control']).toBe('private, max-age=60')
      expect(facets.json().actives).toEqual([])
      expect(facets.json().brands[0].count).toBe(1)
    } finally { await server.close() }
  })
  it.each(['CREME', 'Глейс', 'GLACE\u0301E'])('matches exact list IDs and facet membership through routes for %s', async q => {
    const server = await app(await fixture())
    try {
      const query = new URLSearchParams({ q, active: 'retinol', need: 'hydration', skin: 'dry' })
      const list = await server.inject('/api/v1/products?' + query)
      const facets = await server.inject('/api/v1/products/facets?' + query)
      expect(list.statusCode).toBe(200); expect(facets.statusCode).toBe(200)
      expect(list.json().items.map((p: { id: string }) => p.id)).toEqual(['a'])
      expect(list.json().total).toBe(1)
      expect(facets.json().brands[0].count).toBe(1)
      expect(facets.json().actives).toContainEqual({ value: 'retinol', label: 'Ретинол', count: 1 })
      expect(facets.json().price).toEqual({ min: 100, max: 100 })
    } finally { await server.close() }
  })
  it('validates q exactly like the list: trim, scalar, length 2..64', async () => {
    const server = await app()
    try {
      for (const q of ['', 'a', '  ', 'a'.repeat(65), 'ok&q=other']) {
        for (const path of ['/api/v1/products', '/api/v1/products/facets']) {
          const response = await server.inject(`${path}?q=${q}`)
          expect(response.statusCode, `${path}?q=${q}`).toBe(400)
          expect(response.json().error.details.field).toBe('q')
        }
      }
      expect((await server.inject('/api/v1/products/facets?q=%20without%20')).json().brands[0].count).toBe(1)
    } finally { await server.close() }
  })
})
