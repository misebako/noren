'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Badge, Box, Card, Group, SimpleGrid, Stack, Text, Title } from '@mantine/core'
import { formatMoney } from '@misebako/sdk/money'
import type { ResellerCatalogItem, ResellerLocale } from '@misebako/sdk/schemas'
import { ProductCover } from '@misebako/ui/product-gallery'
import { OfferPriceText } from '@/components/checkout/checkout-amounts'
import { useDisplayPrices } from '@/components/layout/display-currency'
import { norenMessages } from '@/i18n'
import {
  isAvailableForOrder,
  isOfferStale,
  itemDisplayName,
  itemImages,
  productUrl,
} from '@/shared/catalog'

export function useCatalogClock(intervalMs = 1000) {
  const [nowMs, setNowMs] = useState<number | null>(null)

  useEffect(() => {
    setNowMs(Date.now())
    const timer = setInterval(() => setNowMs(Date.now()), intervalMs)
    return () => clearInterval(timer)
  }, [intervalMs])

  return nowMs
}

export function StockBadge({
  item,
  locale,
  nowMs = null,
}: {
  item: Pick<
    ResellerCatalogItem,
    'inStock' | 'availableCount' | 'allowBackorder' | 'pricingMode' | 'merchantFixedPrice' | 'priceUntil' | 'priceUnavailable'
  >
  locale: ResellerLocale
  nowMs?: number | null
}) {
  const t = norenMessages[locale].storefront
  const stale = item.priceUnavailable || (nowMs !== null && isOfferStale(item, nowMs))
  if (stale) {
    return (
      <Badge size="sm" variant="light" color="orange">
        {t.stalePriceLabel}
      </Badge>
    )
  }
  if (!isAvailableForOrder(item)) {
    return (
      <Badge size="sm" variant="light" color="gray">
        {t.outOfStock}
      </Badge>
    )
  }
  if (item.availableCount !== null && item.availableCount > 0) {
    return (
      <Badge size="sm" variant="light">
        {t.stockRemaining.replace('{count}', String(item.availableCount))}
      </Badge>
    )
  }
  if (item.allowBackorder && (item.availableCount === null || item.availableCount === 0)) {
    return (
      <Badge size="sm" variant="light" color="gray">
        {t.backorder}
      </Badge>
    )
  }
  return (
    <Badge size="sm" variant="light">
      {t.inStock}
    </Badge>
  )
}

export function ProductCards({
  items,
  locale,
  cols,
  compact = false,
  headingOrder = 2,
}: {
  items: ResellerCatalogItem[]
  locale: ResellerLocale
  cols?: { base?: number; xs?: number; sm?: number; md?: number; lg?: number }
  compact?: boolean
  headingOrder?: 2 | 3
}) {
  const t = norenMessages[locale].storefront
  const { baseCurrency, activeRate } = useDisplayPrices()
  const nowMs = useCatalogClock()
  const resolvedCols = cols ?? { base: 1, xs: 2, [compact ? 'lg' : 'md']: 3 }

  return (
    <SimpleGrid cols={resolvedCols} spacing="lg">
      {items.map(item => {
        const imgs = itemImages(item)
        const cover = imgs[0]
        const name = itemDisplayName(item)
        const href = productUrl(item)
        const showSubtitle = Boolean(
          item.productName
          && item.skuTitle
          && item.skuTitle.trim().toLowerCase() !== item.productName.trim().toLowerCase(),
        )
        const baseRefText = item.retailUnitMinor !== null && activeRate
          ? formatMoney(BigInt(item.retailUnitMinor), baseCurrency, locale)
          : null

        return (
          <Box component="article" key={item.skuId} miw={0}>
            <Card
              component={Link}
              href={href}
              aria-label={name}
              className="catalog-card"
              withBorder
              radius="md"
              h="100%"
              p="md"
            >
              <Card.Section>
                <ProductCover image={cover} title={name} ratio={16 / 9} />
              </Card.Section>

              <Stack gap="xs" pt="md" flex={1}>
                <Title order={headingOrder} size="h4">
                  {name}
                </Title>
                {showSubtitle && <Text size="sm">{item.skuTitle}</Text>}
                {item.description && (
                  <Text size="sm" c="dimmed" lineClamp={2}>
                    {item.description}
                  </Text>
                )}

                <Stack gap={4} mt="auto" pt="sm">
                  <Group justify="space-between" align="center" gap="xs" wrap="wrap">
                    {item.retailUnitMinor !== null ? (
                      <OfferPriceText
                        minor={item.retailUnitMinor}
                        compareAtMinor={item.compareAtUnitMinor}
                        size="xl"
                        fw={700}
                        showBaseWhenConverted={false}
                        truncate
                      />
                    ) : (
                      <Text size="md" fw={600}>
                        {t.dynamicPriceLabel}
                      </Text>
                    )}
                    <StockBadge item={item} locale={locale} nowMs={nowMs} />
                  </Group>
                  {baseRefText && (
                    <Text size="xs" c="dimmed" truncate title={baseRefText} className="tabular-nums">
                      {baseRefText}
                    </Text>
                  )}
                </Stack>
              </Stack>
            </Card>
          </Box>
        )
      })}
    </SimpleGrid>
  )
}
