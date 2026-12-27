import { z } from 'zod'
import { db, type Prisma, $Enums } from '../lib/db.js'
import { ApiError } from '../lib/errors.js'
import type * as PsShared from '@ps/shared'
import * as psSharedNs from '@ps/shared'
import { toCalcMethod } from '../lib/delivery.js'
import { isWholesaleViewer, resolvePrice, type PriceViewer } from '../lib/pricing.js'
import { deliveryQuote, type ResolvedDelivery } from './cdek/quote.service.js'
import { bonusService } from './bonus.service.js'
import { loyaltySettingsService } from './loyalty-settings.service.js'
import type { CdekPoint } from './cdek/client.js'
import type { FastifyBaseLogger } from 'fastify'
import crypto from 'crypto'
import { PaymentService, paymentConfig } from './payment/payment.service.js'

// CJS-пакет: vitest кладёт экспорты в namespace, tsx — в default. Берём оба.
const shared = ((psSharedNs as { default?: typeof PsShared }).default ?? psSharedNs) as typeof PsShared
const { calcOrderTotals } = shared

type PrismaDeliveryMethod = $Enums.DeliveryMethod

export type OrderBonusView = {
  spent: number
  discount: number
  accrualPlanned: number
  accrualStatus: 'none' | 'pending' | 'accrued' | 'cancelled'
} | null

export function toBonusView(order: {
  status: $Enums.OrderStatus
  bonusSpent: number
  bonusDiscount: number
  bonusAccrualPlanned: number
  bonusAccruedAt: Date | null
}): OrderBonusView {
  if (order.bonusSpent === 0 && order.bonusAccrualPlanned === 0) return null
  const accrualStatus =
    order.bonusAccrualPlanned === 0
      ? 'none'
      : order.status === 'cancelled'
        ? 'cancelled'
        : order.bonusAccruedAt
          ? 'accrued'
          : 'pending'
  return {
    spent: order.bonusSpent,
    discount: order.bonusDiscount,
    accrualPlanned: order.bonusAccrualPlanned,
    accrualStatus,
  }
}

const pointSnapshotSchema = z.object({
  code: z.string(),
  type: z.string(),
  name: z.string(),
  address: z.string(),
  workTime: z.string().nullable(),
})
const quoteSnapshotSchema = z.object({
  periodMin: z.number().int().nullable().optional(),
  periodMax: z.number().int().nullable().optional(),
})

interface DeliveryView {
  trackNumber: string | null
  trackUrl: string | null
  carrierStatus: string | null
  carrierStatusAt: Date | null
  point: { code: string; type: string; name: string; address: string; workTime: string | null } | null
  periodMin: number | null
  periodMax: number | null
}

function toDeliveryView(order: OrderWithRelations): DeliveryView {
  const point = pointSnapshotSchema.safeParse(order.deliveryPoint)
  const quote = quoteSnapshotSchema.safeParse(order.deliveryQuote)
  return {
    trackNumber: order.deliveryTrackNumber,
    trackUrl: order.cdekNumber
      ? `https://www.cdek.ru/ru/tracking?order_id=${encodeURIComponent(order.cdekNumber)}`
      : null,
    carrierStatus: order.cdekStatusName,
    carrierStatusAt: order.cdekStatusAt,
    point: point.success ? point.data : null,
    periodMin: quote.success ? (quote.data.periodMin ?? null) : null,
    periodMax: quote.success ? (quote.data.periodMax ?? null) : null,
  }
}

function toPointSnapshot(point: CdekPoint): Prisma.InputJsonObject {
  return {
    code: point.code,
    type: point.type,
    name: point.name,
    address: point.address,
    city: point.city,
    cityCode: point.cityCode,
    workTime: point.workTime,
  }
}

// Заказ привязывается к пользователю (Order.userId обязателен).
// Для вошедшего пользователя: customerId = user.id, cart найти по user.id
// Для гостя: customerId = найденный/созданный по email пользователь, cart найти по sessionId
type OrderOwner = {
  customerId: string
  cart: { userId: string } | { sessionId: string }
}

type OrderWithRelations = Prisma.OrderGetPayload<{
  include: {
    items: { include: { product: { select: { slug: true; images: true } } } }
    redemption: { include: { promoCode: { select: { code: true; percent: true } } } }
  }
}>

