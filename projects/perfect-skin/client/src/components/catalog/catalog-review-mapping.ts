import { SERUM_COVER } from './CatalogCovers'

/** Pending native output is intentionally not imported or copied to public. */
export interface ReviewCoverInput {
  slug: string
  src: string
  status: 'pending' | 'owner-approved-local-review'
}
export function resolveReviewCover(slug: string, fallback: string, inputs: readonly ReviewCoverInput[]): string {
  if (import.meta.env.VITE_CATALOG_GROUP_REVIEW !== '1') return fallback
  const input = inputs.find(item => item.slug === slug)
  return input?.status === 'owner-approved-local-review' && input.src.startsWith('/__catalog-group-review/') ? input.src : fallback
}
// Populate only after owner acceptance, using an explicit local Vite allowlist.
export const REVIEW_INPUTS: readonly ReviewCoverInput[] = []
export function reviewCover(slug: string, fallback: string): string {
  const existing = slug === 'syvorotki' ? SERUM_COVER : fallback
  return resolveReviewCover(slug, existing, REVIEW_INPUTS)
}
