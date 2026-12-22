import type { ReactNode } from 'react'
import { ProductCardSkeleton } from '@/components/loading/LoadingState'

/** Минимальный размер известных четырёх карточек; длинный текст увеличивает тело. */
export function PopularBodyReservation({ children, collapseErrorMargin = false }: { children: ReactNode; collapseErrorMargin?: boolean }) {
  return (
    <div style={{ display: 'grid', overflowAnchor: collapseErrorMargin ? 'none' : undefined }}>
      <div aria-hidden="true" {...{ inert: '' }} style={{ gridArea: '1 / 1', visibility: 'hidden', pointerEvents: 'none' }}>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-6">
          {Array.from({ length: 4 }, (_, index) => <ProductCardSkeleton key={index} />)}
        </div>
      </div>
      {/* Сохраняем схлопывание my-4 панели с большим mb-8 заголовка. */}
      <div style={{ gridArea: '1 / 1', alignSelf: 'start', marginTop: collapseErrorMargin ? '-1rem' : undefined }}>{children}</div>
    </div>
  )
}
