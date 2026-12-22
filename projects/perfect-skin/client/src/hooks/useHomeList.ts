import { useReadResource } from './useReadResource'
import { useViewerReadScope } from './useViewerReadScope'

export function useHomeList<T>(load: (signal: AbortSignal) => Promise<T>) {
  const { viewerKey, isLoading, sessionError, retrySession } = useViewerReadScope()
  const result = useReadResource<T>(viewerKey === null ? null : 'home-section', load, undefined, viewerKey)
  return {
    ...result,
    loading: isLoading || result.loading,
    error: sessionError ?? result.error,
    retry: sessionError ? retrySession : result.retry,
  }
}
