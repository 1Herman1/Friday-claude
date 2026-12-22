import { ReadSkeleton } from './LoadingState'

interface AccountSessionSkeletonProps {
  label: string
}

export function AccountSessionSkeleton({ label }: AccountSessionSkeletonProps) {
  return <ReadSkeleton label={label} className="container-app py-12 min-h-screen" />
}
