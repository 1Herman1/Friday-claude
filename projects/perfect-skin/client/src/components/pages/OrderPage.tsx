import { useEffect } from 'react'
import { useReadResource } from '@/hooks/useReadResource'
import { LoadError, PageReadError } from '@/components/loading/LoadingState'
import { useNavigate, useParams } from 'react-router-dom'
import { useViewerReadScope } from '@/hooks/useViewerReadScope'
import { useAuth } from '@/context/AuthContext'
import { fetchApi } from '@/lib/api'
import { IconSearch } from '@/components/icons'
import { OrderSkeleton, OrderView, type OrderDetail } from '@/components/orders/OrderView'
import { PaymentPanel } from '@/components/checkout/PaymentPanel'

export function OrderPage() {
  const { number } = useParams<{ number: string }>()
  const navigate = useNavigate()
  const { isAuthed } = useAuth()
  const { viewerKey, isLoading: authLoading, sessionError, retrySession } = useViewerReadScope()
  const { data: order, loading, error, retry } = useReadResource(
    isAuthed && viewerKey !== null && number ? number : null,
    signal => fetchApi<OrderDetail>(`/api/v1/orders/${encodeURIComponent(number!)}`, { signal }),
    undefined,
    viewerKey,
  )
  useEffect(() => {
    if (!authLoading && !sessionError && !isAuthed) navigate('/auth?next=/orders')
  }, [authLoading, sessionError, isAuthed, navigate])

  if (sessionError) return <PageReadError error={sessionError} retry={retrySession} />
  if (authLoading || !isAuthed || (loading && !order)) return <OrderSkeleton number={number} />
  const notFound = error?.status === 404 && error.code === 'ORDER_NOT_FOUND'
  if (error && !notFound && (!order || error.status === 401 || error.status === 403)) return <PageReadError error={error} retry={retry} />

  if (notFound) {
    return (
      <div className="container-app py-12 md:py-20">
        <div className="max-w-sm mx-auto text-center">
          <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mx-auto mb-4">
            <IconSearch className="w-6 h-6 text-muted-foreground" />
          </div>
          <h1 className="text-h3 md:text-h2 font-heading font-bold text-foreground mb-2">
            Заказ не найден
          </h1>
          <p className="text-body text-muted-foreground mb-8">
            Проверьте номер заказа
          </p>
          <a
            href="/orders"
            className="inline-block px-6 py-3 bg-primary text-primary-foreground font-bold rounded-pill hover:bg-primary/90 transition-colors min-h-11"
          >
            Мои заказы
          </a>
        </div>
      </div>
    )
  }

  if (!order) {
    return null
  }

  return (
    <div aria-busy={loading}>
      <OrderView order={order} />
      <div className="container-app pb-12">
        {order.payment && order.payment.paymentStatus !== 'paid' && order.status !== 'cancelled' &&
          <PaymentPanel key={order.number} number={order.number} availability={order.payment.status} />}
        {error && <LoadError error={error} retry={retry} />}
        <div className="flex justify-center">
          <a
            href="/orders"
            data-order-back
            className="px-4 py-3 bg-muted text-foreground font-bold rounded-pill hover:bg-muted/80 transition-colors min-h-11"
          >
            Назад к заказам
          </a>
        </div>
      </div>
    </div>
  )
}
