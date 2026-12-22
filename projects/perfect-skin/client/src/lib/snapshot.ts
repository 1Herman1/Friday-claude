// Snapshot mode: resolves the four catalog GET endpoints from a static
// JSON dump instead of the live API. Mirrors server filter/sort/facet
// semantics from server/src/services/catalog.service.ts over 57 items.
import guestPro from '@/review/guest-pro-capture.json'
import { z } from 'zod'
import { ApiError } from './api'
import { productSearchRank, buildActiveIndex } from '@ps/shared'
import { CONCERNS, SKIN_TYPES } from '../../../server/src/lib/dictionaries'
import { ProductDetailsSchema } from '../../../server/src/lib/product-details'
import type {
  CategoriesTreeResponse,
  Facets,
  FacetGroup,
  ProductCard,
  ProductCardExtended,
  ProductsListResponse,
} from '@/types/api'

interface SnapshotProduct {
  detail: ProductCardExtended
  meta: { newestRank: number; popularRank: number }
}

interface CatalogSnapshot {
  generatedAt: string
  products: SnapshotProduct[]
  categoriesTree: CategoriesTreeResponse[]
  labels: Record<'categories' | 'brands' | 'lines' | 'needs' | 'skinTypes', Record<string, string>>
}

// Match the consumed API types and the producer's product/category schemas.
// Validate without replacing the payload: optional and extension fields survive.
const namedSlug = z.object({ name: z.string(), slug: z.string().min(1) })
const reference = namedSlug.extend({ id: z.string().uuid() })
const variant = z.object({
  id: z.string().uuid(), volumeValue: z.number(), volumeUnit: z.enum(['ml', 'g', 'pcs']),
  volumeLabel: z.string(), retailPrice: z.number().int().nullable(),
  oldRetailPrice: z.number().int().nullable(), wholesalePrice: z.number().int().nullable().optional(),
  stock: z.number().int(), sku: z.string().nullable(),
  isProfessional: z.boolean().optional(), priceHidden: z.boolean().optional(),
})
const productDetail: z.ZodType<ProductCardExtended> = z.object({
  id: z.string().uuid(), slug: z.string().min(1), name: z.string(),
  brand: reference.nullable(), line: reference.nullable(), image: z.string().nullable(),
  skinTypes: z.array(z.string()), needs: z.array(z.string()),
  minPrice: z.number().int().nullable(), oldPrice: z.number().int().nullable(),
  priceHidden: z.boolean().optional(), isProfessional: z.boolean().optional(),
  inStock: z.boolean(), variants: z.array(variant), images: z.array(z.string()),
  shortDescription: z.string().nullable(), description: z.string(),
  usage: z.string().nullable(), inciText: z.string().nullable(),
  ingredients: z.array(namedSlug.extend({ concentration: z.string().nullable(), isKey: z.boolean() })),
  categories: z.array(namedSlug), details: ProductDetailsSchema.nullable().optional(),
  seo: z.object({ title: z.string().nullable(), description: z.string().nullable() }),
})
const categoryTree: z.ZodType<CategoriesTreeResponse> = reference.extend({
  image: z.string().nullable(), productCount: z.number().int(),
  children: z.lazy(() => z.array(categoryTree)),
})
const labels = z.record(z.string())
const snapshotSchema: z.ZodType<CatalogSnapshot> = z.object({
  generatedAt: z.string(),
  products: z.array(z.object({
    detail: productDetail,
    meta: z.object({ newestRank: z.number(), popularRank: z.number() }),
  })),
  categoriesTree: z.array(categoryTree),
  labels: z.object({ categories: labels, brands: labels, lines: labels, needs: labels, skinTypes: labels }),
})

// Копия бывшего словаря сервера (теперь Product.previousSlugs): снимок — демо без базы
const SLUG_ALIASES: Record<string, string> = {
  'veevenom-serum-syvorotka-pchelinyj-yad': 'beevenom-serum-syvorotka-pchelinyj-yad',
}

let cache: Promise<CatalogSnapshot> | null = null
let pending: { controller: AbortController; readers: number } | null = null

