'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import {
  Alert,
  Anchor,
  Badge,
  Button,
  Code,
  CopyButton,
  DataList,
  Group,
  Loader,
  Paper,
  Stack,
  Text,
  Title,
} from '@mantine/core'
import { formatPrice } from '@misebako/sdk/money'
import { credentialDefaultMaxChars } from '@misebako/sdk/quote-form'
import type {
  ResellerLocale,
  ResellerOrderDetailResponse,
  ResellerOrderMutationResponse,
  ResellerPublicInfo,
} from '@misebako/sdk/schemas'
import { DeliveryCodeList } from '@misebako/ui/delivery-codes'
import { isAwaitingInput, NeedsInputForm, OrderActionConfirm, orderStateColor } from '@misebako/ui/order-status'
import { ArrowLeft, Check, Copy, KeyRound, ShoppingCart, Wallet } from 'lucide-react'
import { OtpSigninCard } from '@/components/orders/otp-signin-card'
import { OriginalRefund } from '@/components/orders/original-refund'
import { useGrantExchange } from '@/components/orders/use-grant-exchange'
import { localizedNorenError, norenMessages } from '@/i18n'
import { rememberRecentOrders } from '@/shared/recent-orders'

export function OrderDetailClient({
  locale,
  store,
  orderId,
  detail,
  initialGrant,
}: {
  locale: ResellerLocale
  store: ResellerPublicInfo | null
  orderId: string
  detail: ResellerOrderDetailResponse | null
  initialGrant: string | null
}) {
  const router = useRouter()
  const t = norenMessages[locale].orders
  const prodT = norenMessages[locale].product

  const { exchanging, exchangeError } = useGrantExchange({
    initialGrant,
    errorFallback: t.exchangeFailed,
    replacePath: `/orders/${encodeURIComponent(orderId)}`,
  })

  const [detailState, setDetailState] = useState<ResellerOrderDetailResponse | null>(detail)
  const [credentialValue, setCredentialValue] = useState('')
  const [credentialBusy, setCredentialBusy] = useState(false)
  const [credentialSuccess, setCredentialSuccess] = useState<string | null>(null)
  const [confirmAction, setConfirmAction] = useState<'cancel' | 'refund' | null>(null)
  const [actionBusy, setActionBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [revealed, setRevealed] = useState(false)

  useEffect(() => {
    setDetailState(detail)
  }, [detail])

  useEffect(() => {
    setRevealed(false)
  }, [orderId])

  const refreshOrder = useCallback(async () => {
    const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}?locale=${locale}`, {
      method: 'GET',
      cache: 'no-store',
    })
    if (res.status === 401) {
      router.refresh()
      return
    }
    if (!res.ok) return
    const next = await res.json().catch(() => null) as ResellerOrderDetailResponse | null
    if (next) setDetailState(next)
  }, [orderId, locale, router])

  const order = detailState?.order
  const sessionRenewal = order?.needsInput?.fieldKey === 'session' && ['chatgpt_session_invalid', 'chatgpt_account_mismatch'].includes(order.needsInput.reason ?? '')
  const openOrder = order?.status === 'PENDING' || order?.status === 'WAITING'
  useEffect(() => {
    if (order) {
      rememberRecentOrders([order])
    }
  }, [order])
  const shouldPoll = Boolean(
    order && (order.status === 'PENDING' || order.status === 'WAITING' || order.refundState === 'REQUESTED'),
  )

  useEffect(() => {
    if (!shouldPoll) return
    const timer = setInterval(() => {
      void refreshOrder()
    }, 3000)
    return () => clearInterval(timer)
  }, [shouldPoll, refreshOrder])

  async function handleSubmitCredential(event: FormEvent) {
    event.preventDefault()
    if (!order?.needsInput || !credentialValue.trim() || credentialValue.length > credentialDefaultMaxChars || credentialBusy) return
    setCredentialBusy(true)
    setActionError(null)
    setCredentialSuccess(null)
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(order.id)}/credentials?locale=${locale}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fieldKey: order.needsInput.fieldKey,
          value: credentialValue,
        }),
      })
      const payload = await res.json().catch(() => ({})) as Partial<ResellerOrderMutationResponse> & { code?: string }
      if (!res.ok || !payload.order) {
        setActionError(localizedNorenError(locale, payload.code, t.actionError))
        return
      }
      setCredentialValue('')
      setCredentialSuccess(t.needsInputSuccess)
      setDetailState(prev => (prev ? { ...prev, order: payload.order! } : prev))
    } catch {
      setActionError(localizedNorenError(locale, 'upstream_unreachable', t.actionError))
    } finally {
      setCredentialBusy(false)
    }
  }

  async function handleConfirmOrderAction() {
    if (!order || !confirmAction || actionBusy) return
    setActionBusy(true)
    setActionError(null)
    const endpoint = confirmAction === 'cancel' ? 'cancel' : 'refund'
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(order.id)}/${endpoint}?locale=${locale}`, {
        method: 'POST',
      })
      const payload = await res.json().catch(() => ({})) as Partial<ResellerOrderMutationResponse> & { code?: string }
      if (!res.ok || !payload.order) {
        setActionError(localizedNorenError(locale, payload.code, t.actionError))
        return
      }
      setConfirmAction(null)
      setDetailState(prev => (prev ? { ...prev, order: payload.order! } : prev))
      await refreshOrder()
    } catch {
      setActionError(localizedNorenError(locale, 'upstream_unreachable', t.actionError))
    } finally {
      setActionBusy(false)
    }
  }

  const canCancel = Boolean(order && (order.status === 'PENDING' || order.status === 'WAITING') && !order.cancelRequested)
  const canRefund = Boolean(order && order.external && order.status === 'DELIVERED' && order.refundState === 'NONE')

  const partialRefundedBig = BigInt(order?.partialRefundedMinor ?? '0')
  const detailRows: Array<{ label: string; value: ReactNode }> = order
    ? [
        { label: t.fulfillmentModeLabel, value: prodT.fulfillmentMode[order.fulfillmentMode] },
        ...(order.cartLabel ? [{ label: t.cartLabelTag, value: order.cartLabel }] : []),
        ...(order.accountMask ? [{ label: t.accountMaskTag, value: order.accountMask }] : []),
        {
          label: t.quantityLabel,
          value: <Text span fw={500}>{order.quantity}</Text>,
        },
        ...(order.promoCode ? [{ label: t.promoCodeLabel, value: order.promoCode }] : []),
        ...(order.originalTotalMinor
          ? [{
              label: t.originalTotalLabel,
              value: (
                <Text span>
                  {formatPrice(BigInt(order.originalTotalMinor), order.currency, locale)}
                </Text>
              ),
            }]
          : []),
        ...(order.discountMinor
          ? [{
              label: t.discountLabel,
              value: (
                <Text span c="teal">
                  −{formatPrice(BigInt(order.discountMinor), order.currency, locale)}
                </Text>
              ),
            }]
          : []),
        {
          label: t.totalPaidLabel,
          value: (
            <Text span fw={700}>
              {formatPrice(BigInt(order.totalMinor), order.currency, locale)}
            </Text>
          ),
        },
        ...(partialRefundedBig > 0n
          ? [{
              label: t.partialRefundedLabel,
              value: (
                <Text span c="dimmed" fw={500}>
                  {formatPrice(partialRefundedBig, order.currency, locale)}
                </Text>
              ),
            }]
          : []),
        { label: t.policyLabel, value: t.policyValue[order.policy] },
        {
          label: t.createdAtLabel,
          value: (
            <time dateTime={order.createdAt} suppressHydrationWarning>
              {new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(
                new Date(order.createdAt),
              )}
            </time>
          ),
        },
        ...(order.deadline
          ? [{
              label: t.deadlineLabel,
              value: (
                <time dateTime={order.deadline} suppressHydrationWarning>
                  {new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(
                    new Date(order.deadline),
                  )}
                </time>
              ),
            }]
          : []),
      ]
    : []

  return (
    <Stack gap="lg" maw={760} mx="auto">
      <Group justify="space-between" wrap="wrap">
        <Anchor component={Link} href="/orders" size="sm" w="fit-content">
          <Group gap={6}>
            <ArrowLeft size={15} aria-hidden="true" />
            {t.title}
          </Group>
        </Anchor>
        {detailState?.walletAvailableMinor !== null && detailState?.walletAvailableMinor !== undefined && (
          <Group gap="xs">
            <Wallet size={16} aria-hidden />
            <Text size="xs" c="dimmed">
              {t.walletBalanceLabel}:{' '}
              <strong>{formatPrice(BigInt(detailState.walletAvailableMinor), detailState.currency, locale)}</strong>
            </Text>
          </Group>
        )}
      </Group>

      {exchanging ? (
        <Stack gap="md">
          <Title order={1}>{t.title}</Title>
          <Paper withBorder radius="md" p="xl">
            <Group justify="center" gap="sm" role="status">
              <Loader size="sm" />
              <Text size="sm">{t.exchangingGrant}</Text>
            </Group>
          </Paper>
        </Stack>
      ) : order && detailState ? (
        <Stack gap="md">
          {shouldPoll && !order.needsInput && (
            <Alert variant="light" role="status" icon={<Loader size={15} />}>
              {order.refundState === 'REQUESTED' && order.fulfillmentMode === 'REDEEM_CODE' ? norenMessages[locale].errors.refund_code_pending
                : openOrder && order.external ? norenMessages[locale].errors.supplier_processing : t.pollingLiveLabel}
            </Alert>
          )}

          {credentialSuccess && (
            <Alert color="teal" variant="light" role="status">
              {credentialSuccess}
            </Alert>
          )}

          {actionError && (
            <Alert color="red" variant="light" role="alert">
              {actionError}
            </Alert>
          )}

          {isAwaitingInput(order) && order.needsInput && (
            <NeedsInputForm
              needsInput={{ ...order.needsInput, reason: null, hint: sessionRenewal
                ? norenMessages[locale].errors[order.needsInput.reason === 'chatgpt_account_mismatch' ? 'session_account_mismatch' : 'session_replace'] : order.needsInput.hint }}
              value={credentialValue}
              onChange={setCredentialValue}
              onSubmit={handleSubmitCredential}
              busy={credentialBusy}
              labels={{
                title: t.needsInputTitle,
                label: sessionRenewal ? 'ChatGPT Session' : t.needsInputLabel,
                note: t.needsInputNote,
                submit: sessionRenewal ? norenMessages[locale].errors.session_update : t.needsInputSubmit,
                toggleSecret: prodT.toggleSecret,
              }}
            />
          )}

          <Paper withBorder radius="md" p="lg">
            <Stack gap="sm">
              <Group justify="space-between" wrap="wrap" gap="sm">
                <Title order={1} size="h2">{order.title}</Title>
                <Group gap="xs" wrap="wrap">
                  <Badge variant="light" size="lg" color={orderStateColor(order.status)}>
                    {t.statusLabel[order.status]}
                  </Badge>
                  {order.cancelRequested && (order.status === 'PENDING' || order.status === 'WAITING') && (
                    <Badge variant="light" color="gray" size="sm">
                      {t.cancelRequestedBadge}
                    </Badge>
                  )}
                  {order.refundState === 'REQUESTED' && (
                    <Badge variant="light" color="orange" size="sm">
                      {t.refundRequested}
                    </Badge>
                  )}
                </Group>
              </Group>

              <Group gap="xs" wrap="wrap" align="center">
                <Text size="xs" c="dimmed">
                  {t.orderNumber}:
                </Text>
                <Code>{order.id}</Code>
                <CopyButton value={order.id}>
                  {({ copied, copy }) => (
                    <Button
                      size="compact-xs"
                      variant={copied ? 'filled' : 'default'}
                      color={copied ? 'teal' : undefined}
                      leftSection={copied ? <Check size={12} aria-hidden /> : <Copy size={12} aria-hidden />}
                      onClick={copy}
                    >
                      {copied ? t.orderIdCopied : t.copyOrderId}
                    </Button>
                  )}
                </CopyButton>
                {!openOrder && order.refundState !== 'REQUESTED' && order.reason !== 'SUPPLIER_PRICE_CHANGED' && <Button
                  component={Link}
                  href={`/products/${encodeURIComponent(order.skuId)}`}
                  size="compact-xs"
                  variant="light"
                  leftSection={<ShoppingCart size={12} aria-hidden />}
                >
                  {t.buyAgain}
                </Button>}
              </Group>

              <DataList withDivider>
                {detailRows.map(({ label, value }) => (
                  <DataList.Item key={label}>
                    <DataList.ItemLabel>{label}</DataList.ItemLabel>
                    <DataList.ItemValue>{value}</DataList.ItemValue>
                  </DataList.Item>
                ))}
              </DataList>

              {order.refundState === 'DECLINED' && (
                <Alert color="gray" variant="light" mt="xs">
                  {order.reason === 'REFUND_CODE_CONSUMED' ? norenMessages[locale].errors.refund_code_consumed : t.refundDeclinedNotice}
                </Alert>
              )}
              <OriginalRefund key={order.id} id={order.id} locale={locale} status={`${order.status}:${order.partialRefundedMinor}`} refresh={refreshOrder} />

              {order.reason && order.reason !== 'REFUND_CODE_CONSUMED' && (
                order.reason === 'SUPPLIER_PRICE_CHANGED' ? (
                  <Alert color="gray" variant="light" mt="xs">
                    <Stack gap="xs">
                      <Text size="sm">{t.priceChangedNotice}</Text>
                      <Anchor component={Link} href={`/products/${encodeURIComponent(order.skuId)}`} size="sm">
                        {t.reQuoteProduct}
                      </Anchor>
                    </Stack>
                  </Alert>
                ) : (
                  <Alert color="gray" variant="light" mt="xs">
                    {t.reasonLabels[order.reason] ?? localizedNorenError(locale, order.reason.toLowerCase(), t.unknownReason)}
                  </Alert>
                )
              )}

              {(canCancel || canRefund) && (
                <Stack gap="xs" pt="xs">
                  {confirmAction ? (
                    <OrderActionConfirm
                      warning={confirmAction === 'cancel' ? t.cancelOrderWarning : t.requestRefundWarning}
                      confirmLabel={confirmAction === 'cancel' ? t.cancelOrderConfirm : t.requestRefundConfirm}
                      keepLabel={confirmAction === 'cancel' ? t.keepOrder : norenMessages[locale].account.cancel}
                      submittingLabel={t.submittingLabel}
                      busy={actionBusy}
                      onConfirm={handleConfirmOrderAction}
                      onCancel={() => setConfirmAction(null)}
                    />
                  ) : (
                    <Group gap="xs" wrap="wrap">
                      {canCancel && (
                        <Button variant="light" color="red" size="xs" onClick={() => setConfirmAction('cancel')}>
                          {t.cancelOrder}
                        </Button>
                      )}
                      {canRefund && (
                        <Button variant="light" color="red" size="xs" onClick={() => setConfirmAction('refund')}>
                          {t.requestRefund}
                        </Button>
                      )}
                    </Group>
                  )}
                </Stack>
              )}
            </Stack>
          </Paper>

          <Paper withBorder radius="md" p="lg">
            <Stack gap="md">
              <Group gap="xs">
                <KeyRound size={18} aria-hidden />
                <Title order={2} size="h4">{t.deliveriesTitle}</Title>
              </Group>

              {detailState.deliveries === null ? (
                <Text size="sm" c="dimmed">
                  {t.deliveriesPending}
                </Text>
              ) : detailState.deliveries.length === 0 ? (
                <Text size="sm" c="dimmed">
                  {t.deliveriesEmpty}
                </Text>
              ) : !revealed ? (
                <Button onClick={() => setRevealed(true)} w="fit-content">
                  {t.reveal}
                </Button>
              ) : (
                <DeliveryCodeList
                  items={detailState.deliveries}
                  copyLabel={t.copyCode}
                  copiedLabel={t.copied}
                  copyAllLabel={t.copyAllCodes}
                  copiedAllLabel={t.copiedAllCodes}
                  downloadLabel={t.downloadCodes}
                  downloadFileName={`order-${order.id.slice(0, 8)}-codes.txt`}
                />
              )}
            </Stack>
          </Paper>
        </Stack>
      ) : (
        <Stack gap="md">
          <Title order={1}>{t.title}</Title>
          {exchangeError && (
            <Alert color="orange" variant="light">
              {exchangeError}
            </Alert>
          )}
          <OtpSigninCard locale={locale} store={store} />
        </Stack>
      )}
    </Stack>
  )
}
