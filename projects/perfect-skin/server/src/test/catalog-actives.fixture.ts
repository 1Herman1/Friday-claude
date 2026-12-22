import type { PrismaClient } from '../lib/db.js'

// Only the database boundary is fake. Real services, route parsing and response
// serialization run unchanged. Unsupported Prisma predicates fail closed here.
function matches(row: any, where: any = {}): boolean {
  return Object.entries(where).every(([key, value]: [string, any]) => {
    if (key === 'AND') return (Array.isArray(value) ? value : [value]).every(v => matches(row, v))
    if (key === 'OR') return value.some((v: any) => matches(row, v))
    const actual = row[key]
    if (value === null || typeof value !== 'object') return actual === value
    if ('some' in value) return actual.some((v: any) => matches(v, value.some))
    if ('in' in value) return value.in.includes(actual)
    if ('hasSome' in value) return value.hasSome.some((v: any) => actual.includes(v))
    if ('contains' in value) return typeof actual === 'string' && actual.toLowerCase().includes(value.contains.toLowerCase())
    if ('gte' in value || 'lte' in value) return (value.gte === undefined || actual >= value.gte) && (value.lte === undefined || actual <= value.lte)
    return matches(actual, value)
  })
}
function project(row: any, query: any = {}): any {
  const result: any = query.select ? {} : { ...row }
  for (const [key, spec] of Object.entries(query.select ?? query.include ?? {})) {
    if (spec === true) result[key] = row[key]
    else if (spec && typeof spec === 'object') {
      result[key] = Array.isArray(row[key])
        ? row[key].filter((r: any) => matches(r, (spec as any).where)).map((r: any) => project(r, spec))
        : row[key] === null ? null : project(row[key], spec)
    }
  }
  return result
}
const key = (slug: string, name: string, isKey = true) => ({ isKey, ingredient: { slug, name } })
const details = (actives: string[]) => ({ v: 1, tagline: [], intro: ['Описание'], extra: [], howItWorks: null, actives, forWhom: null, usage: null, lifehack: null, pro: null })
function product(id: string, ingredients: any[], actives: string[], skinTypes = ['dry'], concerns = ['hydration'], pro = false): any {
  return { id, slug: id, name: id === 'c' ? 'Retinol without explicit active' : id, shortDescription: '', description: '', isActive: true, deletedAt: null, isProfessional: pro,
    brandId: 'b', lineId: 'l', brand: { id: 'b', slug: 'brand', name: 'Brand' }, line: { id: 'l', slug: 'line', name: 'Line' }, categories: [{ categoryId: 'cat' }],
    ingredients, details: details(actives), skinTypes, concerns, images: ['/products/example.jpg'], minPrice: 100, popularPin: null, createdAt: new Date('2026-01-01'),
    variants: [1, 2].map(n => ({ id: `${id}-${n}`, isActive: true, deletedAt: null, isProfessional: pro, retailPrice: 100 * n, wholesalePrice: 50, volumeValue: 30 * n, volumeUnit: 'ml', volumeLabel: null, stock: 3, sku: `${id}-${n}`, oldRetailPrice: null })) }
}
export function fakeCatalog() {
  const rows = [
    product('a', [key('retinol', 'Ретинол'), key('retinol', 'Ретинол')], ['Ретинол', 'Пептиды', 'Пептиды']),
    product('b', [key('niacinamide', 'Ниацинамид')], ['Ретинол'], ['oily'], ['acne']),
    product('c', [key('retinol', 'Ретинол', false)], [], ['all_types']),
    product('d', [], ['Пептиды'], ['dry'], ['hydration']),
    product('pro', [key('professional-only', 'Кабинетный'), key('retinol', 'Ретинол')], [], ['dry'], ['hydration'], true),
    { ...product('inactive', [key('retinol', 'Ретинол')], []), isActive: false },
    { ...product('deleted', [key('retinol', 'Ретинол')], []), deletedAt: new Date() },
  ]
  rows[0].variants.push({ ...rows[0].variants[0], id: 'private', isProfessional: true, retailPrice: 999999, stock: 99 })
  const table = (data: any[]) => ({
    findMany: async (q: any = {}) => {
      let found = data.filter(r => matches(r, q.where))
      for (const order of [...(Array.isArray(q.orderBy) ? q.orderBy : q.orderBy ? [q.orderBy] : [])].reverse() as any[]) {
        const [field, dir] = Object.entries(order)[0] as [string, string]
        found.sort((a, b) => (a[field] > b[field] ? 1 : a[field] < b[field] ? -1 : 0) * (dir === 'desc' ? -1 : 1))
      }
      return found.slice(q.skip ?? 0, q.take === undefined ? undefined : (q.skip ?? 0) + q.take).map(r => project(r, q))
    },
    findFirst: async (q: any) => data.find(r => matches(r, q.where)) ?? null,
    count: async (q: any) => data.filter(r => matches(r, q.where)).length,
  })
  return { product: table(rows), category: table([{ id: 'cat', slug: 'category', name: 'Category', parentId: null, isActive: true, deletedAt: null }]), brand: table([{ id: 'b', slug: 'brand', name: 'Brand', isActive: true, deletedAt: null }]), productLine: table([{ id: 'l', slug: 'line', name: 'Line', isActive: true, deletedAt: null }]), orderItem: { groupBy: async () => [] } } as unknown as PrismaClient
}
