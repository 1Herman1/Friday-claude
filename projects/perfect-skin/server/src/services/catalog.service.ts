import { productSearchRank } from '@ps/shared'
import type { PrismaClient, Prisma } from '../lib/db.js'
import { ACTIVE, productVisibleFor, variantVisibleFor } from '../lib/prisma-filters.js'
import { CONCERNS, SKIN_TYPES } from '../lib/dictionaries.js'
import type { Concern, SkinType } from '../lib/db.js'
import { getPopularProductsMap } from './popular.service.js'
import { isWholesaleViewer, canSeeProfessional, resolvePrice, type PriceViewer } from '../lib/pricing.js'
import { readDetails } from '../lib/product-details.js'
import { catalogActives, activeProductIds } from './catalog-actives.js'

export interface CatalogFilters {
  q?: string
  category?: string
  brand?: string[]
  line?: string[]
  need?: string[]
  skin?: string[]
  active?: string[]
  minPrice?: number
  maxPrice?: number
  sort?: 'price_asc' | 'price_desc' | 'newest' | 'popular'
  pro?: boolean
  limit: number
  offset: number
}

export interface ProductCardDTO {
  id: string
  slug: string
  name: string
  brand: { id: string; name: string; slug: string } | null
  line: { id: string; name: string; slug: string } | null
  image: string | null
  skinTypes: string[]
  needs: string[]
  minPrice: number | null
  oldPrice: number | null
  inStock: boolean
  isProfessional: boolean
  priceHidden: boolean
  variants: VariantDTO[]
}

export interface VariantDTO {
  id: string
  volumeValue: number
  volumeUnit: string
  volumeLabel: string
  retailPrice: number | null
  oldRetailPrice: number | null
  stock: number
  sku: string | null
  isProfessional: boolean
  priceHidden: boolean
}

// Build volume label from variant data
function buildVolumeLabel(volumeValue: number, volumeUnit: string, label: string | null): string {
  if (label) return label
  const units: Record<string, string> = { ml: 'мл', g: 'г', pcs: 'шт' }
  // volumeValue уже число без хвостовых нулей (decimalToNumber); regex-обрезка
  // превращала «200» в «2».
  return `${volumeValue} ${units[volumeUnit] || volumeUnit}`
}

// Convert Prisma Decimal to number and strip trailing zeros
function decimalToNumber(val: Prisma.Decimal | number | null): number {
  if (val === null) return 0
  const str = String(val)
  const num = parseFloat(str)
  return Number.isInteger(num) ? num : num
}

type ProductWithBrandLineVariants = Prisma.ProductGetPayload<{
  include: {
    brand: true
    line: true
    variants: {
      where: { isActive: boolean; deletedAt: null }
      orderBy: { volumeValue: 'asc' }
    }
  }
}>

type ProductWithRelations = ProductWithBrandLineVariants | (ProductWithBrandLineVariants & { categories: Prisma.ProductCategoryGetPayload<object>[] })

