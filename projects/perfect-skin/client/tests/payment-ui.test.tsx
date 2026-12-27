import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { it, expect, vi } from 'vitest'
vi.mock('../src/lib/api', () => ({ fetchApi: vi.fn() }))
import { PaymentPanel } from '../src/components/checkout/PaymentPanel'
import { parsePaymentView, requestTestPayment } from '../src/lib/payment-api'

it('disabled checkout says unavailable and does not offer a payment link', () => {
  const html = renderToStaticMarkup(<PaymentPanel number="PS-000001" availability="disabled" />)
  expect(html).toContain('Тестовая оплата пока недоступна'); expect(html).not.toContain('<button'); expect(html).not.toContain('href=')
})
it('test checkout explicitly labels test mode and leaves success to provider verification', () => {
  const html = renderToStaticMarkup(<PaymentPanel number="PS-000001" availability="test_available" />)
  expect(html).toContain('Тестовая оплата ЮKassa'); expect(html).toContain('без реальных денег')
  expect(html).toContain('Начать тестовую оплату'); expect(html).not.toContain('Оплата подтверждена')
})
it('client rejects live/malformed responses and untrusted redirect URLs', () => {
  for (const response of [{ status: 'pending', test: false, confirmationUrl: 'https://yoomoney.ru/fixture' },
    { status: ['succeeded'], test: true, confirmationUrl: null },
    { status: 'pending', test: true, confirmationUrl: 'javascript:alert(1)' },
    { status: 'pending', test: true, confirmationUrl: 'https://evil.example' },
    { status: 'succeeded', test: true, confirmationUrl: 'https://yoomoney.ru/fixture' }])
    expect(() => parsePaymentView(response)).toThrow()
  expect(parsePaymentView({ status: 'succeeded', test: true, confirmationUrl: null }).status).toBe('succeeded')
})
it('checkout payment request uses the actual scoped endpoint and validates response', async () => {
  const send = vi.fn(async () => ({ status: 'pending', test: true, confirmationUrl: 'https://yoomoney.ru/fixture' }))
  expect(await requestTestPayment('PS-000001', send)).toMatchObject({ status: 'pending' })
  expect(send).toHaveBeenCalledWith('/api/v1/orders/PS-000001/payment', { method: 'POST' })
})
