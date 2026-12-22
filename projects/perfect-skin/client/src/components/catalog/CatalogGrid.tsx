import { CatalogEditorial } from './CatalogEditorial'
import { CatalogGroupReview } from './CatalogGroupReview'
import type { CategoriesTreeResponse } from '@/types/api'

interface CatalogGridProps {
  categories: CategoriesTreeResponse[]
}

export function CatalogGrid({ categories }: CatalogGridProps) {
  const displayed = categories.filter(category => !['uhod-za-telom', 'spf'].includes(category.slug))
  if (import.meta.env.VITE_CATALOG_GROUP_REVIEW === '1') return <CatalogGroupReview categories={displayed} />
  return <CatalogEditorial categories={displayed} />
}
