import { useReadResource } from '@/hooks/useReadResource'
import { LoadError } from '@/components/loading/LoadingState'
import { Link, Navigate, useParams } from 'react-router-dom'
import { fetchPublicPostBySlug, type PostKind, type PublicPost } from '@/lib/admin-api'
import { renderMarkdown } from '@/lib/markdown'
import { formatPostDate } from '@/lib/format'
import { PostAdNote } from '@/components/blog/PostAdNote'
import { usePageMeta } from '@/hooks/usePageMeta'
import { SECTION_PATH, postPath } from '@/lib/post-path'
import { BACK_LABEL, BACK_CLASS, POST_CONTAINER, POST_HEADER, POST_TITLE, POST_BODY, SectionBackLink, PublicationLinks, PublicationSkeleton } from '@/components/loading/PublicationLayout'

export function BlogPostPage({ section }: { section: PostKind }) {
  const { slug } = useParams()
  const {data: post, loading, error, retry} = useReadResource<PublicPost>(slug ?? null, signal => fetchPublicPostBySlug(slug!, signal))

  usePageMeta({
    title: post ? `${post.title} — Perfect Skin` : 'Perfect Skin',
    description: post?.excerpt ?? '',
    path: post ? postPath(post) : SECTION_PATH[section],
  })

  if (loading && !post) return <PublicationSkeleton section={section} />

  if (!post) {
    const missing = error?.status === 404 && error.code === 'NOT_FOUND'
    return (
      <div className="bg-background min-h-[calc(100svh-var(--header-h,72px))]">
        <div className="container-app py-12 md:py-24">
          <div className="max-w-prose">
            <Link to={SECTION_PATH[section]} className={`${BACK_CLASS} mb-8 inline-block`}>
              {BACK_LABEL[section]}
            </Link>
            <div className="bg-card border border-border rounded-block p-12 text-center">
              {error && !missing ? <LoadError error={error} retry={retry} /> : <p>Публикация не найдена</p>}
            </div>
          </div>
        </div>
      </div>
    )
  }

  // Пост открыт не в своём разделе (/blog/<новость> или /news/<статья>) — единый адрес
  if (post.kind !== section) return <Navigate to={postPath(post)} replace />

  const dateStr = formatPostDate(post.publishedAt || post.createdAt)

  return (
    <div className="bg-background" aria-busy={loading}>
      <div className={POST_CONTAINER}>
        {error && <LoadError error={error} retry={retry} />}
        {/* Navigation */}
        <SectionBackLink section={post.kind} />

        {/* Header */}
        <div className={POST_HEADER}>
          <p className="text-label text-muted-foreground uppercase mb-4">
            {dateStr}
          </p>

          <h1 data-publication-anchor="title" className={POST_TITLE}>
            {post.title}
          </h1>

          <p className="text-body-sm text-muted-foreground mb-2">Редакция Perfect Skin</p>
          <PostAdNote isAd={post.isAd} advertiser={post.advertiser} erid={post.erid} className="mb-6" />

          {post.excerpt && (
            <p className="text-base text-muted-foreground leading-body mb-8">
              {post.excerpt}
            </p>
          )}
        </div>

        {/* Content */}
        <div data-publication-anchor="body" className={POST_BODY}>
          <div className="text-body text-foreground space-y-4 leading-relaxed">
            {renderMarkdown(post.body, { products: post.products })}
          </div>
        </div>

        <PublicationLinks section={post.kind} />
      </div>
    </div>
  )
}