export class OrderService {
  /**
   * Create order from cart. Atomically:
   * 1. Get cart and items
   * 2. Verify all items are still active
   * 3. Conditional stock deduction
   * 4. Validate and increment promo
   * 5. Calculate totals
   * 6. Verify expectedTotal matches
   * 7. Generate order number
   * 8. Create Order and OrderItems
   * 9. Create PromoCodeRedemption if promo applied
   * 10. Clear cart
   */
  async createOrder(
    owner: OrderOwner,
    payload: {
      deliveryMethod: PrismaDeliveryMethod
      cdekPvzCode?: string | null
      cdekCityCode?: number | null
      address?: any | null
      recipient: { name: string; phone: string; email?: string | null }
      promoCode?: string | null
      comment?: string | null
      expectedTotal: number
      bonusSpend?: number
    },
    viewer: PriceViewer = null,
    log: Pick<FastifyBaseLogger, 'warn'>
  ) {
    // Find cart by owner (either user or session)
    const cart = await db.cart.findUnique({
      where: 'userId' in owner.cart
        ? { userId: owner.cart.userId }
        : { sessionId: owner.cart.sessionId },
      include: {
        items: {
          include: {
            productVariant: { include: { product: { include: { brand: true } } } },
          },
        },
      },
    })

    if (!cart || cart.items.length === 0) {
      throw new ApiError(409, 'CART_EMPTY', 'Корзина пуста')
    }

    // Filter out unavailable items for calculation
    const availableItems = cart.items.filter((item) => {
      const v = item.productVariant
      const resolvedPrice = resolvePrice({ retailPrice: v.retailPrice, wholesalePrice: v.wholesalePrice }, viewer)
      return (
        v.isActive &&
        !v.deletedAt &&
        v.product.isActive &&
        !v.product.deletedAt &&
        resolvedPrice > 0
      )
    })

    // Check for unavailable items and professional items restrictions
    for (const item of cart.items) {
      const v = item.productVariant
      if (!v.isActive || v.deletedAt || !v.product.isActive || v.product.deletedAt) {
        throw new ApiError(409, 'ITEM_UNAVAILABLE', 'Товар недоступен', {
          itemId: item.id,
          productName: v.product.name,
        })
      }

      // Check if professional product is accessible
      if (v.product.isProfessional && !isWholesaleViewer(viewer)) {
        throw new ApiError(409, 'ITEM_UNAVAILABLE', 'Товар доступен только специалистам', {
          itemId: item.id,
          productName: v.product.name,
        })
      }

      // Check if professional variant is accessible
      if (v.isProfessional && !isWholesaleViewer(viewer)) {
        throw new ApiError(409, 'ITEM_UNAVAILABLE', 'Фасовка доступна только для специалистов', {
          itemId: item.id,
          productName: v.product.name,
        })
      }
    }

    // Запретить промокод для оптовых покупателей
    if (isWholesaleViewer(viewer) && payload.promoCode) {
      throw new ApiError(409, 'PROMO_NOT_FOR_WHOLESALE', 'Промокод не применяется к оптовым ценам')
    }

    // Quick calculation of subtotal to pass to promo validation
    const subtotal = availableItems.reduce(
      (sum, item) => {
        const resolvedPrice = resolvePrice({ retailPrice: item.productVariant.retailPrice, wholesalePrice: item.productVariant.wholesalePrice }, viewer)
        return sum + resolvedPrice * item.quantity
      },
      0
    )

    // Validate promo if provided
    let promoData = null
    if (payload.promoCode) {
      const now = new Date()
      const upperCode = payload.promoCode.trim().toUpperCase()

      const promoCheck = await db.promoCode.findFirst({
        where: {
          code: upperCode,
          isActive: true,
          deletedAt: null,
        },
      })

      if (!promoCheck) {
        throw new ApiError(404, 'PROMO_NOT_FOUND', 'Промокод не найден')
      }

      if (promoCheck.startsAt && promoCheck.startsAt > now) {
        throw new ApiError(404, 'PROMO_NOT_FOUND', 'Промокод не найден')
      }

      if (promoCheck.expiresAt && promoCheck.expiresAt < now) {
        throw new ApiError(404, 'PROMO_NOT_FOUND', 'Промокод не найден')
      }

      if (promoCheck.maxRedemptions !== null && promoCheck.usedCount >= promoCheck.maxRedemptions) {
        throw new ApiError(404, 'PROMO_NOT_FOUND', 'Промокод не найден')
      }

      if (promoCheck.minOrderAmount !== null && subtotal < promoCheck.minOrderAmount) {
        throw new ApiError(409, 'PROMO_MIN_AMOUNT', 'Сумма заказа меньше минимальной', {
          minOrderAmount: promoCheck.minOrderAmount,
        })
      }

      promoData = {
        id: promoCheck.id,
        code: promoCheck.code,
        percent: promoCheck.percent,
        perUserLimit: promoCheck.perUserLimit,
      }
    }

    // Сеть СДЭК — только здесь, до транзакции: блокировки остатков на сетевом запросе не держим.
    const calcItems = availableItems.map((item) => ({
      price: resolvePrice({ retailPrice: item.productVariant.retailPrice, wholesalePrice: item.productVariant.wholesalePrice }, viewer),
      quantity: item.quantity,
      isProfessional: item.productVariant.product.isProfessional || item.productVariant.isProfessional,
    }))
    const priceList = isWholesaleViewer(viewer) ? 'professional' : 'retail'
    const promo = promoData ? { code: promoData.code, percent: promoData.percent } : null
    const deliveryMethod = toCalcMethod(payload.deliveryMethod)
    const preview = calcOrderTotals({ items: calcItems, priceList, promo, deliveryMethod })
    const settings = await loyaltySettingsService.get()
    const delivery: ResolvedDelivery = await deliveryQuote(log).resolveForOrder({
      method: payload.deliveryMethod,
      cityCode: payload.cdekCityCode ?? null,
      pvzCode: payload.cdekPvzCode ?? null,
      items: availableItems.map((item) => ({
        weightGrams: item.productVariant.weightGrams,
        quantity: item.quantity,
      })),
      goodsAfterDiscount: preview.subtotal - preview.promoDiscount,
    })

    // Execute order creation in transaction
    const order = await db.$transaction(async (tx) => {
      // Step 1.5: Mark consent when order is placed (if not already marked)
      await tx.user.updateMany({
        where: {
          id: owner.customerId,
          acceptedTermsAt: null
        },
        data: {
          acceptedTermsAt: new Date()
        },
      })

      // Step 3: Conditional stock deduction with race condition protection.
      // Порядок обхода фиксируем по productVariantId: два параллельных заказа
      // с пересекающимися позициями иначе берут row-lock в разном порядке —
      // классический deadlock Postgres.
      const orderedItems = [...availableItems].sort((a, b) =>
        a.productVariantId.localeCompare(b.productVariantId)
      )
      for (const item of orderedItems) {
        const deducted = await tx.productVariant.updateMany({
          where: {
            id: item.productVariantId,
            stock: { gte: item.quantity },
          },
          data: {
            stock: { decrement: item.quantity },
          },
        })

        if (deducted.count === 0) {
          throw new ApiError(409, 'OUT_OF_STOCK', 'Недостаточно товара на складе', {
            itemId: item.id,
            productName: item.productVariant.product.name,
            available: item.productVariant.stock,
          })
        }
      }

      // Step 4: Validate and increment promo inside transaction
      if (promoData) {
        const promoCheck = await tx.promoCode.findUnique({
          where: { id: promoData.id },
          select: { perUserLimit: true, maxRedemptions: true },
        })

        if (!promoCheck) {
          throw new ApiError(409, 'PROMO_EXHAUSTED', 'Лимит применений промокода исчерпан')
        }

        // Per-user limit ("once per customer"): without this check one
        // customer redeems the discount an unlimited number of times.
        if (promoCheck.perUserLimit) {
          const perUserKey = crypto
            .createHmac('sha256', process.env.PS_PROMO_HMAC_SECRET || 'dev-secret')
            .update(owner.customerId)
            .digest('hex')
          const used = await tx.promoCodeRedemption.count({
            where: { promoCodeId: promoData.id, perUserKey },
          })
          if (used > 0) {
            throw new ApiError(409, 'PROMO_EXHAUSTED', 'Вы уже использовали этот промокод')
          }
        }

        // Условный UPDATE: проверка лимита и увеличение счётчика — одна атомарная операция, гонки нет
        const claimed = await tx.promoCode.updateMany({
          where: {
            id: promoData.id,
            OR: [{ maxRedemptions: null }, { usedCount: { lt: promoCheck.maxRedemptions ?? 0 } }],
          },
          data: { usedCount: { increment: 1 } },
        })
        if (claimed.count === 0) {
          throw new ApiError(409, 'PROMO_EXHAUSTED', 'Лимит применений промокода исчерпан')
        }
      }

      // Step 5: Plan bonuses under the account lock (after stock and promo locks)
      const now = new Date()
      const bonusPlan = await bonusService.planOrderBonus(tx, {
        userId: owner.customerId,
        viewer,
        requestedPoints: payload.bonusSpend ?? 0,
        hasPromo: promoData !== null,
        subtotal: preview.subtotal,
        promoDiscount: preview.promoDiscount,
        items: calcItems,
        settings,
        now,
      })

      // Step 6: Calculate totals using calcOrderTotals (порог доставки считается до бонусов)
      const totals = calcOrderTotals({
        items: calcItems,
        priceList,
        promo,
        deliveryMethod,
        deliveryPaidCost: delivery.paidCost,
        bonusDiscount: bonusPlan.spendDiscount,
      })

      // Step 7: Verify expectedTotal
      if (payload.expectedTotal !== totals.total) {
        throw new ApiError(409, 'TOTAL_MISMATCH', 'Сумма заказа изменилась', {
          subtotal: totals.subtotal,
          promoDiscount: totals.promoDiscount,
          deliveryCost: totals.deliveryCost,
          bonusDiscount: totals.bonusDiscount,
          total: totals.total,
        })
      }

      // Step 8: Generate order number from sequence
      const seqResult = await tx.$queryRaw`SELECT nextval('order_number_seq') as next_val`
      const nextNum = (seqResult as any[])[0].next_val
      const orderNumber = `PS-${String(nextNum).padStart(6, '0')}`

      // Step 9: Create Order and OrderItems
      const newOrder = await tx.order.create({
        data: {
          number: orderNumber,
          userId: owner.customerId,
          status: 'new',
          deliveryMethod: payload.deliveryMethod as PrismaDeliveryMethod,
          cdekPvzCode: payload.cdekPvzCode || null,
          cdekCityCode: delivery.cityCode,
          cdekTariffCode: delivery.tariffCode,
          deliveryPoint: delivery.point ? toPointSnapshot(delivery.point) : undefined,
          deliveryQuote: delivery.quote ?? undefined,
          deliveryAddress: payload.address || null,
          recipientName: payload.recipient.name,
          recipientPhone: payload.recipient.phone,
          recipientEmail: payload.recipient.email || null,
          subtotal: totals.subtotal,
          promoDiscount: totals.promoDiscount,
          bonusSpent: bonusPlan.spendPoints,
          bonusDiscount: totals.bonusDiscount,
          bonusAccrualPlanned: bonusPlan.accrualPlanned,
          deliveryCost: totals.deliveryCost,
          total: totals.total,
          comment: payload.comment || null,
          paymentStatus: 'pending',
          paymentId: null,
        },
        include: { items: true },
      })

      if ('sessionId' in owner.cart) {
        // Same transaction as order/cart/stock: only the session that actually checked out can pay as guest.
        await tx.$executeRaw`INSERT INTO payment_checkout_contexts ("orderId", "guestHash")
          VALUES (${newOrder.id}, ${PaymentService.guestHash(owner.cart.sessionId)})`
      }

      // Create OrderItems with snapshots
      for (const item of availableItems) {
        const resolvedPrice = resolvePrice({ retailPrice: item.productVariant.retailPrice, wholesalePrice: item.productVariant.wholesalePrice }, viewer)
        await tx.orderItem.create({
          data: {
            orderId: newOrder.id,
            productId: item.productId,
            productVariantId: item.productVariantId,
            productName: item.productVariant.product.name,
            brandName: item.productVariant.product.brand?.name || null,
            volumeLabel:
              item.productVariant.volumeLabel ??
              `${item.productVariant.volumeValue} ${{ ml: 'мл', g: 'г', pcs: 'шт' }[item.productVariant.volumeUnit] ?? ''}`,
            price: resolvedPrice,
            quantity: item.quantity,
          },
        })
      }

      // Step 10: Create PromoCodeRedemption if promo applied
      if (promoData) {
        const perUserKey = promoData.perUserLimit
          ? crypto
              .createHmac('sha256', process.env.PS_PROMO_HMAC_SECRET || 'dev-secret')
              .update(owner.customerId)
              .digest('hex')
          : null

        await tx.promoCodeRedemption.create({
          data: {
            orderId: newOrder.id,
            promoCodeId: promoData.id,
            userId: owner.customerId,
            discountAmount: totals.promoDiscount,
            orderSubtotal: totals.subtotal,
            perUserKey,
          },
        })
      }

      // Step 11: Spend bonuses (счёт уже заблокирован planOrderBonus), затем очистка корзины
      if (bonusPlan.spendPoints > 0) {
        if (!bonusPlan.accountId) throw new ApiError(409, 'BONUS_NOT_MEMBER', 'Вступите в Бьюти-клуб, чтобы списать бонусы')
        await bonusService.spendForOrder(tx, {
          accountId: bonusPlan.accountId,
          orderId: newOrder.id,
          points: bonusPlan.spendPoints,
          now,
        })
      }

      // Step 12: Clear cart
      await tx.cartItem.deleteMany({
        where: { cartId: cart!.id },
      })

      return newOrder
    })

    // Fetch full order with all relations
    const fullOrder = await db.order.findUnique({
      where: { id: order.id },
      include: {
        items: { include: { product: { select: { slug: true, images: true } } } },
        redemption: { include: { promoCode: { select: { code: true, percent: true } } } },
      },
    })

    return this.formatOrderResponse(fullOrder!)
  }

