import { hasAvailablePrice } from '../catalog/product-price'
import type { Variant } from '@/types/api'

// Product-level inStock is an aggregate; only the selected variant can be bought.
export function purchaseEligibility(variant: Variant | undefined, approvedPro: boolean, productPriceHidden = false) {
  const proOnly = !!variant && !approvedPro && !!(variant.priceHidden || variant.isProfessional)
  const inStock = !!variant && Number.isFinite(variant.stock) && variant.stock > 0
  const priceAvailable = hasAvailablePrice(variant?.retailPrice)
  const available = inStock && priceAvailable && !variant?.priceHidden && !productPriceHidden && !proOnly
  return { proOnly, inStock, priceAvailable, available }
}
