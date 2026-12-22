import { AccountSessionSkeleton } from '@/components/loading/AccountSessionSkeleton'
import { useEffect } from 'react'
import { useReadResource } from '@/hooks/useReadResource'
import { LoadError, ReadSkeleton, PageReadError } from '@/components/loading/LoadingState'
import { useNavigate, Link } from 'react-router-dom'
import { useViewerReadScope } from '@/hooks/useViewerReadScope'
import { useAuth, isApprovedPro } from '@/context/AuthContext'
import { fetchApi } from '@/lib/api'
import { formatPrice, pluralize } from '@/lib/format'
import { IconPackage } from '@/components/icons'
import { MarketingConsentSection } from '@/components/account/MarketingConsentSection'
import { BonusSection } from '@/components/account/BonusSection'

interface OrderPreview {
  number: string
  createdAt: string
  status: string
  total: number
  itemsCount: number
  previewImages: string[]
}

export function OrdersPage() {
  const navigate = useNavigate()
  const { isAuthed, user } = useAuth()
  const { viewerKey, isLoading: authLoading, sessionError, retrySession } = useViewerReadScope()
  const { data, loading, error, retry } = useReadResource(
    isAuthed && viewerKey !== null ? 'orders' : null,
    signal => fetchApi<{ items: OrderPreview[]; total: number }>('/api/v1/orders', { signal }),
    undefined,
    viewerKey,
  )
  useEffect(() => {
    if (!authLoading && !sessionError && !isAuthed) navigate('/auth?next=/orders')
  }, [authLoading, sessionError, isAuthed, navigate])

  if (sessionError) return <div className="min-h-screen"><PageReadError error={sessionError} retry={retrySession} /></div>
  if (authLoading || !isAuthed) return <AccountSessionSkeleton label="Загрузка заказов" />
  if (loading && !data) return <ReadSkeleton label="Загрузка заказов" className="container-app py-12" />
  if (error && !data) return <PageReadError error={error} retry={retry} />

  const orders = data?.items ?? []
  if (orders.length === 0) {
    return (
      <div className="container-app py-12 md:py-20" aria-busy={loading}>
        {error && <LoadError error={error} retry={retry} />}
        <div className="max-w-sm mx-auto text-center">
          <IconPackage className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
          <h1 className="text-2xl font-heading font-bold text-foreground mb-2">
            Заказов пока нет
          </h1>
          <p className="text-body text-muted-foreground mb-8">
            Начните с просмотра нашего каталога
          </p>
          <a
            href="/catalog"
            className="inline-block px-6 py-3 bg-primary text-primary-foreground font-bold rounded-pill hover:bg-primary/90 transition-colors min-h-11"
          >
            В каталог
          </a>
        </div>
        <div className="max-w-xl mx-auto mt-12 grid gap-6">
          <MarketingConsentSection />
          <BonusSection />
        </div>
      </div>
    )
  }

  const formatDate = (dateStr: string): string => {
    try {
      const date = new Date(dateStr)
      const day = String(date.getDate()).padStart(2, '0')
      const month = String(date.getMonth() + 1).padStart(2, '0')
      const year = date.getFullYear()
      return `${day}.${month}.${year}`
    } catch {
      return dateStr
    }
  }

  const getStatusLabel = (status: string): string => {
    const labels: Record<string, string> = {
      new: 'Новый',
      confirmed: 'Подтверждён',
      packed: 'Собирается',
      in_transit: 'Отправлен',
      delivered: 'Доставлен',
      cancelled: 'Отменён',
    }
    return labels[status] || status
  }

  const getStatusClasses = (status: string): string => {
    switch (status) {
      case 'new':
      case 'confirmed':
        return 'bg-accent text-foreground'
      case 'packed':
      case 'in_transit':
        return 'bg-primary/10 text-primary'
      case 'delivered':
        return 'bg-success/10 text-success'
      case 'cancelled':
        return 'bg-muted text-muted-foreground'
      default:
        return 'bg-primary/10 text-primary'
    }
  }

  return (
    <div className="container-app py-12 md:py-16" aria-busy={loading}>
      {error && <LoadError error={error} retry={retry} />}
      <h1 className="text-h3 md:text-h2 font-heading font-bold text-foreground mb-8 uppercase tracking-tight">
        Мои заказы
      </h1>

      {/* Pro Status Block */}
      {user && (
        <div className="mb-8 p-6 rounded-block border border-border bg-card">
          {user.proStatus === 'none' ? (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="font-semibold text-foreground mb-1">Стать специалистом ISSEIMI</h3>
                <p className="text-sm text-muted-foreground">
                  Получите доступ к профессиональным ценам и специальным условиям
                </p>
              </div>
              <Link
                to="/pro"
                className="ps-button px-6 py-2 bg-primary text-primary-foreground font-semibold rounded-pill hover:opacity-90 transition-opacity whitespace-nowrap"
              >
                Подать заявку
              </Link>
            </div>
          ) : isApprovedPro(user) ? (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-2 px-3 py-1 bg-success/10 text-success rounded-full text-sm font-semibold mb-2">
                  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41L9 16.17z" />
                  </svg>
                  Статус подтверждён
                </div>
                <p className="text-sm text-muted-foreground">
                  Вам доступны профессиональные цены на все товары
                </p>
              </div>
              <Link
                to="/pro"
                className="text-primary hover:underline font-semibold whitespace-nowrap"
              >
                Профиль →
              </Link>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="font-semibold text-foreground mb-1">
                  {user.proStatus === 'pending' ? 'Заявка на проверке' : 'Заявка отклонена'}
                </h3>
                <p className="text-sm text-muted-foreground">
                  {user.proStatus === 'pending'
                    ? 'Мы проверяем ваши данные. Обычно это занимает 24 часа'
                    : 'Вы можете подать новую заявку'}
                </p>
              </div>
              <Link
                to="/pro"
                className="text-primary hover:underline font-semibold whitespace-nowrap"
              >
                Подробнее →
              </Link>
            </div>
          )}
        </div>
      )}

      <div className="max-w-xl mb-8 grid gap-6">
        <MarketingConsentSection />
        <BonusSection />
      </div>

      <div className="grid gap-4">
        {orders.map((order) => (
          <a
            key={order.number}
            href={`/orders/${order.number}`}
            className="block bg-card border border-border rounded-block p-6 hover:border-primary hover:bg-primary/5 transition-colors"
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Информация */}
              <div className="md:col-span-2">
                <div className="flex items-start justify-between mb-4">
                  <div>
                    <h2 className="text-lg font-heading font-semibold text-foreground">
                      {order.number}
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      {formatDate(order.createdAt)}
                    </p>
                  </div>
                  <span className={`inline-block px-3 py-1 text-xs font-semibold uppercase tracking-wide rounded-pill ${getStatusClasses(order.status)}`}>
                    {getStatusLabel(order.status)}
                  </span>
                </div>
                <p className="text-body-sm text-muted-foreground">
                  {order.itemsCount} {pluralize(order.itemsCount, ['товар', 'товара', 'товаров'])}
                </p>
              </div>

              {/* Сумма */}
              <div className="md:text-right md:flex md:flex-col md:justify-center">
                <p className="text-lg font-heading font-bold text-primary tabular-nums">
                  {formatPrice(order.total)}
                </p>
              </div>
            </div>

            {/* Превью изображений */}
            {order.previewImages && order.previewImages.length > 0 && (
              <div className="mt-4 flex gap-2">
                {order.previewImages.map((img, idx) => (
                  <img
                    key={idx}
                    src={img}
                    alt={`Товар ${idx + 1}`}
                    className="w-12 h-12 rounded-media object-contain bg-card"
                  />
                ))}
              </div>
            )}
          </a>
        ))}
      </div>
    </div>
  )
}
