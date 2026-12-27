import type { OrderConfirmationEmailState } from '@ps/shared'
import { z } from 'zod'
import { createMailSender } from './index.js'

/** One attempt after createOrder returns. No retries or durable delivery guarantee. */
export async function sendOrderConfirmation(order: {
  number: string
  recipient: { email?: string | null }
}): Promise<OrderConfirmationEmailState> {
  if (process.env.PS_ORDER_CONFIRMATION_EMAIL !== 'on') return 'disabled'
  if (!order.recipient.email) return 'unavailable'

  try {
    // order_number_seq START 1 uses PostgreSQL's ascending bigint defaults.
    // padStart(6) adds zeros only below six digits; it never truncates.
    const numberMatch = /^PS-([0-9]{6}|[1-9][0-9]{6,18})$/.exec(order.number)
    if (!numberMatch || numberMatch[0] !== order.number
      || BigInt(numberMatch[1]) < 1n || BigInt(numberMatch[1]) > (1n << 63n) - 1n
      || !z.string().email().safeParse(order.recipient.email).success) {
      return 'failed'
    }
    const result = await createMailSender().sendPlain(
      order.recipient.email,
      `Заказ ${order.number} принят`,
      `Ваш заказ ${order.number} принят.\nPerfect Skin`,
    )
    return result === 'smtp_accepted' || result === 'preview' ? result : 'failed'
  } catch {
    // Provider errors can contain credentials and recipient data; only expose the state.
    return 'failed'
  }
}
