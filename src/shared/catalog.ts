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

export function itemVariantTitle(item: Pick<ResellerCatalogItem, 'optionKey' | 'skuTitle' | 'title'>): string {
  return item.optionKey ?? item.skuTitle ?? item.title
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
