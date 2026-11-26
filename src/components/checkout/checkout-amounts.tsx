'use client'

import { Badge, Group, Stack, Text, type TextProps } from '@mantine/core'
import { formatMoney } from '@misebako/sdk/money'
import {
  CheckoutAmounts,
  QuoteSummaryCard,
  type CheckoutAmountsRate,
} from '@misebako/ui/checkout-amounts'
import { norenMessages } from '@/i18n'
import { useDisplayPrices } from '@/components/layout/display-currency'

export function OfferPriceText({
  minor,
  compareAtMinor,
  currency,
  size = 'lg',
  fw = 700,
  align = 'flex-start',
  truncate = false,
  showBaseWhenConverted = true,
  showSavingsBadge = false,
  ...rest
}: {
  minor: string | bigint
  compareAtMinor?: string | bigint | null
  currency?: string
  align?: 'flex-start' | 'flex-end'
  truncate?: boolean
  showBaseWhenConverted?: boolean
  showSavingsBadge?: boolean
} & Omit<TextProps, 'children'>) {
  const { locale, baseCurrency, formatAmount } = useDisplayPrices()
  const amountBig = typeof minor === 'bigint' ? minor : BigInt(minor)
  const compareBig = compareAtMinor !== undefined && compareAtMinor !== null
    ? (typeof compareAtMinor === 'bigint' ? compareAtMinor : BigInt(compareAtMinor))
    : null
  const showCompareAt = compareBig !== null && compareBig > amountBig
  const savingsPct = showCompareAt && compareBig > 0n
    ? Number(((compareBig - amountBig) * 100n) / compareBig)
    : 0
  const targetCurrency = currency ?? baseCurrency
  const formatted = formatAmount(amountBig, targetCurrency)
  const formattedCompare = showCompareAt ? formatAmount(compareBig, targetCurrency) : null
  const primaryText = formatted.isConverted ? `≈ ${formatted.primary}` : formatted.primary
  const baseText = showBaseWhenConverted && formatted.isConverted
    ? formatMoney(amountBig, targetCurrency, locale)
    : null

  return (
    <Stack gap={0} align={align}>
      <Group gap={6} align="baseline" wrap="wrap" justify={align === 'flex-end' ? 'flex-end' : 'flex-start'}>
        <Text
          size={size}
          fw={fw}
          truncate={truncate}
          title={truncate ? primaryText : undefined}
          className="tabular-nums"
          {...rest}
        >
          {primaryText}
        </Text>
        {formattedCompare && (
          <Text component="del" size="xs" c="dimmed" className="tabular-nums">
            {formattedCompare.primary}
          </Text>
        )}
        {showSavingsBadge && savingsPct >= 1 && (
          <Badge size="xs" variant="light" color="orange">
            -{savingsPct}%
          </Badge>
        )}
      </Group>
      {baseText && (
        <Text
          size="xs"
          c="dimmed"
          truncate={truncate}
          title={truncate ? baseText : undefined}
          className="tabular-nums"
        >
          {baseText}
        </Text>
      )}
    </Stack>
  )
}

export function NorenCheckoutAmounts({
  total,
  currency,
  reviewed,
  calculator = false,
  discount,
}: {
  total: bigint | null
  currency: string
  reviewed: boolean
  calculator?: boolean
  discount?: { code: string; savings: bigint }
}) {
  const { locale, activeRate } = useDisplayPrices()
  const prodT = norenMessages[locale].product
  const rate: CheckoutAmountsRate | null = activeRate
    ? { currency: activeRate.currency, factorE8: activeRate.factorE8, rounding: activeRate.rounding }
    : null

  return (
    <CheckoutAmounts
      total={total}
      currency={currency}
      locale={locale}
      reviewed={reviewed}
      calculator={calculator}
      rate={rate}
      discount={discount}
      labels={{
        subtotal: prodT.subtotal,
        savings: prodT.savings,
        holdAmount: prodT.holdAmount,
        cartTotal: prodT.total,
      }}
    />
  )
}

export function NorenQuoteSummaryCard({
  backorder,
  cartLabel,
  accountMask,
  eligibilitySummary,
  expiryText,
  total,
  currency,
  discount,
}: {
  backorder?: boolean
  cartLabel?: string | null
  accountMask?: string | null
  eligibilitySummary?: string | null
  expiryText: string
  total: bigint
  currency: string
  discount?: { code: string; savings: bigint }
}) {
  const { locale, activeRate } = useDisplayPrices()
  const prodT = norenMessages[locale].product
  const rate: CheckoutAmountsRate | null = activeRate
    ? { currency: activeRate.currency, factorE8: activeRate.factorE8, rounding: activeRate.rounding }
    : null

  return (
    <QuoteSummaryCard
      backorder={backorder}
      cartLabel={cartLabel}
      accountMask={accountMask}
      eligibilitySummary={eligibilitySummary}
      expiryText={expiryText}
      amounts={{
        total,
        currency,
        locale,
        reviewed: true,
        rate,
        discount,
        labels: {
          subtotal: prodT.subtotal,
          savings: prodT.savings,
          holdAmount: prodT.holdAmount,
          cartTotal: prodT.total,
        },
      }}
      labels={{
        backorderBadge: prodT.backorderBadge,
        targetAccount: prodT.targetAccount,
        eligibility: prodT.eligibility,
      }}
    />
  )
}
