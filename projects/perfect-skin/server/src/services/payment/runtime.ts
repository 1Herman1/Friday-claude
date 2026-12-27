import { db } from '../../lib/db.js'
import { PaymentService, paymentConfig } from './payment.service.js'
import { PrismaPaymentStore } from './store.js'
import { YooKassaTransport } from './transport.js'

const config = paymentConfig(process.env)
export const paymentService = new PaymentService(config, new PrismaPaymentStore(db), config ? new YooKassaTransport(config) : {
  async create() { throw Error('PAYMENT_DISABLED') }, async get() { throw Error('PAYMENT_DISABLED') },
})
