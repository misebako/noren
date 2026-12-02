'use client'

import Link from 'next/link'
import { Anchor, Badge, Button, Group } from '@mantine/core'
import { formatPrice } from '@misebako/sdk/money'
import type { ResellerLocale, ResellerOrderSummary } from '@misebako/sdk/schemas'
import { orderItemDisplayState } from '@misebako/ui/order-status'
import { OrderTable, type OrderTableGroup, type OrderTableRow } from '@misebako/ui/order-table'
import { CheckoutLink } from '@misebako/ui/pending-checkout-table'
import { checkoutStateTone, orderStateTone, StatusBadge } from '@misebako/ui/status-badge'
import { OfferPriceText } from '@/components/checkout/checkout-amounts'
import { norenMessages } from '@/i18n'
import { awaitingPayment, orderRef, type OrderHistoryGroup } from '@/shared/order-history'

export function OrderHistoryTable({ groups, locale, expandMatches }: { groups: OrderHistoryGroup[]; locale: ResellerLocale; expandMatches: boolean }) {
  const t = norenMessages[locale].orders
  const date = (iso: string) => new Date(iso).toLocaleDateString(locale, { timeZone: 'UTC' })
  function itemRow(item: ResellerOrderSummary, showDate: boolean): OrderTableRow {
    const state = orderItemDisplayState(item)
    const needsInput = state === 'NEEDS_INPUT'
    const price = (showBaseWhenConverted: boolean) => <OfferPriceText minor={item.totalMinor} currency={item.currency}
      size="sm" fw={400} showBaseWhenConverted={showBaseWhenConverted} />
    return {
      key: item.id,
      title: <Anchor component={Link} href={`/products/${encodeURIComponent(item.skuId)}`} fw={600} size="sm">{item.title}</Anchor>,
      meta: [showDate ? date(item.createdAt) : '', t.quantityText(item.quantity), item.cartLabel, item.accountMask].filter(Boolean).join(' · '),
      compactSummary: <>{price(false)}<StatusBadge tone={orderStateTone(state)}>{t.statusLabel[state]}</StatusBadge></>,
      amount: price(true),
      status: <StatusBadge tone={orderStateTone(state)}>{t.statusLabel[state]}</StatusBadge>,
      action: <Button component={Link} href={`/orders/${item.id}`} size="xs" variant={needsInput ? 'light' : 'default'}
        color={needsInput ? 'orange' : undefined} aria-label={t.viewOrderFor(item.title)}>{t.viewOrder}</Button>,
    }
  }
  const sections: OrderTableGroup[] = groups.map(group => {
    const { checkout } = group
    const resumable = checkout && 'checkoutUrl' in checkout
    const awaiting = checkout && awaitingPayment(checkout)
    const settleFailed = checkout && !resumable && checkout.state === 'RESELLER_SETTLE_FAILED'
    const headingState = !checkout ? t.paid : awaiting ? t.awaitingPayment : settleFailed ? t.checkoutRecordState.RESELLER_SETTLE_FAILED : t.statusLabel.RELEASED
    const color = !checkout ? 'teal' : awaiting ? 'blue' : settleFailed ? 'red' : 'gray'
    const tone = !checkout ? 'success' : awaiting ? 'progress' : checkoutStateTone(checkout.state)
    const total = formatPrice(BigInt(group.totalMinor), group.currency, locale)
    const quantity = (checkout?.items ?? group.items).reduce((sum, item) => sum + item.quantity, 0)
    const items = checkout?.items ?? group.items
    return {
      key: group.key,
      defaultExpanded: expandMatches,
      heading: group.orderId ? {
        title: t.orderRef(orderRef(group.orderId)), date: date(group.createdAt),
        count: items.length > 1 ? t.orderCount(quantity) : undefined,
        status: <Badge component="span" variant="light" color={color}>{headingState}</Badge>,
        totalLabel: t.totalPaidLabel, total,
      } : undefined,
      rows: checkout ? [{
        key: checkout.id,
        title: <Group gap={6}>{checkout.items.map((item, index) => item.skuId
          ? <Anchor key={index} component={Link} size="sm" fw={600} href={`/products/${encodeURIComponent(item.skuId)}`}>{item.title} × {item.quantity}</Anchor>
          : <span key={index}>{item.title} × {item.quantity}</span>)}</Group>,
        meta: !group.orderId && date(group.createdAt),
        note: resumable ? <small>{t.resumeCheckoutHint}</small> : settleFailed ? <small>{t.resellerSettleFailedNote}</small> : undefined,
        amount: total,
        status: <StatusBadge tone={tone}>{resumable
          ? checkout.state === 'OPEN' ? t.checkoutOpen : t.awaitingPayment
          : t.checkoutRecordState[checkout.state]}</StatusBadge>,
        action: resumable && <CheckoutLink href={checkout.checkoutUrl} description={total}>{t.resumeCheckout}</CheckoutLink>,
      }] : group.items.map(item => itemRow(item, !group.orderId)),
    }
  })
  return <OrderTable label={t.title} groups={sections}
    headers={{ product: t.productLabel, amount: t.amountColumn, status: t.statusColumn, actions: t.actionsColumn }} />
}