  /**
   * Format order for API response.
   */
  formatOrderResponse(order: OrderWithRelations): {
    id: string
    number: string
    status: string
    createdAt: Date
    deliveryMethod: PrismaDeliveryMethod
    cdekPvzCode: string | null
    deliveryAddress: unknown
    recipient: { name: string; phone: string; email: string | null }
    items: Array<{
      productName: string
      brandName: string | null
      volumeLabel: string | null
      price: number
      quantity: number
      lineTotal: number
      productSlug: string | null
      image: string | null
    }>
    subtotal: number
    promo: { code: string; percent: number; discount: number; subtotal: number } | null
    deliveryCost: number
    total: number
    comment: string | null
    delivery: DeliveryView
    bonus: OrderBonusView
    payment: {
      status: string
      provider: string
      confirmationUrl: null
      paymentStatus: string
    }
  } {
    const items = order.items.map((item) => ({
      productName: item.productName,
      brandName: item.brandName,
      volumeLabel: item.volumeLabel,
      price: Number(item.price),
      quantity: item.quantity,
      lineTotal: Number(item.price) * item.quantity,
      productSlug: item.product?.slug ?? null,
      image: item.product?.images?.[0] ?? null,
    }))

    return {
      id: order.id,
      number: order.number,
      status: order.status,
      createdAt: order.createdAt,
      deliveryMethod: order.deliveryMethod,
      cdekPvzCode: order.cdekPvzCode,
      deliveryAddress: order.deliveryAddress,
      recipient: {
        name: order.recipientName,
        phone: order.recipientPhone,
        email: order.recipientEmail,
      },
      items,
      subtotal: Number(order.subtotal),
      promo: order.promoDiscount > 0
        ? {
            code: order.redemption?.promoCode?.code ?? '',
            percent: order.redemption?.promoCode?.percent ?? 0,
            discount: Number(order.promoDiscount),
            subtotal: Number(order.subtotal),
          }
        : null,
      deliveryCost: Number(order.deliveryCost),
      total: Number(order.total),
      comment: order.comment,
      delivery: toDeliveryView(order),
      bonus: toBonusView(order),
      payment: {
        status: paymentConfig(process.env) ? 'test_available' : 'disabled',
        provider: 'yookassa',
        confirmationUrl: null,
        paymentStatus: order.paymentStatus,
      },
    }
  }
}

export const orderService = new OrderService()
