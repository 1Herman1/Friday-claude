import { useEffect, useState } from 'react'
import { remainingReadAge } from './read-request'

/** Re-render when stale data reaches its deadline even if the request or UI is idle. */
export function useReadExpiry(expiresAt: number | undefined): boolean {
  const [, setRevision] = useState(0)
  useEffect(() => {
    if (expiresAt === undefined) return
    let timer: ReturnType<typeof setTimeout>
    const expire = () => {
      const remaining = remainingReadAge(expiresAt)
      if (remaining > 0) timer = setTimeout(expire, remaining)
      else setRevision(revision => revision + 1)
    }
    expire()
    return () => clearTimeout(timer)
  }, [expiresAt])
  return expiresAt !== undefined && remainingReadAge(expiresAt) <= 0
}
