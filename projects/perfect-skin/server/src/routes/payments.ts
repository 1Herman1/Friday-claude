import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { ApiError } from '../lib/errors.js'
import type { PaymentService, PaymentIdentity } from '../services/payment/payment.service.js'

const numberSchema = z.string().regex(/^PS-\d{6}$/)
const callbackSchema = z.object({ type: z.literal('notification'),
  event: z.enum(['payment.succeeded', 'payment.canceled', 'payment.waiting_for_capture']),
  object: z.object({ id: z.string().regex(/^[A-Za-z0-9-]{1,64}$/) }),
})

export function registerPaymentRoutes(app: FastifyInstance, service: Pick<PaymentService, 'start' | 'webhook'>) {
  app.post<{ Params: { number: string } }>('/api/v1/orders/:number/payment', {
    preHandler: app.authenticateOptional,
    config: { rateLimit: { max: 20, timeWindow: '15 minutes' } },
  }, async (request, reply) => {
    reply.header('Cache-Control', 'no-store')
    const number = numberSchema.safeParse(request.params.number)
    if (!number.success) throw new ApiError(400, 'VALIDATION_ERROR', 'Неверный номер заказа')
    let identity: PaymentIdentity = {}
    if (request.user?.id) identity = { userId: request.user.id }
    else if (request.cookies.ps_sid) {
      const signed = request.unsignCookie(request.cookies.ps_sid)
      if (signed.valid && signed.value) identity = { sessionId: signed.value }
    }
    return service.start(number.data, identity)
  })

  app.post('/api/v1/payments/yookassa/webhook', {
    bodyLimit: 16384, config: { rateLimit: { max: 120, timeWindow: '1 minute' } },
  }, async (request, reply) => {
    reply.header('Cache-Control', 'no-store')
    const hint = callbackSchema.safeParse(request.body)
    if (!hint.success) throw new ApiError(400, 'VALIDATION_ERROR', 'Некорректное уведомление')
    // Neither callback status, amount, paid flag nor source IP is payment evidence.
    await service.webhook(hint.data.object.id)
    return { received: true }
  })
}