// Build product card DTO from product record
export function buildProductCard(product: ProductWithRelations, viewer: PriceViewer = null): ProductCardDTO {
  const images = product.images || []
  const brand = product.brand
    ? { id: product.brand.id, name: product.brand.name, slug: product.brand.slug }
    : null
  const line = product.line
    ? { id: product.line.id, name: product.line.name, slug: product.line.slug }
    : null

  const isStaff = canSeeProfessional(viewer) && !isWholesaleViewer(viewer)

  // Определяем видна ли цена: скрыта если товар профессиональный И viewer не оптовый покупатель и не сотрудник
  const productPriceHidden = product.isProfessional && !isWholesaleViewer(viewer) && !isStaff

  // Filter active variants (already pre-filtered by ProductGetPayload)
  const activeVariants = (product.variants || [])

  // Отфильтруем видимые варианты: скрываем профессиональные фасовки от розничных пользователей
  const visibleVariants = activeVariants.filter((v) => {
    // Для розничных пользователей (не оптовые, не сотрудники) показываем только розничные фасовки
    if (!isWholesaleViewer(viewer) && !isStaff) {
      return !v.isProfessional
    }
    // Для оптовиков и сотрудников показываем все
    return true
  })

  // Find cheapest visible variant
  const cheapest = visibleVariants.length > 0 ? visibleVariants[0] : null

  let minPrice: number | null = null
  let oldPrice: number | null = null

  // Товар кабинетный, а смотрит не специалист (секция на главной, ?pro=1):
  // ни одна цена не уходит — ни через minPrice/oldPrice, ни через фасовки.
  if (cheapest && !productPriceHidden) {
    // Видимая цена — используем resolved prices
    const resolvedPrice = resolvePrice({ retailPrice: decimalToNumber(cheapest.retailPrice), wholesalePrice: cheapest.wholesalePrice }, viewer)
    minPrice = resolvedPrice
    // oldPrice становится розничной если применена оптовая цена
    if (isWholesaleViewer(viewer) && cheapest.wholesalePrice && cheapest.wholesalePrice > 0) {
      oldPrice = decimalToNumber(cheapest.retailPrice)
    } else if (cheapest.oldRetailPrice) {
      oldPrice = decimalToNumber(cheapest.oldRetailPrice)
    }
  }

  // Check if in stock (только видимые варианты)
  const inStock = !productPriceHidden && visibleVariants.some((v) => (v.stock || 0) > 0)

  // Если нет видимых вариантов — товар целиком скрыт
  const finalProductPriceHidden = productPriceHidden || visibleVariants.length === 0

  // Convert variants to DTO
  // For regular users, exclude professional variants entirely
  const variantsForDto = (!isWholesaleViewer(viewer) && !isStaff)
    ? activeVariants.filter((v) => !v.isProfessional)
    : activeVariants

  const variants: VariantDTO[] = variantsForDto.map((v) => {
    const variantPriceHidden = v.isProfessional && !isWholesaleViewer(viewer) && !isStaff
    const shouldHidePrice = productPriceHidden || variantPriceHidden

    if (shouldHidePrice) {
      return {
        id: v.id,
        volumeValue: decimalToNumber(v.volumeValue),
        volumeUnit: v.volumeUnit,
        volumeLabel: buildVolumeLabel(decimalToNumber(v.volumeValue), v.volumeUnit, v.volumeLabel),
        retailPrice: null,
        oldRetailPrice: null,
        // Складские данные скрытой позиции — тоже не для гостя.
        stock: 0,
        sku: null,
        isProfessional: v.isProfessional,
        priceHidden: true,
      }
    }
    const resolvedPrice = resolvePrice({ retailPrice: decimalToNumber(v.retailPrice), wholesalePrice: v.wholesalePrice }, viewer)
    return {
      id: v.id,
      volumeValue: decimalToNumber(v.volumeValue),
      volumeUnit: v.volumeUnit,
      volumeLabel: buildVolumeLabel(decimalToNumber(v.volumeValue), v.volumeUnit, v.volumeLabel),
      retailPrice: resolvedPrice,
      oldRetailPrice: isWholesaleViewer(viewer) && v.wholesalePrice && v.wholesalePrice > 0
        ? decimalToNumber(v.retailPrice)
        : v.oldRetailPrice ? decimalToNumber(v.oldRetailPrice) : null,
      stock: v.stock || 0,
      sku: v.sku || null,
      isProfessional: v.isProfessional,
      priceHidden: false,
    }
  })

  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    brand,
    line,
    image: images.length > 0 ? images[0] : null,
    skinTypes: product.skinTypes || [],
    needs: product.concerns || [],
    minPrice,
    oldPrice,
    inStock,
    isProfessional: product.isProfessional,
    priceHidden: finalProductPriceHidden,
    variants,
  }
}

const PRO_SHOWCASE_LIMIT = 6
// Пул больше лимита: с фото выносим из последних N новинок, а не только из первых четырёх.
const PRO_SHOWCASE_POOL = 48

export function photoFirst<T extends { images: string[] }>(items: T[]): T[] {
  return [...items.filter((p) => p.images.length > 0), ...items.filter((p) => p.images.length === 0)]
}

// Resolve search membership once, using the snapshot's existing Unicode/alias
// matcher. Every list/facet predicate still applies its own visibility and filters.
async function searchProductIds(prisma: PrismaClient, q: string, viewer: PriceViewer): Promise<string[]> {
  const products = await prisma.product.findMany({
    where: { ...ACTIVE, variants: { some: ACTIVE }, AND: [productVisibleFor(viewer)] },
    select: { id: true, name: true, shortDescription: true, description: true, brand: { select: { name: true } } },
  })
  return products.filter(product => productSearchRank(product, q) !== null).map(product => product.id)
}

