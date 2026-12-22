import { z } from 'zod'
import importedAngles from '@/data/product-angles.json'

export const PRODUCT_ANGLES = ['front', 'left-three-quarter', 'right-three-quarter', 'elevated-detail'] as const
export type ProductAngle = typeof PRODUCT_ANGLES[number]
export interface ProductAngleEntry {
  slug: string
  angles: Record<ProductAngle, string>
}
export type ProductAngleRegistry = Record<string, ProductAngleEntry>
interface ProductPhotoSource {
  id: string
  slug: string
  images?: readonly string[]
  image?: string | null
}

const photoUrl = z.string().regex(/^(?:\/(?!\/)|https?:\/\/)[^\s]+$/)
export const productAngleEntrySchema = z.object({
  slug: z.string().min(1),
  angles: z.object({front: photoUrl, 'left-three-quarter': photoUrl, 'right-three-quarter': photoUrl, 'elevated-detail': photoUrl}).strict()
}).strict().refine(entry => new Set(Object.values(entry.angles)).size === 4, 'Four distinct photos required')

export function resolveProductPhotos(product: ProductPhotoSource, registry: ProductAngleRegistry = importedAngles): string[] {
  const parsed = productAngleEntrySchema.safeParse(registry[product.id])
  if (parsed.success && parsed.data.slug === product.slug) return PRODUCT_ANGLES.map(angle => parsed.data.angles[angle])
  return [...new Set([...(product.images ?? []), product.image].filter((src): src is string => Boolean(src?.trim())))]
}
