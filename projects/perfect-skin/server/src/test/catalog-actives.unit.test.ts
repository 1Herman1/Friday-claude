import { describe, it, expect } from 'vitest'
import Fastify from 'fastify'
import { getProducts, getFacets } from '../services/catalog.service.js'
import productsRoutes from '../routes/products/index.js'
import { registerCommonSchemas } from '../schemas/common.js'
import { ApiError, errorResponse } from '../lib/errors.js'

import { STAFF_ROLES } from '../lib/pricing.js'
import { fakeCatalog } from './catalog-actives.fixture.js'

const page = { limit: 24, offset: 0 }
const ids = (result: any) => result.items.map((p: any) => p.id)

describe('real active catalog producers', () => {
  it('OR within active, AND between need/skin; filters before pagination and total', async () => {
    const db = fakeCatalog()
    expect(ids(await getProducts(db, { ...page, active: ['retinol'] } as any))).toEqual(['a', 'b'])
    expect(ids(await getProducts(db, { ...page, active: ['retinol', 'detail:Пептиды'], skin: ['dry'], need: ['hydration'] } as any))).toEqual(['a', 'd'])
    const result = await getProducts(db, { ...page, active: ['retinol', 'detail:Пептиды'], offset: 1, limit: 1 } as any)
    expect(ids(result)).toEqual(['b']); expect(result.total).toBe(3)
    expect(ids(await getProducts(db, { ...page, active: ['detail:Пептиды'], sort: 'popular' } as any))).toEqual(['a', 'd'])
  })
  it('real disjunctive active facets count unique products, include selected zero, and retain other groups', async () => {
    const facets = await getFacets(fakeCatalog(), { active: ['retinol'], skin: ['dry'], need: ['hydration'] } as any)
    expect(facets.actives).toEqual(expect.arrayContaining([
      { value: 'retinol', label: 'Ретинол', count: 1 }, { value: 'detail:Пептиды', label: 'Пептиды', count: 2 },
    ]))
    expect(facets.skinTypes).toEqual(expect.arrayContaining([{ value: 'dry', label: expect.any(String), count: 1 }]))
    expect(facets.needs.some((r: any) => r.value === 'acne')).toBe(false)
    expect(facets.price).toEqual({ min: 100, max: 200 })
    const zero = await getFacets(fakeCatalog(), { active: ['niacinamide'], need: ['hydration'] } as any)
    expect(zero.actives).toContainEqual({ value: 'niacinamide', label: 'Ниацинамид', count: 0 })
    expect((await getFacets(fakeCatalog(), { minPrice: 999999, maxPrice: 999999 })).actives).toEqual([])
  })
  it('preserves existing search/category/brand/line/price, skin all_types, and rejects unknown exact keys', async () => {
    const db = fakeCatalog()
    expect(ids(await getProducts(db, { ...page, skin: ['dry'], need: ['hydration'], category: 'category', brand: ['brand'], line: ['line'], minPrice: 100, maxPrice: 100 }))).toEqual(['a', 'c', 'd'])
    expect(ids(await getProducts(db, { ...page, q: 'without' }))).toEqual(['c'])
    for (const run of [() => getProducts(db, { ...page, active: ['retinol-alias'] } as any), () => getFacets(db, { active: ['detail:Unknown'] } as any)]) {
      await expect(run()).rejects.toMatchObject({ status: 400, details: { field: 'active' } })
    }
  })
  it('returns an empty supported group for an empty catalog, and zero products for a known incompatible selection', async () => {
    const db = fakeCatalog()
    const result = await getProducts(db, { ...page, active: ['niacinamide'], need: ['hydration'] } as any)
    expect(result).toMatchObject({ items: [], total: 0, limit: 24, offset: 0 })
    const empty = { ...db, product: { findMany: async () => [], count: async () => 0 } } as any
    expect((await getFacets(empty, {})).actives).toEqual([])
    await expect(getFacets(empty, { active: ['retinol'] } as any)).rejects.toMatchObject({ status: 400 })
    const repeated = await getFacets(db, { active: ['retinol', 'retinol'] } as any)
    expect(repeated.actives.find((row: any) => row.value === 'retinol').count).toBe(2)
  })
  it('keeps professional variants and their prices out of guest results and facets', async () => {
    const db = fakeCatalog()
    const result = await getProducts(db, { ...page, active: ['retinol'] } as any)
    expect(result.items[0].variants.map(v => v.id)).toEqual(['a-1', 'a-2'])
    expect(result.items[0].minPrice).toBe(100)
    expect((await getFacets(db, { active: ['retinol'] } as any)).price).toEqual({ min: 100, max: 200 })
  })
  it.each([null, { role: 'professional', proStatus: 'pending' }, { role: 'customer', proStatus: 'approved' }])(
    'hidden price cannot affect list or any contextual facet for %j', async viewer => {
      const db = fakeCatalog()
      const filters = { active: ['retinol'], minPrice: 999999, maxPrice: 999999 }
      const list = await getProducts(db, { ...page, ...filters }, viewer)
      const facets = await getFacets(db, filters, viewer)
      expect(list).toMatchObject({ items: [], total: 0 })
      expect(facets.actives).toEqual([{ value: 'retinol', label: 'Ретинол', count: 0 }])
      for (const group of ['categories', 'brands', 'lines', 'needs', 'skinTypes'] as const) expect(facets[group]).toEqual([])
      // Price facets intentionally exclude their own price selection.
      expect(facets.price).toEqual({ min: 100, max: 200 })
      const product = await db.product.findFirst({ where: { id: 'a' }, include: { variants: true } })
      product!.variants.find(v => v.id === 'private')!.retailPrice = 888888 as any
      expect(await getProducts(db, { ...page, ...filters }, viewer)).toEqual(list)
      expect(await getFacets(db, filters, viewer)).toEqual(facets)
      // Both one-sided branches also exclude the invisible price.
      expect((await getProducts(db, { ...page, active: ['retinol'], minPrice: 888888 }, viewer)).total).toBe(0)
      expect((await getFacets(db, { active: ['retinol'], minPrice: 888888 }, viewer)).actives)
        .toEqual([{ value: 'retinol', label: 'Ретинол', count: 0 }])
      for (const price of [100, 200]) {
        const positive = { active: ['retinol'], minPrice: price, maxPrice: price }
        expect(ids(await getProducts(db, { ...page, ...positive }, viewer))).toEqual(['a', 'b'])
        const publicFacets = await getFacets(db, positive, viewer)
        expect(publicFacets.actives).toContainEqual({ value: 'retinol', label: 'Ретинол', count: 2 })
        for (const group of ['categories', 'brands', 'lines'] as const) expect(publicFacets[group][0].count).toBe(2)
        expect(publicFacets.needs.map((r: { count: number }) => r.count)).toEqual([1, 1])
        expect(publicFacets.skinTypes.map((r: { count: number }) => r.count)).toEqual([1, 1])
      }
      expect((await getProducts(db, { ...page, active: ['retinol'], maxPrice: 100 }, viewer)).total).toBe(2)
    },
  )
  it.each([{ role: 'professional', proStatus: 'approved' }, ...STAFF_ROLES.map(role => ({ role }))])(
    'retains allowed professional price matching for %j', async viewer => {
      const db = fakeCatalog()
      const filters = { active: ['retinol'], minPrice: 999999, maxPrice: 999999 }
      const result = await getProducts(db, { ...page, ...filters }, viewer)
      expect(ids(result)).toEqual(['a']); expect(result.total).toBe(1)
      expect(result.items[0].variants.find(v => v.id === 'private')).toMatchObject({
        retailPrice: viewer.role === 'professional' ? 50 : 999999, priceHidden: false,
      })
      const facets = await getFacets(db, filters, viewer)
      expect(facets.actives).toContainEqual({ value: 'retinol', label: 'Ретинол', count: 1 })
      for (const group of ['categories', 'brands', 'lines', 'needs', 'skinTypes'] as const) expect(facets[group][0].count).toBe(1)
      expect(facets.price).toEqual({ min: 100, max: 999999 })
      const product = await db.product.findFirst({ where: { id: 'a' }, include: { variants: true } })
      const hidden = product!.variants.find(v => v.id === 'private')!
      hidden.isActive = false
      expect((await getProducts(db, { ...page, ...filters }, viewer)).total).toBe(0)
      expect((await getFacets(db, filters, viewer)).actives).toEqual([{ value: 'retinol', label: 'Ретинол', count: 0 }])
      hidden.isActive = true; hidden.deletedAt = new Date()
      expect((await getProducts(db, { ...page, ...filters }, viewer)).total).toBe(0)
      expect((await getFacets(db, filters, viewer)).actives).toEqual([{ value: 'retinol', label: 'Ретинол', count: 0 }])
    },
  )
  it('guest/pending cannot enumerate professional-only actives; approved viewer keeps wholesale prices', async () => {
    const db = fakeCatalog()
    for (const viewer of [null, { role: 'professional', proStatus: 'pending' }, { role: 'customer', proStatus: 'approved' }]) {
      const facets = await getFacets(db, {}, viewer)
      expect(facets.actives.some((r: any) => r.value === 'professional-only')).toBe(false)
      await expect(getProducts(db, { ...page, active: ['professional-only'] } as any, viewer)).rejects.toMatchObject({ status: 400 })
    }
    const viewer = { role: 'professional', proStatus: 'approved' }
    const result = await getProducts(db, { ...page, active: ['professional-only'] } as any, viewer)
    expect(ids(result)).toEqual(['pro']); expect(result.items[0].minPrice).toBe(50)
    const showcase = await getProducts(db, { ...page, pro: true, active: ['retinol'] } as any)
    expect(showcase.items.find(p => p.id === 'pro')).toMatchObject({ minPrice: null, priceHidden: true, inStock: false, variants: [] })
  })
})

