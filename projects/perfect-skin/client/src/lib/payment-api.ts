import { fetchApi } from './api'

export type PaymentAvailability = 'disabled' | 'test_available'
export type PaymentView = { status: 'pending' | 'waiting_for_capture' | 'succeeded' | 'canceled'; test: true; confirmationUrl: string | null }

export function parsePaymentView(raw: unknown): PaymentView {
  if (!raw || typeof raw !== 'object') throw Error('Некорректный ответ тестовой оплаты')
  const p = raw as Record<string, unknown>
  if (p.test !== true || typeof p.status !== 'string' || !['pending', 'waiting_for_capture', 'succeeded', 'canceled'].includes(p.status))
    throw Error('Тестовая оплата не прошла проверку')
  if (p.confirmationUrl !== null) {
    if (p.status !== 'pending' || typeof p.confirmationUrl !== 'string') throw Error('Некорректная ссылка оплаты')
    const url = new URL(p.confirmationUrl)
    if (url.protocol !== 'https:' || url.username || url.password || !['yoomoney.ru', 'yookassa.ru'].includes(url.hostname))
      throw Error('Некорректная ссылка оплаты')
  } else if (p.status === 'pending') throw Error('Нет ссылки тестовой оплаты')
  return p as PaymentView
}

export async function requestTestPayment(number: string,
  send: (path: string, options: RequestInit) => Promise<unknown> = fetchApi): Promise<PaymentView> {
  if (!/^PS-\d{6}$/.test(number)) throw Error('Неверный номер заказа')
  return parsePaymentView(await send(`/api/v1/orders/${encodeURIComponent(number)}/payment`, { method: 'POST' }))
}