export function loadSnapshot(signal?: AbortSignal | null): Promise<CatalogSnapshot> {
  const cancelled = () => signal?.reason ?? new DOMException('Загрузка отменена', 'AbortError')
  if (signal?.aborted) return Promise.reject(cancelled())
  if (!cache) {
    const request = { controller: new AbortController(), readers: 0 }
    pending = request
    const promise = fetch(`${import.meta.env.BASE_URL}snapshot/catalog.json`, { signal: request.controller.signal }).then(async (res) => {
      if (!res.ok) throw new ApiError(500, 'SNAPSHOT_ERROR', 'Каталог недоступен')
      const invalid = () => new ApiError(502, 'INVALID_SNAPSHOT', 'Некорректный снимок каталога. Повторите попытку.')
      let data: unknown
      try {
        data = await res.json()
      } catch {
        if (request.controller.signal.aborted) throw request.controller.signal.reason
        throw invalid()
      }
      if (!snapshotSchema.safeParse(data).success) throw invalid()
      return data as CatalogSnapshot
    })
    cache = promise
    void promise.then(() => {
      if (pending === request) pending = null
    }, () => {
      if (cache === promise) cache = null
      if (pending === request) pending = null
    })
  }
  const promise = cache
  const request = pending
  if (!request) return promise
  request.readers++
  return new Promise((resolve, reject) => {
    let settled = false
    const finish = (apply: () => void) => {
      if (settled) return
      settled = true
      signal?.removeEventListener('abort', onAbort)
      request.readers--
      if (pending === request && request.readers === 0) {
        pending = null
        if (cache === promise) cache = null
        request.controller.abort()
      }
      apply()
    }
    const onAbort = () => finish(() => reject(cancelled()))
    signal?.addEventListener('abort', onAbort, { once: true })
    promise.then(value => finish(() => resolve(value)), error => finish(() => reject(error)))
    if (signal?.aborted) onAbort()
  })
}

interface Filters {
  category?: string
  brand: string[]
  line: string[]
  need: string[]
  skin: string[]
  active: string[]
  minPrice?: number
  maxPrice?: number
  q?: string
}

function parseFilters(sp: URLSearchParams): Filters {
  const num = (v: string | null) => (v !== null && v !== '' && !isNaN(+v) ? +v : undefined)
  return {
    category: sp.get('category') || undefined,
    brand: sp.getAll('brand'),
    line: sp.getAll('line'),
    need: sp.getAll('need'),
    skin: sp.getAll('skin'),
    active: sp.getAll('active'),
    minPrice: num(sp.get('minPrice')),
    maxPrice: num(sp.get('maxPrice')),
    q: sp.get('q')?.trim() || undefined,
  }
}

function categorySubtree(tree: CategoriesTreeResponse[], slug: string): Set<string> | null {
  const walk = (nodes: CategoriesTreeResponse[]): CategoriesTreeResponse | null => {
    for (const n of nodes) {
      if (n.slug === slug) return n
      const found = walk(n.children || [])
      if (found) return found
    }
    return null
  }
  const root = walk(tree)
  if (!root) return null
  const out = new Set<string>()
  const queue = [root]
  while (queue.length) {
    const n = queue.shift()!
    out.add(n.slug)
    queue.push(...(n.children || []))
  }
  return out
}

// Server drops brand/line filters whose slugs match nothing — mirror that.
function knownSubset(values: string[], known: Record<string, string>): string[] | null {
  if (values.length === 0) return null
  const hit = values.filter((v) => v in known)
  return hit.length > 0 ? hit : null
}

type Group = 'category' | 'brand' | 'line' | 'need' | 'skin' | 'active' | 'price' | undefined

function matches(p: SnapshotProduct, f: Filters, snap: CatalogSnapshot, exclude: Group, isPro: boolean = false): boolean {
  const d = p.detail

  // In snapshot mode, viewer is always a guest (customer role)
  // Professional products are only visible when pro=1 (for showcase sections)
  if (!isPro) {
    // For regular catalog: hide professional products
    if (d.isProfessional) return false
    // Also hide products that only have professional variants
    if (d.variants.length > 0 && d.variants.every((v) => v.isProfessional)) return false
  }

  // Search query: first check
  if (f.q && productSearchRank(d, f.q) === null) return false
  if (exclude !== 'category' && f.category) {
    const subtree = categorySubtree(snap.categoriesTree, f.category)
    if (subtree && !d.categories.some((c) => subtree.has(c.slug))) return false
  }
  if (exclude !== 'brand') {
    const brands = knownSubset(f.brand, snap.labels.brands)
    if (brands && (!d.brand || !brands.includes(d.brand.slug))) return false
  }
  if (exclude !== 'line') {
    const lines = knownSubset(f.line, snap.labels.lines)
    if (lines && (!d.line || !lines.includes(d.line.slug))) return false
  }
  if (exclude !== 'need' && f.need.length > 0) {
    if (!f.need.some((n) => d.needs.includes(n))) return false
  }
  if (exclude !== 'skin' && f.skin.length > 0) {
    const supported = f.skin.filter((s) => s !== 'all_types' && Object.hasOwn(SKIN_TYPES, s))
    if (!supported.length || !supported.some((s) => d.skinTypes.includes(s) || d.skinTypes.includes('all_types'))) return false
  }
  if (exclude !== 'price' && (f.minPrice !== undefined || f.maxPrice !== undefined)) {
    const inRange = d.variants.some(
      (v) =>
        v.retailPrice !== null &&
        (f.minPrice === undefined || v.retailPrice >= f.minPrice) &&
        (f.maxPrice === undefined || v.retailPrice <= f.maxPrice)
    )
    if (!inRange) return false
  }
  if (exclude !== 'active' && f.active.length) {
    const index = buildActiveIndex(snap.products.map(p => p.detail))
    if (!f.active.some(value => index.values.get(d.id)?.has(value))) return false
  }
  return true
}

