import { useEffect, useState } from 'react'
import { searchPublicProducts } from '@/lib/admin-api'
import { useReadResource } from './useReadResource'

export function useAdminProductSearch(input: string) {
  const query = input.trim()
  const [debounced, setDebounced] = useState('')
  useEffect(() => {
    if (!query) {
      setDebounced('')
      return
    }
    const timer = window.setTimeout(() => setDebounced(query), 300)
    return () => window.clearTimeout(timer)
  }, [query])

  const key = query && query === debounced ? query : null
  const result = useReadResource(key, signal => searchPublicProducts(query, signal))
  return { ...result, loading: !!query && (key === null || result.loading) }
}