// No listener or live DB: Fastify.inject exercises registered HTTP seams.
describe('registered product routes and serialization', () => {
  async function app(db = fakeCatalog()) {
    const app = Fastify()
    registerCommonSchemas(app)
    app.decorate('prisma', db)
    app.decorate('authenticateOptional', async (request: any) => {
      const role = request.headers['x-test-viewer']
      if (role) request.user = role === 'approved' ? { role: 'professional', proStatus: 'approved' }
        : role === 'pending' ? { role: 'professional', proStatus: 'pending' } : { role }
    })
    app.setErrorHandler((error, _request, reply) => {
      if (error instanceof ApiError) reply.status(error.status).send(errorResponse(error))
      else reply.send(error)
    })
    await app.register(productsRoutes, { prefix: '/api/v1/products' })
    return app
  }
  it('does not silently ignore active and does not strip actives from ps.facets', async () => {
    const server = await app()
    try {
      const response = await server.inject('/api/v1/products?active=retinol&active=detail%3A%D0%9F%D0%B5%D0%BF%D1%82%D0%B8%D0%B4%D1%8B&need=hydration&skin=dry&limit=1&offset=1')
      expect(response.statusCode).toBe(200); expect(response.headers['cache-control']).toBe('private, max-age=60')
      expect(response.json()).toMatchObject({ total: 2, items: [{ id: 'd' }], offset: 1, limit: 1 })
      const facets = await server.inject('/api/v1/products/facets?active=retinol&skin=dry')
      expect(facets.statusCode).toBe(200)
      expect(facets.json().actives).toContainEqual({ value: 'detail:Пептиды', label: 'Пептиды', count: 2 })
      const pro = await server.inject({ url: '/api/v1/products?active=professional-only', headers: { 'x-test-viewer': 'approved' } })
      expect(pro.json().items[0]).toMatchObject({ id: 'pro', minPrice: 50 })
    } finally { await server.close() }
  })
  it('serializes the exact hidden-price counterexample, causal mutation and allowed role matches', async () => {
    const db = fakeCatalog(), server = await app(db)
    try {
      const query = '?active=retinol&minPrice=999999&maxPrice=999999'
      for (const role of [undefined, 'pending', 'approved', ...STAFF_ROLES]) {
        const headers = role ? { 'x-test-viewer': role } : {}
        const allowed = role !== undefined && role !== 'pending'
        const list = await server.inject({ url: '/api/v1/products' + query, headers })
        const facets = await server.inject({ url: '/api/v1/products/facets' + query, headers })
        expect(list.statusCode).toBe(200); expect(facets.statusCode).toBe(200)
        expect(list.json().total).toBe(allowed ? 1 : 0)
        expect(facets.json().actives).toContainEqual({ value: 'retinol', label: 'Ретинол', count: allowed ? 1 : 0 })
        for (const group of ['categories', 'brands', 'lines', 'needs', 'skinTypes']) {
          expect(facets.json()[group].length).toBe(allowed ? 1 : 0)
        }
      }
      const before = await server.inject('/api/v1/products/facets' + query)
      const product = await db.product.findFirst({ where: { id: 'a' }, include: { variants: true } })
      product!.variants.find(v => v.id === 'private')!.retailPrice = 888888 as any
      const after = await server.inject('/api/v1/products/facets' + query)
      expect(after.json()).toEqual(before.json())
      expect((await server.inject('/api/v1/products' + query)).json().total).toBe(0)
      for (const price of [100, 200]) {
        const positive = `?active=retinol&minPrice=${price}&maxPrice=${price}`
        expect((await server.inject('/api/v1/products' + positive)).json().total).toBe(2)
        expect((await server.inject('/api/v1/products/facets' + positive)).json().actives)
          .toContainEqual({ value: 'retinol', label: 'Ретинол', count: 2 })
      }
    } finally { await server.close() }
  })
  it('bounds scalar/repeated values and returns 400 for empty/unknown/prototype keys', async () => {
    const server = await app()
    try {
      for (const path of ['/api/v1/products', '/api/v1/products/facets']) {
        for (const query of ['active=', 'active=unknown', 'active=__proto__', 'active=detail%3AUnknown', 'active=retinol%27%3BSELECT', 'active=%20', `active=${'a'.repeat(308)}`, Array(33).fill('active=retinol').join('&')]) {
          const response = await server.inject(`${path}?${query}`)
          expect(response.statusCode, `${path}?${query}`).toBe(400)
          expect(response.json().error.details.field).toBe('active')
        }
      }
    } finally { await server.close() }
  })
})
