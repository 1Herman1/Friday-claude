import type { CreatePayment, PaymentConfig, PaymentTransport } from './payment.service.js'

export class YooKassaTransport implements PaymentTransport {
  constructor(private config: PaymentConfig, private fetcher: typeof fetch = fetch) {}

  create(body: CreatePayment, key: string): Promise<unknown> {
    return this.request('payments', { method: 'POST', body: JSON.stringify(body),
      headers: { 'Idempotence-Key': key } })
  }

  get(id: string): Promise<unknown> {
    if (!/^[A-Za-z0-9-]{1,64}$/.test(id)) return Promise.reject(Error('Некорректный ID оплаты'))
    return this.request(`payments/${id}`, { method: 'GET' })
  }

  private async request(path: string, init: RequestInit): Promise<unknown> {
    try {
      const response = await this.fetcher(`https://api.yookassa.ru/v3/${path}`, { ...init,
        redirect: 'error', signal: AbortSignal.timeout(10000), headers: {
          'Content-Type': 'application/json',
          Authorization: `Basic ${Buffer.from(`${this.config.shopId}:${this.config.secretKey}`).toString('base64')}`,
          ...init.headers,
        } })
      if (!response.ok) throw Error()
      return await response.json()
    } catch { throw Error('Тестовый провайдер недоступен') }
  }
}
