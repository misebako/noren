'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  Alert,
  Anchor,
  Badge,
  Button,
  CloseButton,
  CopyButton,
  DataList,
  EmptyState,
  Group,
  Loader,
  NativeSelect,
  Paper,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
} from '@mantine/core'
import { formatPrice } from '@misebako/sdk/money'
import type {
  ResellerBuyerOrdersResponse,
  ResellerLocale,
  ResellerPublicInfo,
} from '@misebako/sdk/schemas'
import { isAwaitingInput, orderStateColor } from '@misebako/ui/order-status'
import { CheckoutLink, PendingCheckoutTable } from '@misebako/ui/pending-checkout-table'
import { BookOpen, Check, Copy, LogOut, Search, Trash2 } from 'lucide-react'
import { OfferPriceText } from '@/components/checkout/checkout-amounts'
import { useBuyer } from '@/components/orders/buyer-provider'
import { OtpSigninCard } from '@/components/orders/otp-signin-card'
import { useGrantExchange } from '@/components/orders/use-grant-exchange'
import { localizedNorenError, norenMessages } from '@/i18n'
import { forgetRecentOrders, readRecentOrders, rememberRecentOrders, type RecentOrderEntry } from '@/shared/recent-orders'

type StatusFilter = 'all' | 'open' | 'DELIVERED' | 'RELEASED' | 'REFUNDED'