function sortProducts(items: SnapshotProduct[], sort: string | null): SnapshotProduct[] {
  const byId = (a: SnapshotProduct, b: SnapshotProduct) => a.detail.id.localeCompare(b.detail.id)
  const sorted = [...items]
  if (sort === 'price_asc') {
    sorted.sort((a, b) => {
      const priceA = a.detail.minPrice ?? Infinity
      const priceB = b.detail.minPrice ?? Infinity
      return priceA - priceB || byId(a, b)
    })
  } else if (sort === 'price_desc') {
    sorted.sort((a, b) => {
      const priceA = a.detail.minPrice ?? -Infinity
      const priceB = b.detail.minPrice ?? -Infinity
      return priceB - priceA || byId(a, b)
    })
  } else if (sort === 'popular') {
    sorted.sort((a, b) => a.meta.popularRank - b.meta.popularRank)
  } else {
    sorted.sort((a, b) => a.meta.newestRank - b.meta.newestRank)
  }
  return sorted
}

function pickCard(d: ProductCardExtended): ProductCard {
  return {
    id: d.id,
    slug: d.slug,
    name: d.name,
    brand: d.brand,
    line: d.line,
    image: d.image,
    skinTypes: d.skinTypes,
    needs: d.needs,
    minPrice: d.minPrice,
    oldPrice: d.oldPrice,
    priceHidden: d.priceHidden ?? false,
    isProfessional: d.isProfessional ?? false,
    inStock: d.inStock,
    variants: d.variants,
  }
}

function computeList(sp: URLSearchParams, snap: CatalogSnapshot): ProductsListResponse {
  const f = parseFilters(sp)
  const limit = Math.min(Math.max(parseInt(sp.get('limit') || '24', 10) || 24, 1), 60)
  const offset = Math.max(parseInt(sp.get('offset') || '0', 10) || 0, 0)
  const isPro = sp.get('pro') === '1'
  const matched = snap.products.filter(
    (p) => matches(p, f, snap, undefined, isPro) &&
      (isPro ? (p.detail.isProfessional || p.detail.variants.some((v) => v.isProfessional)) : true),
  )
  const sorted = sortProducts(matched, sp.get('sort'))
  if (f.q) sorted.sort((a, b) => productSearchRank(a.detail, f.q!)! - productSearchRank(b.detail, f.q!)!)
  return {
    items: sorted.slice(offset, offset + limit).map((p) => pickCard(p.detail)),
    total: matched.length,
    limit,
    offset,
  }
}