export async function getProducts(
  prisma: PrismaClient,
  filters: CatalogFilters,
  viewer: PriceViewer = null
): Promise<{ items: ProductCardDTO[]; total: number; limit: number; offset: number }> {
  // ?pro=1 для не-специалиста — это витрина секции на главной, а не поиск по
  // кабинетному каталогу: поиск и фильтры отбрасываем, выдачу ограничиваем.
  const showcase = !!filters.pro && !canSeeProfessional(viewer)
  if (showcase) {
    filters = {
      ...filters,
      q: undefined,
      category: undefined,
      brand: undefined,
      line: undefined,
      limit: Math.min(filters.limit, PRO_SHOWCASE_LIMIT),
      offset: 0,
    }
  }

  // Build where clause
  const where: any = {
    ...ACTIVE,
    variants: {
      some: {
        ...ACTIVE,
      },
    },
  }

  const andConditions: any[] = []

  if (filters.q) {
    andConditions.push({ id: { in: await searchProductIds(prisma, filters.q, viewer) } })
  }

  // Professional products filter: товар профессиональный ИЛИ имеет профессиональные варианты
  // When pro=true, filter for professional products even for non-wholesale viewers (securely)
  if (filters.pro) {
    andConditions.push({
      OR: [
        { isProfessional: true },
        { variants: { some: { isProfessional: true, isActive: true, deletedAt: null } } },
      ]
    })
  } else {
    // Apply visibility filter: non-pro requests see only visible products
    const visibilityFilter = productVisibleFor(viewer)
    if (Object.keys(visibilityFilter).length > 0) {
      andConditions.push(visibilityFilter)
    }
  }

  if (andConditions.length > 0) {
    where.AND = andConditions
  }

  // Category filter (recursive to get children)
  if (filters.category) {
    const category = await prisma.category.findFirst({
      where: { slug: filters.category, ...ACTIVE },
      select: { id: true },
    })

    if (category) {
      // Collect this category and all descendants
      const categoryIds = [category.id]
      const queue = [category.id]

      while (queue.length > 0) {
        const current = queue.shift()!
        const children = await prisma.category.findMany({
          where: { parentId: current, ...ACTIVE },
          select: { id: true },
        })
        children.forEach((c) => {
          categoryIds.push(c.id)
          queue.push(c.id)
        })
      }

      where.categories = {
        some: { categoryId: { in: categoryIds } },
      }
    }
  }

  // Brand filter
  if (filters.brand && filters.brand.length > 0) {
    const brands = await prisma.brand.findMany({
      where: {
        slug: { in: filters.brand },
        ...ACTIVE,
      },
      select: { id: true },
    })
    if (brands.length > 0) {
      where.brandId = { in: brands.map((b) => b.id) }
    }
  }

  // Line filter
  if (filters.line && filters.line.length > 0) {
    const lines = await prisma.productLine.findMany({
      where: {
        slug: { in: filters.line },
        ...ACTIVE,
      },
      select: { id: true },
    })
    if (lines.length > 0) {
      where.lineId = { in: lines.map((l) => l.id) }
    }
  }

  // Need filter (concerns)
  if (filters.need && filters.need.length > 0) {
    where.concerns = { hasSome: filters.need }
  }

  // Skin type filter (always include all_types)
  if (filters.skin && filters.skin.length > 0) {
    where.skinTypes = { hasSome: [...filters.skin, 'all_types'] }
  }

  // Price and visibility must match the same active variant.
  if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
    where.variants = {
      some: {
        ...variantVisibleFor(viewer),
        retailPrice: {
          ...(filters.minPrice !== undefined && { gte: filters.minPrice }),
          ...(filters.maxPrice !== undefined && { lte: filters.maxPrice }),
        },
      },
    }
  }

  if (filters.active?.length) {
    const index = await catalogActives(prisma, viewer, showcase)
    where.id = { in: activeProductIds(index, filters.active) }
  }

  // Apply sort
  let orderBy: any = [{ createdAt: 'desc' }, { id: 'asc' }]

  if (filters.sort === 'price_asc') {
    orderBy = [{ minPrice: 'asc' }, { id: 'asc' }]
  } else if (filters.sort === 'price_desc') {
    orderBy = [{ minPrice: 'desc' }, { id: 'asc' }]
  } else if (filters.sort === 'newest') {
    orderBy = [{ createdAt: 'desc' }, { id: 'asc' }]
  } else if (filters.sort === 'popular') {
    // Optimize popular sorting: lightweight query → in-memory sort → fetch page
    // Get all matching product IDs with popularPin for sorting
    const productRecords = await prisma.product.findMany({
      where,
      select: { id: true, popularPin: true },
    })

    // Get cached popular products map (10-minute TTL)
    const popularMap = await getPopularProductsMap(prisma)

    // Sort in memory: pinned by popularPin asc → unpinned by units desc → id asc
    const sorted = productRecords.sort((a, b) => {
      const aPinned = a.popularPin !== null
      const bPinned = b.popularPin !== null

      // Pinned items first
      if (aPinned && !bPinned) return -1
      if (!aPinned && bPinned) return 1
      if (aPinned && bPinned) {
        // Both pinned: sort by popularPin ascending
        return a.popularPin! - b.popularPin!
      }

      // Both unpinned: sort by sales units desc
      const unitsA = popularMap.get(a.id) || 0
      const unitsB = popularMap.get(b.id) || 0
      if (unitsA !== unitsB) return unitsB - unitsA
      return a.id.localeCompare(b.id)
    })

    // Apply limit/offset to get page IDs
    const total = sorted.length
    const pageIds = sorted
      .slice(filters.offset, filters.offset + filters.limit)
      .map((p) => p.id)

    // Fetch full product data for page items
    const pageProducts = await prisma.product.findMany({
      where: { id: { in: pageIds } },
      include: {
        brand: true,
        line: true,
        variants: {
          where: ACTIVE,
          orderBy: { volumeValue: 'asc' },
        },
      },
    })

    // Restore original page order (as sorted above)
    const orderedByPage = pageIds.map((id) => pageProducts.find((p) => p.id === id)!)

    return {
      items: orderedByPage.map((p) => buildProductCard(p, viewer)),
      total,
      limit: filters.limit,
      offset: filters.offset,
    }
  }

  const [items, total] = await Promise.all([
    prisma.product.findMany({
      where,
      include: {
        brand: true,
        line: true,
        variants: {
          where: ACTIVE,
          orderBy: { volumeValue: 'asc' },
        },
      },
      orderBy,
      take: showcase ? PRO_SHOWCASE_POOL : filters.limit,
      skip: filters.offset,
    }),
    prisma.product.count({ where }),
  ])

  const page = showcase ? photoFirst(items).slice(0, filters.limit) : items

  return {
    items: page.map((p) => buildProductCard(p, viewer)),
    total,
    limit: filters.limit,
    offset: filters.offset,
  }
}

