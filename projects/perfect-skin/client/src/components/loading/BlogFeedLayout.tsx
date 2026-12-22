import type { ReactNode } from 'react'
import type { PostKind } from '@/lib/admin-api'

export const BLOG_PAGE_TEXT: Record<PostKind, { title: string; sub: string; empty: string }> = {
  article: {
    title: 'Статьи об уходе',
    sub: 'Полезная информация о косметологии, уходе за кожей и новых товарах от ISSEIMI и GLACÉE Skincare.',
    empty: 'Статей пока нет',
  },
  news: {
    title: 'Новости',
    sub: 'Поступления, акции и изменения в работе магазина.',
    empty: 'Новостей пока нет',
  },
}

export function BlogFeedHeading({ kind }: { kind: PostKind }) {
  const text = BLOG_PAGE_TEXT[kind]
  return <div className="container-app py-12 md:py-20">
    <h1 className="text-h3 md:text-h2 font-heading font-bold uppercase tracking-tight text-foreground mb-8">
      {text.title}
    </h1>
    <p className="text-base text-muted-foreground max-w-prose">{text.sub}</p>
  </div>
}

export function BlogFeedRegion({ children, busy = false }: { children: ReactNode; busy?: boolean }) {
  return <div className="container-app pb-12 md:pb-20 min-h-[70vh]" aria-busy={busy}>{children}</div>
}
