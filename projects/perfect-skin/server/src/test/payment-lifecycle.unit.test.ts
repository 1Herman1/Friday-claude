import { it, expect, vi } from 'vitest'
const onOrderPaid = vi.hoisted(() => vi.fn(async () => {}))
vi.mock('../services/bonus.service.js', () => ({ bonusService: { onOrderPaid } }))
import { markOrderPaid } from '../services/order-lifecycle.service.js'
import type { Prisma } from '../lib/db.js'

it('actual paid lifecycle delegates once on successful transition and skips duplicate effects', async () => {
  const updateMany = vi.fn().mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 })
  const tx = { order: { updateMany } } as unknown as Prisma.TransactionClient
  const input = { orderId: 'fixture-order', now: new Date() }
  expect(await markOrderPaid(tx, input)).toBe(true)
  expect(await markOrderPaid(tx, input)).toBe(false)
  expect(onOrderPaid).toHaveBeenCalledTimes(1)
  expect(updateMany).toHaveBeenCalledWith({ where: { id: input.orderId, paymentStatus: { not: 'paid' } },
    data: { paymentStatus: 'paid', paidAt: input.now } })
})
it('actual lifecycle propagates bonus failure for outer transaction rollback', async () => {
  const tx = { order: { updateMany: vi.fn(async () => ({ count: 1 })) } } as unknown as Prisma.TransactionClient
  onOrderPaid.mockRejectedValueOnce(Error('bonus delegate failure'))
  await expect(markOrderPaid(tx, { orderId: 'fixture-order', now: new Date() })).rejects.toThrow('bonus delegate failure')
})
