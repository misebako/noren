import {
  collapseProductRepresentatives,
  getOfferQuantityLimit,
  isOfferAvailable,
  isOfferStale,
  sortProductVariants,
  splitVariantOptionsAndModes,
} from '@misebako/sdk/catalog-helpers'
import {
  socialPlatformIds,
  socialPlatforms,
  type ResellerCatalogItem,
  type ResellerProductImage,
  type SocialLinks,
} from '@misebako/sdk/schemas'
import type { DeliveryKind } from '@misebako/ui/delivery-note'

export {
  getOfferQuantityLimit,
  isOfferAvailable,
  isOfferStale,
  splitVariantOptionsAndModes,
}

export function activeSocialLinks(socialLinks?: SocialLinks | null) {
  if (!socialLinks) return []
  return socialPlatformIds.flatMap(id => {
    const href = socialLinks[id]
    return href ? [{ id, label: socialPlatforms[id].label, href }] : []
  })
}

export function itemDisplayName(item: Pick<ResellerCatalogItem, 'productName' | 'skuTitle' | 'title'>): string {
  return item.productName ?? item.skuTitle ?? item.title
}

export function itemVariantTitle(item: Pick<ResellerCatalogItem, 'skuTitle' | 'title'>): string {
  return item.skuTitle?.trim() || item.title
}

export function itemImages(item: Pick<ResellerCatalogItem, 'images'>): ResellerProductImage[] {
  return Array.isArray(item.images) ? item.images : []
}

export function productUrl(item: Pick<ResellerCatalogItem, 'skuId' | 'productId'>): string {
  if (item.productId) {
    return `/products/p/${encodeURIComponent(item.productId)}?sku=${encodeURIComponent(item.skuId)}`
  }
  return `/products/${encodeURIComponent(item.skuId)}`
}

export function isConfigurableItem(
  item: Pick<ResellerCatalogItem, 'quoteForm' | 'pricingMode' | 'fulfillmentMode'>,
): boolean {
  return Boolean((item.quoteForm && item.quoteForm.length > 0) || item.pricingMode === 'INPUT' || item.fulfillmentMode === 'DIRECT')
}

export function isAvailableForOrder(
  item: Pick<ResellerCatalogItem, 'inStock' | 'availableCount' | 'allowBackorder' | 'priceUnavailable'>,
): boolean {
  return isOfferAvailable(item)
}

export type StockOffer = Pick<ResellerCatalogItem,
  'inStock' | 'availableCount' | 'allowBackorder' | 'pricingMode' | 'merchantFixedPrice' | 'priceUntil' | 'priceUnavailable' | 'fulfillmentMode'>

export function stockBadgeState(item: StockOffer, nowMs: number | null) {
  if (item.priceUnavailable || (nowMs !== null && isOfferStale(item, nowMs))) return 'stalePriceLabel'
  if (!isAvailableForOrder(item)) return 'outOfStock'
  if (item.fulfillmentMode === 'MANUAL') return 'manual'
  if (item.availableCount !== null && item.availableCount > 0) return { remaining: item.availableCount }
  if (item.allowBackorder) return 'backorder'
  return 'inStock'
}

/**
 * How the buyer receives the item, matching the main store's delivery note.
 * `null` when it is sold out with no backorder: nothing will be delivered, so promise nothing.
 */
export function deliveryKind(item: Pick<ResellerCatalogItem, 'fulfillmentMode' | 'availableCount' | 'allowBackorder'>): DeliveryKind | null {
  if (item.availableCount === 0 && !item.allowBackorder) return null
  if (item.fulfillmentMode === 'MANUAL') return 'manual'
  if (item.availableCount === 0 && item.allowBackorder) return 'backorder'
  if (item.availableCount === null) return 'supplier'
  return 'instant'
}

export function quantityLimit(
  item: Pick<ResellerCatalogItem, 'purchaseMode' | 'inStock' | 'availableCount' | 'allowBackorder' | 'priceUnavailable'>,
): number {
  return getOfferQuantityLimit(item)
}

export function variantsForProduct(items: ResellerCatalogItem[], productId: string): ResellerCatalogItem[] {
  return sortProductVariants(items.filter(item => item.productId === productId))
}

export function representatives(items: ResellerCatalogItem[]): ResellerCatalogItem[] {
  return collapseProductRepresentatives(items)
}
