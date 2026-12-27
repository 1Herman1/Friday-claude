import type { Prisma, PrismaClient } from '../../lib/db.js'
import { ApiError } from '../../lib/errors.js'
import { markOrderPaid } from '../order-lifecycle.service.js'
import type { Attempt, PaymentOrder, PaymentStore, PaymentTx } from './payment.service.js'

type Reader = Pick<Prisma.TransactionClient, 'order' | '$queryRaw'>

async function findOrder(db: Reader, number: string): Promise<PaymentOrder | null> {
  const order = await db.order.findUnique({ where: { number }, select: {
    id: true, number: true, userId: true, total: true, status: true, paymentStatus: true,
  } })
  if (!order) return null
  const contexts = await db.$queryRaw<{ guestHash: string }[]>`
    SELECT "guestHash" FROM payment_checkout_contexts WHERE "orderId" = ${order.id}`
  return { ...order, guestHash: contexts[0]?.guestHash ?? null }
}

export class PrismaPaymentStore implements PaymentStore {
  constructor(private db: PrismaClient) {}

  find(number: string) { return findOrder(this.db, number) }

  async findProvider(id: string): Promise<string | null> {
    const rows = await this.db.$queryRaw<{ number: string }[]>`
      SELECT o.number FROM payment_attempts a JOIN orders o ON o.id = a."orderId" WHERE a."providerId" = ${id}`
    return rows[0]?.number ?? null
  }

  async prepare(order: PaymentOrder, a: Attempt): Promise<Attempt> {
    // Autocommitted BEFORE transport: even rollback/timeout after provider creation retains the same key and payload.
    await this.db.$queryRaw`
      INSERT INTO payment_attempts ("orderId", key, "startedAt", amount, "shopId", "returnUrl", status)
      VALUES (${order.id}, ${a.key}, (${a.startedAt}::timestamptz AT TIME ZONE 'UTC'), ${a.amount}, ${a.shopId}, ${a.returnUrl}, 'unknown')
      ON CONFLICT ("orderId") DO NOTHING RETURNING key`
    const rows = await this.db.$queryRaw<Attempt[]>`SELECT * FROM payment_attempts WHERE "orderId" = ${order.id}`
    if (!rows[0]) throw new ApiError(409, 'PAYMENT_ATTEMPT_MISSING', 'Попытка оплаты не сохранена')
    return rows[0]
  }

  async locked<T>(number: string, action: (tx: PaymentTx) => Promise<T>): Promise<T> {
    const completed = await this.db.$transaction(async tx => {
      // Same order row lock serializes callbacks, starts and existing admin lifecycle changes.
      await tx.$queryRaw`SELECT id FROM orders WHERE number = ${number} FOR UPDATE`
      const order = await findOrder(tx, number)
      if (!order) throw new ApiError(404, 'ORDER_NOT_FOUND', 'Заказ не найден')
      const rows = await tx.$queryRaw<Attempt[]>`SELECT * FROM payment_attempts WHERE "orderId" = ${order.id}`
      let expected = rows[0] ?? null
      let wrote = false
      let paid = false
      const value = await action({ order, attempt: expected,
        paid: async () => {
          await markOrderPaid(tx, { orderId: order.id, now: new Date() })
          paid = true; wrote = true
        },
        save: async a => {
          const count = await tx.$executeRaw`
            UPDATE payment_attempts SET "providerId" = ${a.providerId}, status = ${a.status}
            WHERE "orderId" = ${order.id} AND key = ${a.key}`
          if (count !== 1) throw new ApiError(409, 'PAYMENT_ATTEMPT_CONFLICT', 'Попытка оплаты уже изменена')
          await tx.order.update({ where: { id: order.id }, data: { paymentId: a.providerId } })
          expected = { ...a }; wrote = true
        },
      })
      return { value, order, expected, paid, wrote }
    }, { timeout: 15000, maxWait: 15000 })
    if (!completed.wrote) return completed.value
    // Callback resolution alone is not proof of COMMIT. Read one committed snapshot
    // outside the transaction; ambiguity (including concurrent cancellation) is read-only reconciliation.
    const reconciliation = () => new ApiError(409, 'PAYMENT_RECONCILIATION_REQUIRED', 'Требуется ручная сверка тестовой оплаты')
    type Committed = Attempt & { paymentId: string | null; orderStatus: string;
      orderPaymentStatus: string; paidAt: Date | null }
    let rows: Committed[]
    try {
      rows = await this.db.$queryRaw<Committed[]>`
        SELECT a.*, o."paymentId", o.status AS "orderStatus", o."paymentStatus" AS "orderPaymentStatus", o."paidAt"
        FROM payment_attempts a JOIN orders o ON o.id = a."orderId" WHERE o.id = ${completed.order.id}`
    } catch { throw reconciliation() }
    const actual = rows[0], expected = completed.expected
    if (rows.length !== 1 || !actual || !expected || actual.orderStatus === 'cancelled' ||
      actual.orderPaymentStatus !== (completed.paid ? 'paid' : completed.order.paymentStatus) ||
      (completed.paid && !actual.paidAt) || actual.paymentId !== expected.providerId ||
      actual.orderId !== expected.orderId || actual.key !== expected.key ||
      actual.startedAt.getTime() !== expected.startedAt.getTime() || actual.amount !== expected.amount ||
      actual.shopId !== expected.shopId || actual.returnUrl !== expected.returnUrl ||
      actual.providerId !== expected.providerId || actual.status !== expected.status) throw reconciliation()
    return completed.value
  }
}
