import { Link } from 'react-router-dom'
import type { PostKind } from '@/lib/admin-api'
import { SECTION_PATH } from '@/lib/post-path'
import { LoadingState, Skeleton } from './LoadingState'

export const BACK_LABEL: Record<PostKind, string> = { article: '← Все статьи', news: '← Все новости' }
export const BACK_CLASS = 'text-primary hover:underline font-sans text-body-sm'

export const POST_CONTAINER = 'container-app py-12 md:py-16'
export const POST_HEADER = 'max-w-prose mb-12'
export const POST_TITLE = 'text-h2 font-heading font-bold text-foreground mb-6'
export const POST_BODY = 'max-w-prose prose prose-sm prose-dark mb-16'
const POST_CTA = 'max-w-prose bg-card border border-border rounded-block p-6 mb-16'
const POST_FOOTER = 'border-t border-border pt-12 mt-16'

export function SectionBackLink({ section }: { section: PostKind }) {
  return (
    <Link data-publication-anchor="back" to={SECTION_PATH[section]} className={`${BACK_CLASS} mb-8 inline-block`}>
      {BACK_LABEL[section]}
    </Link>
  )
}

export function PublicationLinks({ section }: { section: PostKind }) {
  return (
    <>
      <div data-publication-anchor="cta" className={POST_CTA}>
        <p className="text-body text-foreground mb-4">
          Найти нужную косметику можно в каталоге.
        </p>
        <a
          href="/catalog/all"
          className="ps-button ps-button--outline inline-block px-6 py-3 border border-primary text-primary font-bold rounded-pill hover:bg-primary/5 transition-colors min-h-11"
        >
          Смотреть в каталоге
        </a>
      </div>

      <div data-publication-anchor="section-footer" className={POST_FOOTER}>
        <Link to={SECTION_PATH[section]} className={BACK_CLASS}>
          {BACK_LABEL[section]}
        </Link>
      </div>
    </>
  )
}

export function PublicationSkeleton({ section }: { section: PostKind }) {
  return (
    <div className="bg-background">
      <div className={POST_CONTAINER}>
        <SectionBackLink section={section} />
        <LoadingState label="Загрузка публикации">
          <div className={POST_HEADER}>
            <div className="text-label leading-body mb-4 h-[1lh] flex items-center">
              <Skeleton className="h-3 w-24" />
            </div>
            <div data-publication-anchor="title" className={`${POST_TITLE} leading-[1.12] h-[1lh] flex items-center`}>
              <Skeleton className="h-[0.7em] w-4/5" />
            </div>
            <div className="text-body-sm leading-body mb-2 h-[1lh] flex items-center">
              <Skeleton className="h-3 w-36" />
            </div>
          </div>
          <div data-publication-anchor="body" className={POST_BODY}>
            <div className="space-y-4">
              <Skeleton className="h-6" />
              <Skeleton className="h-6 w-5/6" />
              <Skeleton className="h-6 w-3/4" />
            </div>
          </div>
        </LoadingState>
        <PublicationLinks section={section} />
      </div>
    </div>
  )
}

