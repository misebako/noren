'use client'

import Link from 'next/link'
import { Anchor, Button } from '@mantine/core'
import { formatPrice } from '@misebako/sdk/money'
import type { ResellerLocale, ResellerOrderSummary } from '@misebako/sdk/schemas'
import { LocalTime } from '@misebako/ui/local-time'
import { orderItemDisplayState, orderSummaryState } from '@misebako/ui/order-status'
import { OrderCards, type OrderCardData, type OrderCardItem } from '@misebako/ui/order-cards'
import { CheckoutLink } from '@misebako/ui/pending-checkout-table'
import { checkoutStateTone, orderStateTone } from '@misebako/ui/status-badge'
import { OfferPriceText } from '@/components/checkout/checkout-amounts'
import { norenMessages } from '@/i18n'
import { awaitingPayment, orderRef, type OrderHistoryGroup } from '@/shared/order-history'

/**
 * My Orders, one card per order: its first product, total, date and time, number, where it stands and
 * what to do next. An order with several items lists them behind a toggle; an item repeats the status
 * only when it differs from its order's.
 */
export function OrderHistoryTable({ groups, locale, linkedOrder }: { groups: OrderHistoryGroup[]; locale: ResellerLocale; linkedOrder?: string }) {
  const t = norenMessages[locale].orders
  const product = (title: string, skuId?: string | null) => skuId
    ? <Anchor component={Link} href={`/products/${encodeURIComponent(skuId)}`} c="inherit">{title}</Anchor>
    : title
  const reorder = (skuId?: string | null) => skuId &&
    <Button component={Link} href={`/products/${encodeURIComponent(skuId)}`} size="xs" variant="default">{t.reorder}</Button>
  const view = (item: ResellerOrderSummary) => {
    const needsInput = orderItemDisplayState(item) === 'NEEDS_INPUT' || !!item.buyerAction
    return <Button component={Link} href={`/orders/${item.id}`} size="xs" variant={needsInput ? 'light' : 'default'}
      color={needsInput ? 'orange' : undefined} aria-label={t.viewOrderFor(item.title)}>{t.viewOrder}</Button>
  }
  const price = (item: ResellerOrderSummary) => <OfferPriceText minor={item.totalMinor} currency={item.currency}
    size="sm" fw={400} showBaseWhenConverted />

  function card(group: OrderHistoryGroup): OrderCardData {
    const { checkout } = group
    const lines = checkout?.items ?? group.items
    const quantity = lines.reduce((sum, item) => sum + item.quantity, 0)
    const base = {
      key: group.key,
      amount: formatPrice(BigInt(group.totalMinor), group.currency, locale),
      more: lines.length > 1 ? t.moreItems(lines.length - 1) : undefined,
      // The order the link from an order's page named opens with its items showing.
      defaultExpanded: Boolean(linkedOrder) && group.orderId === linkedOrder,
    }
    const facts = [
      <LocalTime key="time" iso={group.createdAt} locale={locale} />,
      group.orderId ? `#${orderRef(group.orderId)}` : null,
      lines.length > 1 ? t.orderCount(quantity) : null,
    ]

    if (checkout) {
      const resumable = 'checkoutUrl' in checkout
      const awaiting = awaitingPayment(checkout)
      const settleFailed = !resumable && checkout.state === 'RESELLER_SETTLE_FAILED'
      const closed = !resumable && (checkout.state === 'EXPIRED' || checkout.state === 'CANCELLED')
      const label = resumable
        ? checkout.state === 'OPEN' ? t.checkoutOpen : t.awaitingPayment
        : checkout.refundStatus ? t.resellerRefundStatus[checkout.refundStatus] : t.checkoutRecordState[checkout.state]
      const first = checkout.items[0]
      return {
        ...base,
        title: first ? product(first.title, first.skuId) : label,
        meta: facts,
        status: {
          tone: awaiting ? 'progress' : checkoutStateTone(checkout.state),
          label,
          hint: resumable ? t.resumeCheckoutHint : settleFailed ? t.resellerSettleFailedNote : undefined,
        },
        actions: resumable
          ? <CheckoutLink href={checkout.checkoutUrl} description={base.amount}>{t.resumeCheckout}</CheckoutLink>
          : closed && reorder(first?.skuId),
        attention: awaiting,
        muted: closed,
      }
    }

    const first = group.items[0]!
    const states = group.items.map(item => orderItemDisplayState(item))
    const summary = orderSummaryState(states)
    const state = summary.state ?? states[0]!
    const lead = group.items[states.indexOf(state)] ?? first
    const label = summary.partial ? t.deliveredOf(summary.delivered, summary.total) : t.statusLabel[state]
    const single = group.items.length === 1
    const items: OrderCardItem[] | undefined = single ? undefined : group.items.map(item => {
      const itemState = orderItemDisplayState(item)
      return {
        key: item.id,
        title: product(item.title, item.skuId),
        meta: [item.quantity > 1 ? t.quantityText(item.quantity) : null, item.cartLabel, item.accountMask],
        amount: price(item),
        status: t.statusLabel[itemState] === label ? null : { tone: orderStateTone(itemState), label: t.statusLabel[itemState] },
        action: view(item),
      }
    })
    return {
      ...base,
      title: product(first.title, first.skuId),
      amount: single ? price(first) : base.amount,
      meta: single ? [...facts, first.cartLabel, first.accountMask] : facts,
      status: { tone: summary.partial ? 'progress' : orderStateTone(state), label },
      // One item: its actions live on the card. Several: each item has its own, and the card raises the one waiting on the buyer.
      actions: single
        ? <>{view(first)}{first.status === 'RELEASED' && reorder(first.skuId)}</>
        : state === 'NEEDS_INPUT' && view(lead),
      attention: state === 'NEEDS_INPUT',
      items,
    }
  }

  return <OrderCards label={t.title} orders={groups.map(card)} toggle={{ show: t.showItems, hide: t.hideItems }} />
}
