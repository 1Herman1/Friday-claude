/** Демо видеоотзывов главной: `?demo=sections`. В проде включает только видеоотзывы, статьи и новости — только dev */
export function isDemoSections(): boolean {
  return new URLSearchParams(window.location.search).get('demo') === 'sections'
}

export function hasDemoParam(): boolean {
  return new URLSearchParams(window.location.search).has('demo')
}

/** Тестовые ролики доступны только в явно включённом частном снимке. */
export function isDemoVideoReviewsBuild(): boolean {
  return import.meta.env.VITE_PRIVATE_PREVIEW === '1'
    && import.meta.env.VITE_API_MODE === 'snapshot'
    && import.meta.env.VITE_DEMO_VIDEO_REVIEWS === '1'
}