export function OrdersClient({
  locale,
  store,
  initialOrders,
  initialGrant,
  cartCheckoutId,
  initialOrderId,
  initialSearchOrderId,
}: {
  locale: ResellerLocale
  store: ResellerPublicInfo | null
  initialOrders: ResellerBuyerOrdersResponse | null
  initialGrant: string | null
  cartCheckoutId: string | null
  initialOrderId: string | null
  initialSearchOrderId: string | null
}) {
  const router = useRouter()
  const t = norenMessages[locale].orders

  const { exchanging, exchangeError } = useGrantExchange({
    initialGrant,
    cartCheckoutId,
    errorFallback: t.exchangeFailed,
    replacePath: initialGrant && initialOrderId
      ? `/orders/${encodeURIComponent(initialOrderId)}`
      : '/orders',
  })

  const [ordersData, setOrdersData] = useState<ResellerBuyerOrdersResponse | null>(initialOrders)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [searchInput, setSearchInput] = useState(initialSearchOrderId ?? '')
  const [activeSearchOrderId, setActiveSearchOrderId] = useState<string | null>(initialSearchOrderId)
  const [searching, setSearching] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [recentOrders, setRecentOrders] = useState<RecentOrderEntry[]>([])
  const [confirmForget, setConfirmForget] = useState(false)
  const { signOut } = useBuyer()

  useEffect(() => {
    setOrdersData(initialOrders)
  }, [initialOrders])

  useEffect(() => {
    if (ordersData?.orders.length) {
      rememberRecentOrders(ordersData.orders)
    }
    setRecentOrders(readRecentOrders())
  }, [ordersData])

  const fetchOrders = useCallback(async (orderIdQuery: string | null, signal?: AbortSignal) => {
    const qs = new URLSearchParams({ locale })
    if (orderIdQuery) qs.set('orderId', orderIdQuery)
    try {
      const res = await fetch(`/api/orders?${qs}`, { method: 'GET', cache: 'no-store', signal })
      if (res.status === 401) {
        router.refresh()
        return
      }
      const payload = await res.json().catch(() => null) as (ResellerBuyerOrdersResponse & { code?: string }) | null
      if (signal?.aborted) return
      if (!res.ok || !payload || !Array.isArray(payload.orders)) {
        setLoadError(localizedNorenError(locale, payload?.code, t.loadError))
        return
      }
      setLoadError(null)
      setOrdersData(payload)
    } catch {
      if (!signal?.aborted) setLoadError(localizedNorenError(locale, 'upstream_unreachable', t.loadError))
    }
  }, [router, locale, t.loadError])

  const hasOpenOrders = useMemo(
    () => Boolean(ordersData?.pendingCheckouts?.length || ordersData?.orders.some(o => o.status === 'PENDING' || o.status === 'WAITING')),
    [ordersData],
  )

  useEffect(() => {
    if (!hasOpenOrders || signingOut || searching) return
    const controller = new AbortController()
    async function poll() {
      await fetchOrders(activeSearchOrderId, controller.signal)
      if (!controller.signal.aborted) timer = setTimeout(poll, 3000)
    }
    let timer = setTimeout(poll, 3000)
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [hasOpenOrders, signingOut, searching, activeSearchOrderId, fetchOrders])

  async function handleSearchSubmit(event: FormEvent) {
    event.preventDefault()
    if (searching) return
    const trimmed = searchInput.trim() || null
    setSearching(true)
    setActiveSearchOrderId(trimmed)
    try {
      await fetchOrders(trimmed)
      const nextUrl = trimmed ? `/orders?orderId=${encodeURIComponent(trimmed)}` : '/orders'
      window.history.replaceState(null, '', nextUrl)
    } finally {
      setSearching(false)
    }
  }

  async function handleResetSearch() {
    setSearchInput('')
    setActiveSearchOrderId(null)
    setSearching(true)
    try {
      await fetchOrders(null)
      window.history.replaceState(null, '', '/orders')
    } finally {
      setSearching(false)
    }
  }

  async function handleSignOut() {
    setSigningOut(true)
    setLoadError(null)
    try {
      const res = await signOut({ scope: 'current' })
      if (!res.ok) {
        setLoadError(localizedNorenError(locale, res.code, t.actionError))
        return
      }
      setOrdersData(null)
    } finally {
      setSigningOut(false)
    }
  }

  const filteredOrders = useMemo(() => {
    const orders = ordersData?.orders ?? []
    if (statusFilter === 'all') return orders
    if (statusFilter === 'open') {
      return orders.filter(o => o.status === 'PENDING' || o.status === 'WAITING' || o.refundState === 'REQUESTED')
    }
    return orders.filter(o => o.status === statusFilter)
  }, [ordersData?.orders, statusFilter])

  return (
    <Stack gap="lg">
      <Group justify="space-between" align="center" wrap="wrap">
        <Title order={1}>{t.title}</Title>

        {ordersData && (
          <Group gap="sm">
            <Text size="sm" c="dimmed">
              {t.signedInAs}: <strong>{ordersData.email}</strong>
            </Text>
            <Button
              variant="default"
              size="xs"
              leftSection={<LogOut size={14} aria-hidden />}
              loading={signingOut}
              onClick={handleSignOut}
            >
              {t.signOut}
            </Button>
          </Group>
        )}
      </Group>

      {exchanging ? (
        <Paper withBorder radius="md" p="xl" maw={480} mx="auto">
          <Group justify="center" gap="sm">
            <Loader size="sm" />
            <Text size="sm">{t.exchangingGrant}</Text>
          </Group>
        </Paper>
      ) : ordersData ? (
        <Stack gap="md">
          {ordersData.walletAvailableMinor !== null && (
            <Paper component="article" withBorder radius="md" p={{ base: 'md', sm: 'lg' }}>
              <Stack gap="xs">
                <Group justify="space-between" gap="sm">
                  <Text size="sm" fw={500}>{t.walletBalanceLabel}</Text>
                  <Badge variant="default" size="sm">{ordersData.currency}</Badge>
                </Group>
                <Text fz="h2" fw={700} lh={1.2}>
                  {formatPrice(BigInt(ordersData.walletAvailableMinor), ordersData.currency, locale)}
                </Text>
              </Stack>
            </Paper>
          )}

          {!!ordersData.pendingCheckouts?.length && (
            <Stack gap="xs">
              <Title order={2}>{t.pendingCheckouts}</Title>
              <Text c="dimmed" size="sm">{t.resumeCheckoutHint}</Text>
              <PendingCheckoutTable
                labels={{ heading: t.pendingCheckouts, product: t.productLabel, amount: t.amountColumn, status: t.statusColumn, actions: t.actionsColumn }}
                rows={ordersData.pendingCheckouts.map(checkout => ({
                  id: checkout.id,
                  title: checkout.items.map(item => `${item.title} × ${item.quantity}`).join(' · '),
                  description: new Date(checkout.createdAt).toLocaleDateString(locale, { timeZone: 'UTC' }),
                  amount: formatPrice(BigInt(checkout.totalMinor), checkout.currency, locale),
                  status: checkout.state === 'OPEN' ? t.checkoutOpen : t.awaitingPayment,
                  color: 'blue',
                  actions: <CheckoutLink href={checkout.checkoutUrl}>{t.resumeCheckout}</CheckoutLink>,
                }))}
              />
            </Stack>
          )}

          <form onSubmit={handleSearchSubmit}>
            <Group align="end" gap="xs" wrap="wrap">
              <TextInput
                label={t.orderNumber}
                description={t.searchOrderHint}
                placeholder={t.searchOrderPlaceholder}
                leftSection={<Search size={15} aria-hidden />}
                rightSection={
                  searchInput ? (
                    <CloseButton
                      onClick={() => {
                        if (activeSearchOrderId) {
                          void handleResetSearch()
                        } else {
                          setSearchInput('')
                        }
                      }}
                      aria-label={t.clearSearch}
                    />
                  ) : null
                }
                value={searchInput}
                onChange={e => setSearchInput(e.currentTarget.value)}
                flex="1 1 260px"
                maw={420}
              />
              <Button type="submit" variant="default" loading={searching}>
                {t.searchOrderAction}
              </Button>
              {activeSearchOrderId && !searchInput && (
                <Button type="button" variant="subtle" onClick={handleResetSearch} disabled={searching}>
                  {t.clearSearch}
                </Button>
              )}
            </Group>
          </form>

          {hasOpenOrders && (
            <Alert variant="light" icon={<Loader size={15} />}>
              {t.pollingLiveLabel}
            </Alert>
          )}

          {loadError && (
            <Alert color="red" variant="light" role="alert">
              <Group justify="space-between" align="center" gap="sm" wrap="wrap">
                <Text size="sm">{loadError}</Text>
                <Button size="xs" variant="default" onClick={() => void fetchOrders(activeSearchOrderId)}>
                  {t.retryLoad}
                </Button>
              </Group>
            </Alert>
          )}

          {ordersData.orders.length === 0 && !activeSearchOrderId ? (
            !ordersData.pendingCheckouts?.length && (
              <Paper withBorder radius="md" p="xl">
                <EmptyState icon={<BookOpen aria-hidden="true" />} title={t.emptyOrders} description={t.emptyOrdersHint}>
                  <EmptyState.Actions>
                    <Button component={Link} href="/products" variant="default" size="xs">
                      {t.browse}
                    </Button>
                  </EmptyState.Actions>
                </EmptyState>
              </Paper>
            )
          ) : (
            <Stack gap="sm">
              <Group justify="space-between" align="end" wrap="wrap" gap="sm">
                <NativeSelect
                  label={t.filterLabel}
                  size="sm"
                  value={statusFilter}
                  onChange={e => setStatusFilter(e.currentTarget.value as StatusFilter)}
                  data={[
                    { value: 'all', label: t.allStatuses },
                    { value: 'open', label: t.openStatuses },
                    { value: 'DELIVERED', label: t.statusLabel.DELIVERED },
                    { value: 'RELEASED', label: t.statusLabel.RELEASED },
                    { value: 'REFUNDED', label: t.statusLabel.REFUNDED },
                  ]}
                />
                <Text size="xs" c="dimmed">
                  {t.orderCount(filteredOrders.length)}
                </Text>
              </Group>

              {filteredOrders.length === 0 ? (
                <Paper withBorder radius="md" p="xl">
                  <EmptyState
                    icon={<BookOpen aria-hidden="true" />}
                    title={activeSearchOrderId ? t.noOrdersMatchFor(activeSearchOrderId) : t.noOrdersMatch}
                  >
                    <EmptyState.Actions>
                      <Button
                        variant="default"
                        size="xs"
                        onClick={() => {
                          setStatusFilter('all')
                          if (activeSearchOrderId) void handleResetSearch()
                        }}
                      >
                        {t.clearFilter}
                      </Button>
                    </EmptyState.Actions>
                  </EmptyState>
                </Paper>
              ) : (
                <Paper withBorder radius="md" style={{ overflow: 'hidden' }}>
                  <Table horizontalSpacing="md" verticalSpacing="sm">
                    <Table.Thead>
                      <Table.Tr>
                        <Table.Th>{t.productLabel}</Table.Th>
                        <Table.Th visibleFrom="sm">{t.amountColumn}</Table.Th>
                        <Table.Th visibleFrom="sm">{t.statusColumn}</Table.Th>
                        <Table.Th ta="end">{t.actionsColumn}</Table.Th>
                      </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                      {filteredOrders.map(order => (
                        <Table.Tr key={order.id}>
                          <Table.Td>
                            <Stack gap={2}>
                              <Group gap={6} wrap="wrap">
                                <Anchor component={Link} href={`/orders/${order.id}`} fw={600} size="sm">
                                  {order.title}
                                </Anchor>
                                {isAwaitingInput(order) && (
                                  <Badge variant="light" color="orange" size="sm">
                                    {t.needsInputBadge}
                                  </Badge>
                                )}
                              </Group>
                              <Text size="xs" c="dimmed">
                                <time dateTime={order.createdAt} suppressHydrationWarning>
                                  {new Intl.DateTimeFormat(locale, {
                                    dateStyle: 'medium',
                                    timeStyle: 'short',
                                  }).format(new Date(order.createdAt))}
                                </time>
                                {' · '}
                                {t.quantityText(order.quantity)}
                                {order.cartLabel ? ` · ${order.cartLabel}` : ''}
                                {order.accountMask ? ` · ${order.accountMask}` : ''}
                              </Text>
                              <Group gap={6} wrap="wrap" hiddenFrom="sm">
                                <OfferPriceText
                                  minor={order.totalMinor}
                                  currency={order.currency}
                                  size="sm"
                                  fw={400}
                                  showBaseWhenConverted={false}
                                />
                                <Text size="xs" c="dimmed">/</Text>
                                <Text size="sm" c="dimmed">{t.statusLabel[order.status]}</Text>
                                {order.cancelRequested && (order.status === 'PENDING' || order.status === 'WAITING') && (
                                  <Badge variant="light" color="gray" size="xs">
                                    {t.cancelRequestedBadge}
                                  </Badge>
                                )}
                                {order.refundState === 'REQUESTED' && (
                                  <Badge variant="light" color="orange" size="xs">
                                    {t.refundRequested}
                                  </Badge>
                                )}
                              </Group>
                            </Stack>
                          </Table.Td>
                          <Table.Td visibleFrom="sm">
                            <OfferPriceText minor={order.totalMinor} currency={order.currency} size="sm" fw={400} />
                          </Table.Td>
                          <Table.Td visibleFrom="sm">
                            <Group gap={6} wrap="wrap">
                              <Badge variant="light" color={orderStateColor(order.status)}>
                                {t.statusLabel[order.status]}
                              </Badge>
                              {order.cancelRequested && (order.status === 'PENDING' || order.status === 'WAITING') && (
                                <Badge variant="light" color="gray" size="xs">
                                  {t.cancelRequestedBadge}
                                </Badge>
                              )}
                              {order.refundState === 'REQUESTED' && (
                                <Badge variant="light" color="orange" size="xs">
                                  {t.refundRequested}
                                </Badge>
                              )}
                            </Group>
                          </Table.Td>
                          <Table.Td ta="end">
                            <Button
                              component={Link}
                              href={`/orders/${order.id}`}
                              variant={isAwaitingInput(order) ? 'light' : 'default'}
                              color={isAwaitingInput(order) ? 'orange' : undefined}
                            >
                              {t.viewOrder}
                            </Button>
                          </Table.Td>
                        </Table.Tr>
                      ))}
                    </Table.Tbody>
                  </Table>
                </Paper>
              )}
            </Stack>
          )}
        </Stack>
      ) : (
        <Stack gap="lg">
          {exchangeError && (
            <Alert color="orange" variant="light">
              {exchangeError}
            </Alert>
          )}
          <OtpSigninCard locale={locale} store={store} />
          {recentOrders.length > 0 && (
            <Paper withBorder radius="md" p="lg" maw={480} mx="auto" w="100%">
              <Stack gap="sm">
                <Group justify="space-between" align="flex-start" wrap="wrap" gap="xs">
                  <Stack gap={2}>
                    <Title order={2} size="h4">{t.recentOnDeviceTitle}</Title>
                    <Text size="xs" c="dimmed">{t.recentOnDeviceHint}</Text>
                  </Stack>
                  {confirmForget ? (
                    <Group gap="xs">
                      <Button size="xs" variant="default" onClick={() => setConfirmForget(false)}>
                        {norenMessages[locale].account.cancel}
                      </Button>
                      <Button
                        size="xs"
                        color="red"
                        onClick={() => {
                          setConfirmForget(false)
                          forgetRecentOrders()
                          setRecentOrders([])
                        }}
                      >
                        {t.forgetDeviceOrders}
                      </Button>
                    </Group>
                  ) : (
                    <Button
                      size="xs"
                      variant="subtle"
                      color="red"
                      leftSection={<Trash2 size={14} aria-hidden />}
                      onClick={() => setConfirmForget(true)}
                    >
                      {t.forgetDeviceOrders}
                    </Button>
                  )}
                </Group>
                <DataList withDivider>
                  {recentOrders.slice(0, 8).map(entry => (
                    <DataList.Item key={entry.id}>
                      <DataList.ItemLabel>
                        <Text size="sm" fw={600}>{entry.id}</Text>
                        <Text size="xs" c="dimmed">
                          <time dateTime={entry.createdAt} suppressHydrationWarning>
                            {new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(
                              new Date(entry.createdAt),
                            )}
                          </time>
                        </Text>
                      </DataList.ItemLabel>
                      <DataList.ItemValue>
                        <CopyButton value={entry.id}>
                          {({ copied, copy }) => (
                            <Button
                              size="xs"
                              variant={copied ? 'filled' : 'default'}
                              color={copied ? 'teal' : undefined}
                              leftSection={copied ? <Check size={13} aria-hidden /> : <Copy size={13} aria-hidden />}
                              onClick={copy}
                            >
                              {copied ? t.orderIdCopied : t.copyOrderId}
                            </Button>
                          )}
                        </CopyButton>
                      </DataList.ItemValue>
                    </DataList.Item>
                  ))}
                </DataList>
              </Stack>
            </Paper>
          )}
        </Stack>
      )}
    </Stack>
  )
}
