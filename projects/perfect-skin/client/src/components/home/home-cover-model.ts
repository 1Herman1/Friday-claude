export interface CoverImage {
  src: string
  width: number
  height: number
  sha256: string
  products: readonly { id: string; slug: string; image: string }[]
}

export interface SpecialistIdentity {
  id: string
  slug: string
  image: string | null
  isProfessional?: boolean
  variants?: readonly unknown[]
}

export function coverPreviewEnabled(flag: string | undefined, href: string): boolean {
  if (flag !== '1') return false
  try {
    const url = new URL(href)
    const recovery = url.searchParams.get('ps-recover')
    const search = recovery && /^[a-f0-9]{20}\.[1-3]$/.test(recovery)
      ? `?w10-covers=1&ps-recover=${recovery}` : '?w10-covers=1'
    return url.protocol === 'http:' && url.hostname === '127.0.0.1'
      && !url.username && !url.password && url.pathname === '/'
      && url.search === search && url.hash === ''
  } catch {
    return false
  }
}

export function selectHomeCover(
  covers: Readonly<Record<string, CoverImage>>, surface: string, preview: boolean,
): CoverImage | null {
  return preview && Object.hasOwn(covers, surface) ? covers[surface] : null
}

export function selectSpecialistCover(
  covers: Readonly<Record<string, CoverImage>>, product: SpecialistIdentity, preview: boolean,
): CoverImage | null {
  // The genuine public capture hides variants. No variant/volume is inferred from it.
  if (!preview || !product.isProfessional || !Array.isArray(product.variants) || product.variants.length !== 0) return null
  for (const [surface, cover] of Object.entries(covers)) {
    if (!surface.startsWith('home.pro.')) continue
    const identity = cover.products[0]
    if (identity.id === product.id && identity.slug === product.slug && identity.image === product.image) return cover
  }
  return null
}
