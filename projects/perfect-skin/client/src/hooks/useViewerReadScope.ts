import { useAuth } from '@/context/AuthContext'

export function useViewerReadScope() {
  const { viewerKey, sessionError, retrySession } = useAuth()
  return { viewerKey, isLoading: viewerKey === null && !sessionError, sessionError, retrySession }
}
