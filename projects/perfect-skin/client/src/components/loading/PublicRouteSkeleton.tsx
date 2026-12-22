import { LoadingState, Skeleton } from './LoadingState'

export function ConsultationSkeleton() {
  return <LoadingState label="Загрузка консультации" className="container-app py-12">
    <h1 className="font-heading text-h2">Консультация косметолога</h1>
    <span className="mt-5 inline-flex min-h-11 items-center text-transparent bg-muted rounded-media">Открыть консультацию</span>
  </LoadingState>
}

export function ProSkeleton({ label = 'Загрузка страницы' }: { label?: string }) {
  return <LoadingState label={label} className="container-app py-12 md:py-20 min-h-screen">
    <div className="max-w-2xl">
      <h1 className="text-h2 font-heading font-bold mb-6">Специалистам</h1>
      <div className="space-y-6">
        <Skeleton className="h-24" />
        <Skeleton className="h-24 w-4/5" />
      </div>
    </div>
  </LoadingState>
}