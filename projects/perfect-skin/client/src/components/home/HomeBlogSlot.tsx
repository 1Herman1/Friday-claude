import type { ReactNode } from 'react'
import { LABEL, LINK_MORE } from '@/components/about/classes'
import './home-blog-slot.css'

export function HomeBlogSlot({ children }: { children: ReactNode }) {
  return (
    <div className="home-blog-slot">
      {children}
      <div aria-hidden="true" {...{ inert: '' }} className="home-blog-empty-footprint invisible py-10 md:py-14">
        <div className="container-app">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
            <div className="max-w-[46ch]">
              <p className={`${LABEL} text-primary`}>Журнал</p>
              <h2 className="mt-3 text-h2 [text-wrap:balance]">Статьи и новости</h2>
              <p className="mt-3 text-body text-muted-foreground [text-wrap:pretty]">Разбираем составы и уход по типу кожи, рассказываем о новинках магазина.</p>
            </div>
            <div className="flex flex-wrap gap-x-8 gap-y-2">
              <span className={LINK_MORE}>Все статьи<span>→</span></span>
              <span className={LINK_MORE}>Все новости<span>→</span></span>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-6 xl:grid-cols-4">
            <div className="aspect-square rounded-block md:col-span-2 md:aspect-[7/4] xl:aspect-auto xl:min-h-[26rem]" />
            <div className="h-28 rounded-block md:h-36 xl:h-full" />
            <div className="hidden rounded-block md:block md:h-36 xl:h-full" />
          </div>
        </div>
      </div>
    </div>
  )
}
