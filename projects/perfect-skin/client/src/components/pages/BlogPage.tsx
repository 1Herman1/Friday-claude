import { useState, useEffect, useRef } from 'react'
import { ArticleGridSkeleton, LoadError } from '@/components/loading/LoadingState'
import { BLOG_PAGE_TEXT, BlogFeedHeading, BlogFeedRegion } from '@/components/loading/BlogFeedLayout'
import { readRequest } from '@/hooks/read-request'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { fetchPublicPosts, type PostKind, type PublicPostListItem } from '@/lib/admin-api'
import { BTN_OUTLINE, LINK_MORE } from '@/components/about/classes'
import { PostCard } from '@/components/home/BlogSection'
import { usePageMeta } from '@/hooks/usePageMeta'
import { SECTION_PATH } from '@/lib/post-path'

const PAGE_SIZE = 12


interface FeedError {
  kind: PostKind
  offset: number
  message: string
}

interface Feed {
  items: PublicPostListItem[]
  total: number
}

export function BlogPage({ kind }: { kind: PostKind }) {
  const [searchParams] = useSearchParams()
  const legacyKind = searchParams.get('kind')
  const text = BLOG_PAGE_TEXT[kind]

  const [revision, setRevision] = useState(0)
  const [feeds, setFeeds] = useState<Partial<Record<PostKind, Feed>>>({})
  const [refreshingKind, setRefreshingKind] = useState<PostKind | null>(null)
  const [failure, setFailure] = useState<FeedError | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const moreController = useRef<AbortController | null>(null)

  const visible = feeds[kind]
  const posts = visible?.items ?? []
  const error = failure?.kind === kind ? failure : null
  const loading = !visible && !error
  const refreshing = refreshingKind === kind

  useEffect(() => {
    let cancelled = false
    const controller = new AbortController()
    setLoadingMore(false)
    setRefreshingKind(kind)
    const load = async () => {
      setFailure(null)
      try {
        const result = await readRequest(signal => fetchPublicPosts({ kind, limit: PAGE_SIZE, offset: 0 }, signal), controller)
        if (!cancelled) setFeeds(previous => ({ ...previous, [kind]: { items: result.items, total: result.total } }))
      } catch (err) {
        if (!cancelled) setFailure({ kind, offset: 0, message: err instanceof Error ? err.message : 'Ошибка при загрузке' })
      } finally {
        if (!cancelled) setRefreshingKind(null)
      }
    }
    load()
    return () => {
      cancelled = true
      controller.abort()
      const more = moreController.current
      moreController.current = null
      more?.abort()
    }
  }, [kind, revision])

  usePageMeta({ title: `${text.title} — Perfect Skin`, description: text.sub, path: SECTION_PATH[kind] })

  const loadMore = async (offset: number) => {
    if (!visible || refreshing || moreController.current) return
    const controller = new AbortController()
    moreController.current = controller
    setLoadingMore(true)
    setFailure(null)
    try {
      const result = await readRequest(signal => fetchPublicPosts({ kind, limit: PAGE_SIZE, offset }, signal), controller)
      if (moreController.current !== controller) return
      setFeeds(previous => ({
        ...previous, [kind]: { items: [...visible.items, ...result.items], total: result.total },
      }))
    } catch (err) {
      if (moreController.current === controller) setFailure({ kind, offset, message: err instanceof Error ? err.message : 'Ошибка при загрузке' })
    } finally {
      if (moreController.current === controller) {
        moreController.current = null
        setLoadingMore(false)
      }
    }
  }

  // Старые ссылки вида /blog?kind=news ведут в новый раздел
  if (legacyKind !== null) {
    return <Navigate to={legacyKind === 'news' ? SECTION_PATH.news : SECTION_PATH.article} replace />
  }

  return (
    <div className="bg-background">
      <BlogFeedHeading kind={kind} />

      {error && (
        <div className="container-app mb-8">
          <LoadError error={error.message} retry={error.offset > 0 ? () => void loadMore(error.offset) : () => setRevision(v => v + 1)} />
        </div>
      )}

      <BlogFeedRegion busy={!!visible && (refreshing || loadingMore)}>
        {loading ? (
          <ArticleGridSkeleton />
        ) : posts.length === 0 && !error ? (
          <div className="py-12">
            <div className="bg-card rounded-block p-12 text-center">
              <p className="text-muted-foreground">{text.empty}</p>
              <Link to="/catalog" className={`${LINK_MORE} mt-4`}>
                Перейти в каталог <span aria-hidden="true">→</span>
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-6 xl:grid-cols-3">
              {posts.map((post) => (
                <PostCard key={post.id} post={post} headingLevel={2} />
              ))}
            </div>
            {visible && posts.length < visible.total && (
              <div className="mt-8 flex justify-center">
                <button type="button" onClick={() => void loadMore(posts.length)} disabled={loadingMore || refreshing || !!error} className={BTN_OUTLINE}>
                  {loadingMore ? 'Загрузка…' : 'Показать ещё'}
                </button>
              </div>
            )}
          </>
        )}
      </BlogFeedRegion>
    </div>
  )
}