export async function getFacets(
  prisma: PrismaClient,
  filters: Omit<CatalogFilters, 'sort' | 'limit' | 'offset'>,
  viewer: PriceViewer = null
): Promise<any> {
  const searchIds = filters.q ? await searchProductIds(prisma, filters.q, viewer) : undefined
  const activeIndex = await catalogActives(prisma, viewer)
  const activeIds = activeProductIds(activeIndex, filters.active)

  // Resolve slugs → IDs once before all groups
  let categoryIds: string[] | null = null
  if (filters.category) {
    const category = await prisma.category.findFirst({
      where: { slug: filters.category, ...ACTIVE },
      select: { id: true },
    })
    if (category) {
      categoryIds = [category.id]
      const queue = [category.id]
      while (queue.length > 0) {
        const current = queue.shift()!
        const children = await prisma.category.findMany({
          where: { parentId: current, ...ACTIVE },
          select: { id: true },
        })
        children.forEach((c) => {
          categoryIds!.push(c.id)
          queue.push(c.id)
        })
      }
    }
  }

  let brandIds: string[] | null = null
  if (filters.brand && filters.brand.length > 0) {
    const brands = await prisma.brand.findMany({
      where: { slug: { in: filters.brand }, ...ACTIVE },
      select: { id: true },
    })
    if (brands.length > 0) {
      brandIds = brands.map((b) => b.id)
    }
  }

  let lineIds: string[] | null = null
  if (filters.line && filters.line.length > 0) {
    const lines = await prisma.productLine.findMany({
      where: { slug: { in: filters.line }, ...ACTIVE },
      select: { id: true },
    })
    if (lines.length > 0) {
      lineIds = lines.map((l) => l.id)
    }
  }

  // Build base where clause (without the filter group being queried)
  const buildBaseWhere = (excludeGroup?: string): any => {
    const where: any = {
      ...ACTIVE,
      variants: { some: ACTIVE },
    }

    // Search is context, never a disjunctive dimension. Keep it alongside active IDs.
    if (searchIds) where.AND = [{ id: { in: searchIds } }]
    if (excludeGroup !== 'active' && activeIds) where.id = { in: activeIds }

    if (excludeGroup !== 'category' && categoryIds) {
      where.categories = { some: { categoryId: { in: categoryIds } } }
    }

    if (excludeGroup !== 'brand' && brandIds) {
      where.brandId = { in: brandIds }
    }

    if (excludeGroup !== 'line' && lineIds) {
      where.lineId = { in: lineIds }
    }

    if (excludeGroup !== 'need' && filters.need && filters.need.length > 0) {
      where.concerns = { hasSome: filters.need }
    }

    if (excludeGroup !== 'skin' && filters.skin && filters.skin.length > 0) {
      where.skinTypes = { hasSome: [...filters.skin, 'all_types'] }
    }

    if (
      excludeGroup !== 'price' &&
      (filters.minPrice !== undefined || filters.maxPrice !== undefined)
    ) {
      where.variants = {
        some: {
          ...variantVisibleFor(viewer),
          retailPrice: {
            ...(filters.minPrice !== undefined && { gte: filters.minPrice }),
            ...(filters.maxPrice !== undefined && { lte: filters.maxPrice }),
          },
        },
      }
    }

    // Apply visibility filter for non-wholesale viewers
    const visibilityFilter = productVisibleFor(viewer)
    if (Object.keys(visibilityFilter).length > 0) {
      // Через AND, а не Object.assign: у where уже может быть свой ключ
      // variants (фильтр по цене), и слияние молча заменило бы его.
      where.AND = [...(where.AND ?? []), visibilityFilter]
    }

    return where
  }

  // Disjunctive active counts ignore only the active selection. Sets ensure a
  // product contributes once even when details and ingredient relations overlap.
  const activeProducts = await prisma.product.findMany({
    where: buildBaseWhere('active'), select: { id: true },
  })
  const activeCounts = new Map<string, number>()
  for (const id of new Set(activeProducts.map(product => product.id))) {
    for (const value of activeIndex.values.get(id) ?? []) {
      activeCounts.set(value, (activeCounts.get(value) ?? 0) + 1)
    }
  }
  for (const value of filters.active ?? []) {
    if (!activeCounts.has(value)) activeCounts.set(value, 0)
  }

  // Get categories (excluding category filter)
  const categoryWhere = buildBaseWhere('category')
  const categoriesWithCount = new Map<string, { label: string; count: number }>()
  const categoryProducts = await prisma.product.findMany({
    where: categoryWhere,
    select: { categories: { select: { categoryId: true } } },
  })
  for (const p of categoryProducts) {
    for (const pc of p.categories) {
      categoriesWithCount.set(pc.categoryId, { label: '', count: 0 }) // временный ключ-id, заменяется slug'ом ниже
    }
  }

  const categoryIdsFromCount = Array.from(categoriesWithCount.keys())
  if (categoryIdsFromCount.length > 0) {
    const cats = await prisma.category.findMany({
      where: { id: { in: categoryIdsFromCount }, ...ACTIVE },
    })
    for (const cat of cats) {
      const count = categoryProducts.filter((p) =>
        p.categories.some((c) => c.categoryId === cat.id)
      ).length
      // По контракту value — slug: id в фильтр не подставишь.
      categoriesWithCount.set(cat.slug, { label: cat.name, count })
    }
    for (const id of categoryIdsFromCount) categoriesWithCount.delete(id)
  }

  // Get brands
  const brandWhere = buildBaseWhere('brand')
  const brandsData = await prisma.product.findMany({
    where: brandWhere,
    select: { brandId: true },
  })
  const brandIdsFromCount = Array.from(new Set(brandsData.filter((p) => p.brandId).map((p) => p.brandId)))
  const brandsWithCount = new Map<string, { label: string; count: number }>()
  if (brandIdsFromCount.length > 0) {
    const brands = await prisma.brand.findMany({
      where: { id: { in: brandIdsFromCount as string[] }, ...ACTIVE },
    })
    for (const brand of brands) {
      const count = brandsData.filter((p) => p.brandId === brand.id).length
      brandsWithCount.set(brand.slug, { label: brand.name, count })
    }
  }

  // Get lines
  const lineWhere = buildBaseWhere('line')
  const linesData = await prisma.product.findMany({
    where: lineWhere,
    select: { lineId: true },
  })
  const lineIdsFromCount = Array.from(new Set(linesData.filter((p) => p.lineId).map((p) => p.lineId)))
  const linesWithCount = new Map<string, { label: string; count: number }>()
  if (lineIdsFromCount.length > 0) {
    const lines = await prisma.productLine.findMany({
      where: { id: { in: lineIdsFromCount as string[] }, ...ACTIVE },
    })
    for (const line of lines) {
      const count = linesData.filter((p) => p.lineId === line.id).length
      linesWithCount.set(line.slug, { label: line.name, count })
    }
  }

  // Count concerns
  const concernsCount = new Map<Concern, number>()
  const needWhere = buildBaseWhere('need')
  const needProducts = await prisma.product.findMany({
    where: needWhere,
    select: { concerns: true },
  })
  for (const p of needProducts) {
    for (const concern of p.concerns) {
      concernsCount.set(concern, (concernsCount.get(concern) || 0) + 1)
    }
  }

  // Count skin types
  const skinCount = new Map<SkinType, number>()
  const skinWhere = buildBaseWhere('skin')
  const skinProducts = await prisma.product.findMany({
    where: skinWhere,
    select: { skinTypes: true },
  })
  for (const p of skinProducts) {
    for (const skin of p.skinTypes) {
      if (skin !== 'all_types') {
        skinCount.set(skin, (skinCount.get(skin) || 0) + 1)
      }
    }
  }

  // Get price range
  const priceWhere = buildBaseWhere('price')
  const priceData = await prisma.product.findMany({
    where: priceWhere,
    // Диапазон цен — только по фасовкам, которые зритель видит: иначе цена
    // литровой кабинетной фасовки проступала бы в price.max у гостя.
    select: { variants: { where: variantVisibleFor(viewer), select: { retailPrice: true } } },
  })
  let minPrice = Infinity
  let maxPrice = 0
  for (const p of priceData) {
    for (const v of p.variants) {
      const price = decimalToNumber(v.retailPrice)
      minPrice = Math.min(minPrice, price)
      maxPrice = Math.max(maxPrice, price)
    }
  }
  if (minPrice === Infinity) minPrice = 0

  return {
    categories: Array.from(categoriesWithCount.entries())
      .map(([id, { label, count }]) => ({ value: id, label, count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
    brands: Array.from(brandsWithCount.entries())
      .map(([slug, { label, count }]) => ({ value: slug, label, count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
    lines: Array.from(linesWithCount.entries())
      .map(([slug, { label, count }]) => ({ value: slug, label, count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
    needs: Array.from(concernsCount.entries())
      .map(([value, count]) => ({ value, label: CONCERNS[value] || value, count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
    skinTypes: Array.from(skinCount.entries())
      .map(([value, count]) => ({ value, label: SKIN_TYPES[value] || value, count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
    actives: [...activeCounts].map(([value, count]) => ({ value, label: activeIndex.labels.get(value)!, count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
    price: { min: minPrice, max: maxPrice },
  }
}

export async function getProductBySlug(
  prisma: PrismaClient,
  slug: string,
  viewer: PriceViewer = null
): Promise<any | null> {
  // Видимость — тем же правилом, что и листинг: товар без единой видимой
  // фасовки для гостя не существует (404), а не «пустая карточка».
  const findBy = (where: Prisma.ProductWhereInput) =>
    prisma.product.findFirst({
      where: { ...where, ...ACTIVE, ...productVisibleFor(viewer) },
      include: {
        brand: true,
        line: true,
        variants: { where: ACTIVE, orderBy: { volumeValue: 'asc' } },
        categories: { include: { category: true } },
        ingredients: {
          include: { ingredient: true },
          orderBy: [{ isKey: 'desc' }, { sortOrder: 'asc' }, { ingredient: { name: 'asc' } }],
        },
      },
    })

  // Старый адрес после переименования: ищем по истории, в ответе — текущий slug
  const product = (await findBy({ slug })) ?? (await findBy({ previousSlugs: { has: slug } }))

  if (!product) return null


  const card = buildProductCard(product, viewer)

  return {
    ...card,
    images: product.images || [],
    shortDescription: product.shortDescription,
    description: product.description,
    details: readDetails(product.details),
    usage: product.usage,
    inciText: product.inciText,
    ingredients: product.ingredients.map((pi: any) => ({
      name: pi.ingredient.name,
      slug: pi.ingredient.slug,
      concentration: pi.concentration,
      isKey: pi.isKey,
    })),
    categories: product.categories.map((pc: any) => ({
      name: pc.category.name,
      slug: pc.category.slug,
    })),
    seo: {
      title: product.seoTitle,
      description: product.seoDescription,
    },
  }
}
