import { AboutIntro } from './AboutIntro'
import { ClubRulesLayout } from './ClubRulesLayout'
import { LoadingState, Skeleton } from './LoadingState'

export function StaticPageSkeleton({ kind }: { kind: 'about' | 'club-rules' }) {
  if (kind === 'about') return <LoadingState className="bg-background min-h-screen">
    <div className="container-app space-y-16 pt-12 pb-16 md:pt-16 lg:space-y-24 lg:pb-24">
      <AboutIntro />
      <Skeleton className="h-64" />
    </div>
  </LoadingState>
  return <LoadingState><ClubRulesLayout>
    <span aria-hidden="true" className="inline-flex items-center min-h-11 text-sm font-semibold text-primary underline underline-offset-2 relative">
      <span className="invisible">Вернуться в кабинет</span>
      <span className="absolute inset-x-0 h-4 bg-muted rounded-media" />
    </span>
  </ClubRulesLayout></LoadingState>
}