function toGroups(counts: Map<string, number>, labels: Record<string, string>, selected: string[]): FacetGroup[] {
  for (const value of selected) {
    if (!counts.has(value) && Object.hasOwn(labels, value) && typeof labels[value] === 'string') {
      counts.set(value, 0)
    }
  }
  return Array.from(counts.entries())
    .map(([value, count]) => ({ value, label: labels[value] || value, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
}

function computeFacets(sp: URLSearchParams, snap: CatalogSnapshot): Facets {
  const f = parseFilters(sp)
  const activeIndex = buildActiveIndex(snap.products.map(p => p.detail))
  // In snapshot mode, facets are for regular (non-pro) catalog only
  const isPro = false
  const count = (exclude: Group, key: (p: SnapshotProduct) => string[]) => {
    const map = new Map<string, number>()
    for (const p of snap.products) {
      if (!matches(p, f, snap, exclude, isPro)) continue
      for (const v of key(p)) map.set(v, (map.get(v) || 0) + 1)
    }
    return map
  }

  const priceItems = snap.products.filter((p) => matches(p, f, snap, 'price', isPro))
  let min = Infinity
  let max = 0
  for (const p of priceItems) {
    for (const v of p.detail.variants) {
      if (v.retailPrice !== null && !v.isProfessional) {
        min = Math.min(min, v.retailPrice)
        max = Math.max(max, v.retailPrice)
      }
    }
  }
  if (min === Infinity) min = 0

  return {
    categories: toGroups(count('category', (p) => p.detail.categories.map((c) => c.slug)), snap.labels.categories, f.category ? [f.category] : []),
    brands: toGroups(count('brand', (p) => (p.detail.brand ? [p.detail.brand.slug] : [])), snap.labels.brands, f.brand),
    lines: toGroups(count('line', (p) => (p.detail.line ? [p.detail.line.slug] : [])), snap.labels.lines, f.line),
    needs: toGroups(count('need', (p) => p.detail.needs), { ...CONCERNS, ...snap.labels.needs }, f.need),
    skinTypes: toGroups(count('skin', (p) => Object.keys(snap.labels.skinTypes).filter((s) => s !== 'all_types' &&
      (p.detail.skinTypes.includes(s) || p.detail.skinTypes.includes('all_types')))), snap.labels.skinTypes, f.skin.filter((s) => s !== 'all_types')),
    actives: toGroups(count('active', p => [...(activeIndex.values.get(p.detail.id) ?? [])]), Object.fromEntries(activeIndex.labels), f.active),
    price: { min, max },
  }
}

export async function resolveFromSnapshot<T>(path: string, options?: RequestInit): Promise<T> {
  if (path === '/api/v1/auth/me/marketing' && options?.method === 'PATCH') {
    const body = JSON.parse(String(options.body)) as { consent: boolean }
    return { consent: body.consent } as T
  }
  if (path === '/api/v1/pro/apply' && options?.method === 'POST') {
    return { proStatus: 'pending', lane: 'yellow' } as T
  }

  const url = new URL(path, 'http://snapshot.local')
  // No capture exists for these sections. Missing evidence is not an empty feed.
  if (url.pathname === '/api/v1/posts' || url.pathname === '/api/v1/video-reviews') {
    const section = url.pathname === '/api/v1/posts' ? 'Материалы журнала' : 'Видеоотзывы'
    throw new ApiError(503, 'SNAPSHOT_CONTENT_UNAVAILABLE', `${section} недоступны в этой версии. Посмотрите каталог или другие разделы сайта.`)
  }
  if (import.meta.env.VITE_PRIVATE_PREVIEW === '1' && url.pathname === '/api/v1/products'
    && url.search === '?pro=1&limit=4&offset=0') return guestPro as T
  const snap = await loadSnapshot(options?.signal)
  const p = url.pathname

  if (p === '/api/v1/categories/tree') {
    return snap.categoriesTree as T
  }
  if (p === '/api/v1/products/facets') {
    return computeFacets(url.searchParams, snap) as T
  }
  if (p === '/api/v1/products') {
    return computeList(url.searchParams, snap) as T
  }
  const productMatch = p.match(/^\/api\/v1\/products\/([a-z0-9-]+)$/)
  if (productMatch) {
    const bySlug = (slug: string) => snap.products.find((sp) => sp.detail.slug === slug)
    // hasOwnProperty, а не hasOwn: старые Safari его не знают
    const alias = Object.prototype.hasOwnProperty.call(SLUG_ALIASES, productMatch[1]) ? SLUG_ALIASES[productMatch[1]] : undefined
    const found = bySlug(productMatch[1]) ?? (alias ? bySlug(alias) : undefined)
    if (!found) throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Товар не найден')
    // In snapshot mode, viewer is always a guest, so professional products return 404
    if (found.detail.isProfessional) {
      throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Товар не найден')
    }
    return found.detail as T
  }

  // Stub endpoints for auth and pro features in snapshot mode
  if (p === '/api/v1/auth/me') {
    // Return guest user in snapshot mode
    return {
      id: 'guest',
      name: 'Гость',
      phone: '',
      role: 'customer',
      proStatus: 'none',
    } as T
  }
  if (p === '/api/v1/auth/me/marketing') {
    return { consent: false } as T
  }
  if (p === '/api/v1/pro/status') {
    // Return pending status for demo
    return {
      proStatus: 'none',
      companyName: null,
      inn: null,
      specialization: null,
      proRequestedAt: null,
      proReviewedAt: null,
      proRejectReason: null,
    } as T
  }

  throw new ApiError(404, 'NOT_FOUND', `Эндпоинт недоступен в режиме снимка: ${p}`)
}
