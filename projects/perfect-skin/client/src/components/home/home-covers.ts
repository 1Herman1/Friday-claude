import covers from './home-cover-data.json'
import { coverPreviewEnabled, selectHomeCover, selectSpecialistCover } from './home-cover-model'
import type { SpecialistIdentity } from './home-cover-model'

const previewCovers = import.meta.env.VITE_W10_COVER_PREVIEW === '1' ? covers : {}

function previewEnabled() {
  return coverPreviewEnabled(import.meta.env.VITE_W10_COVER_PREVIEW, typeof window === 'undefined' ? '' : window.location.href)
}

const categorySurfaces: Readonly<Record<string, string>> = {
  'kremy-dlya-litsa-i-shei': 'home.face',
  syvorotki: 'home.serum',
  maski: 'home.masks',
  nabory: 'home.sets',
}

export function homeCategoryCover(slug: string, fallback: string) {
  const cover = selectHomeCover(previewCovers, categorySurfaces[slug], previewEnabled())
  return cover ? { ...cover, scene: true } : { src: fallback, width: 256, height: 256, scene: false }
}

export function specialistCover(product: SpecialistIdentity, fallback: string | null) {
  const cover = selectSpecialistCover(previewCovers, product, previewEnabled())
  return cover ? { ...cover, scene: true } : { src: fallback, width: 480, height: 600, scene: false }
}

interface BrandPhoto {
  png: string
  webp: string | null
  alt: string
  w: number
  h: number
  position: string
  fit?: 'contain' | 'cover'
}

export function brandCover(slug: string, fallback: BrandPhoto): BrandPhoto {
  const cover = selectHomeCover(previewCovers, `home.brand.${slug}`, previewEnabled())
  if (!cover) return fallback
  return {
    png: cover.src, webp: null, w: cover.width, h: cover.height,
    position: 'object-center', fit: 'contain',
    alt: slug === 'isseimi' ? 'ISSEIMI: FLUVIX и ROSA MOSQUETA + O3' : 'GLACÉE Skincare: GEN ADN и SERUM TRIPLE ACCIÓN',
  }
}
