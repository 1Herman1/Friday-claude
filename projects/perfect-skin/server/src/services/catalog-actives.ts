import { z } from 'zod'
import { buildActiveIndex } from '@ps/shared'
import type { PrismaClient } from '../lib/db.js'
import { ACTIVE, productVisibleFor } from '../lib/prisma-filters.js'
import type { PriceViewer } from '../lib/pricing.js'
import { readDetails } from '../lib/product-details.js'
import { ApiError } from '../lib/errors.js'

// A details name is at most 300 characters, plus the literal "detail:" prefix.
const activeKey = z.string().min(1).max(307).refine(value => value.trim().length > 0)
export const activeQuerySchema = z.union([activeKey, z.array(activeKey).max(32)])
  .optional().transform(value => value === undefined ? undefined : Array.isArray(value) ? value : [value])

// Use the same explicit data and exact-name resolver as the deployed snapshot.
// Index only visible, active products; no global cache crossing viewer boundaries.
export async function catalogActives(prisma: PrismaClient, viewer: PriceViewer, showcase = false) {
  const products = await prisma.product.findMany({
    where: { ...ACTIVE, variants: { some: ACTIVE }, AND: [showcase ? {} : productVisibleFor(viewer)] },
    select: {
      id: true,
      details: true,
      ingredients: { select: { isKey: true, ingredient: { select: { name: true, slug: true } } } },
    },
    orderBy: { id: 'asc' },
  })
  return buildActiveIndex(products.map(product => ({
    id: product.id,
    details: readDetails(product.details),
    ingredients: product.ingredients.map(relation => ({ ...relation.ingredient, isKey: relation.isKey })),
  })))
}

export function activeProductIds(index: Awaited<ReturnType<typeof catalogActives>>, selected?: string[]): string[] | undefined {
  const parsed = activeQuerySchema.safeParse(selected)
  if (!parsed.success || parsed.data?.some(value => !index.labels.has(value))) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Неизвестное значение active', { field: 'active' })
  }
  if (!parsed.data?.length) return undefined
  return [...index.values].filter(([, values]) => parsed.data!.some(value => values.has(value))).map(([id]) => id)
}
