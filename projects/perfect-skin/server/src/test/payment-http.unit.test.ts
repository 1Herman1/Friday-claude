import { it, expect, vi } from 'vitest'
import { YooKassaTransport } from '../services/payment/transport.js'
import type { CreatePayment } from '../services/payment/payment.service.js'

const config = { shopId: '123', secretKey: 'fixture-only', returnBase: 'https://shop.example' }
const body: CreatePayment = { amount: { value: '1.00', currency: 'RUB' }, capture: true,
  confirmation: { type: 'redirect', return_url: 'https://shop.example/checkout' }, metadata: { order_id: 'o', attempt_key: 'k' } }
it('uses documented Basic auth, stable idempotence and fixed official endpoints via fake fetch', async () => {
  const fakeFetch = vi.fn(async (_input: string | URL | Request, _init?: RequestInit) => new Response('{"test":true}', { status: 200 }))
  const client = new YooKassaTransport(config, fakeFetch)
  await client.create(body, 'stable-key'); await client.get('payment-1')
  expect(fakeFetch.mock.calls[0]).toEqual(['https://api.yookassa.ru/v3/payments', expect.objectContaining({ method: 'POST',
    redirect: 'error', body: JSON.stringify(body), headers: expect.objectContaining({ Authorization: `Basic ${Buffer.from('123:fixture-only').toString('base64')}`, 'Idempotence-Key': 'stable-key' }) })])
  expect(fakeFetch.mock.calls[1][0]).toBe('https://api.yookassa.ru/v3/payments/payment-1')
})
it('does not echo provider response, credentials, or raw fetch errors', async () => {
  for (const fakeFetch of [vi.fn(async () => new Response('fixture-only', { status: 401 })),
    vi.fn(async () => { throw Error('fixture-only') }), vi.fn(async () => new Response('invalid json'))]) {
    await expect(new YooKassaTransport(config, fakeFetch).create(body, 'k')).rejects.toThrow('Тестовый провайдер недоступен')
  }
})
it('rejects unsafe IDs without a request', async () => {
  const fakeFetch = vi.fn()
  await expect(new YooKassaTransport(config, fakeFetch).get('../refunds')).rejects.toThrow()
  expect(fakeFetch).not.toHaveBeenCalled()
})
