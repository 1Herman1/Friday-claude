import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { TrackFormLayout, TrackFormField, trackInputClass, trackButtonClass } from '@/components/loading/TrackFormLayout'
import { fetchApi, ApiError } from '@/lib/api'
import { IconPackage } from '@/components/icons'
import { OrderView, type OrderDetail } from '@/components/orders/OrderView'

export function TrackOrderPage() {
  const [searchParams] = useSearchParams()
  const isDemoMode = import.meta.env.VITE_API_MODE === 'snapshot'

  const [number, setNumber] = useState(() => {
    const param = searchParams.get('number')
    return param ? param.toUpperCase() : ''
  })
  const [email, setEmail] = useState(() => searchParams.get('email') || '')
  const [order, setOrder] = useState<OrderDetail | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // Нормализация номера заказа
  const normalizeOrderNumber = (value: string): string => {
    const trimmed = value.trim().toUpperCase()
    // Если это только цифры, добавляем префикс PS-
    if (/^\d+$/.test(trimmed)) {
      return `PS-${trimmed}`
    }
    return trimmed
  }

  const handleNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const normalized = normalizeOrderNumber(e.target.value)
    setNumber(normalized)
  }

  const handleEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setEmail(e.target.value)
    setError('')
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    if (!number.trim()) {
      setError('Заполните номер заказа')
      return
    }
    if (!email.trim()) {
      setError('Заполните email')
      return
    }

    setLoading(true)

    try {
      const result = await fetchApi<OrderDetail>(
        `/api/v1/orders/track?number=${encodeURIComponent(number)}&email=${encodeURIComponent(email)}`
      )
      setOrder(result)
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'ORDER_NOT_FOUND') {
          setError('Заказ не найден. Проверьте номер и email')
        } else if (err.code === 'VALIDATION_ERROR') {
          setError('Проверьте формат номера (PS-000123) и email')
        } else if (err.code === 'RATE_LIMITED') {
          setError('Слишком много попыток — подождите немного')
        } else {
          setError(err.message || 'Ошибка при проверке заказа')
        }
      } else {
        setError('Нет соединения с сервером')
      }
    } finally {
      setLoading(false)
    }
  }

  const handleReset = () => {
    setNumber('')
    setEmail('')
    setOrder(null)
    setError('')
  }

  // Демо-режим
  if (isDemoMode) {
    return (
      <div className="container-app py-12 md:py-20">
        <div className="max-w-md mx-auto text-center">
          <div className="bg-accent border border-accent rounded-block p-6">
            <div className="flex items-start gap-4">
              <IconPackage className="w-6 h-6 text-foreground flex-shrink-0 mt-1" />
              <div className="flex-1 text-left">
                <h3 className="font-heading font-semibold text-foreground mb-1">
                  Проверка заказа заработает после запуска магазина
                </h3>
                <p className="text-sm text-foreground">
                  Сейчас магазин в режиме демонстрации
                </p>
              </div>
            </div>
            <a
              href="/catalog"
              className="inline-block mt-4 px-6 py-3 bg-primary text-primary-foreground font-bold rounded-pill hover:bg-primary/90 transition-colors min-h-11"
            >
              В каталог
            </a>
          </div>
        </div>
      </div>
    )
  }

  // Успех: показываем заказ
  if (order) {
    return (
      <div>
        <OrderView order={order} />
        <div className="container-app pb-12">
          <div className="flex justify-center">
            <button
              onClick={handleReset}
              className="px-6 py-3 bg-muted text-foreground font-bold rounded-pill hover:bg-muted/80 transition-colors min-h-11"
            >
              Проверить другой заказ
            </button>
          </div>
        </div>
      </div>
    )
  }

  // Форма
  return (
    <TrackFormLayout>
      <form onSubmit={handleSubmit} className="space-y-4" aria-busy={loading}>
        <TrackFormField kind="number">
          <input
            id="order-number"
            type="text"
            value={number}
            onChange={handleNumberChange}
            placeholder="PS-000123"
            className={trackInputClass}
          />
        </TrackFormField>
        <TrackFormField kind="email">
          <input
            id="email"
            type="email"
            inputMode="email"
            value={email}
            onChange={handleEmailChange}
            placeholder="your@email.com"
            className={trackInputClass}
          />
        </TrackFormField>
        {error && (
          <div className="bg-destructive/10 border border-destructive rounded-block p-4" role="alert">
            <p className="text-sm text-destructive font-semibold">{error}</p>
          </div>
        )}
        <button type="submit" disabled={loading} className={trackButtonClass}>
          {loading ? 'Проверяем…' : 'Проверить'}
        </button>
      </form>
    </TrackFormLayout>
  )
}
