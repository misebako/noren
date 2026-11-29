'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  ActionIcon,
  Alert,
  Anchor,
  Box,
  Button,
  Checkbox,
  Divider,
  EmptyState,
  Flex,
  Grid,
  Group,
  Loader,
  NumberInput,
  Paper,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core'
import type {
  ResellerCatalogResponse,
  ResellerLocale,
} from '@misebako/sdk/schemas'
import { ProductCover } from '@misebako/ui/product-gallery'
import { ArrowLeft, ArrowRight, Check, CircleAlert, ShoppingCart, Trash2 } from 'lucide-react'
import { useCart } from '@/components/checkout/cart-provider'
import { NorenCheckoutAmounts, OfferPriceText } from '@/components/checkout/checkout-amounts'
import { usePromoPreview } from '@/components/checkout/use-promo-preview'
import { useDisplayPrices } from '@/components/layout/display-currency'
import { useBuyer } from '@/components/orders/buyer-provider'
import { useCatalogClock } from '@/components/storefront/product-card'
import { localizedNorenError, norenMessages } from '@/i18n'
import { clearSavedPromo, readSavedPromo, savePromo } from '@/shared/promo-storage'
import { readCartDraftEmail, saveCartDraftEmail } from '@/shared/cart-draft'
import { rememberCartCheckout } from '@/shared/cart-checkout'
import { cartSelection, currentCartQuote, fixedCartRow } from '@/shared/cart-selection'
import {
  isConfigurableItem,
  itemDisplayName,
  itemImages,
  itemVariantTitle,
  productUrl,
} from '@/shared/catalog'

const PLACEHOLDER = '/images/product-placeholder.svg'

export function CartClient({
  catalog,
  locale,
  initialReferralCode = null,
}: {
  catalog: ResellerCatalogResponse
  locale: ResellerLocale
  initialReferralCode?: string | null
}) {
  const { lines, configuredItems, hydrated, setQuantity, remove, removeConfigured } = useCart()
  const { currency, baseCurrency, missingRate } = useDisplayPrices()
  const nowMs = useCatalogClock()

  const t = norenMessages[locale].cart
  const prodT = norenMessages[locale].product
  const storeT = norenMessages[locale].storefront
  const regionT = norenMessages[locale].region
  const itemMap = useMemo(() => new Map(catalog.items.map(i => [i.skuId, i])), [catalog.items])

  const [unchecked, setUnchecked] = useState<string[]>([])
  const [email, setEmail] = useState('')
  const [promoCodeInput, setPromoCodeInput] = useState('')
  const [referralCode, setReferralCode] = useState(initialReferralCode ?? '')
  const [confirmRemoveQuoteId, setConfirmRemoveQuoteId] = useState<string | null>(null)
  const [removingQuoteId, setRemovingQuoteId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const { session: buyerSession } = useBuyer()
  const emailTouchedRef = useRef(false)
  useEffect(() => {
    if (buyerSession?.email && !emailTouchedRef.current && !email) {
      setEmail(buyerSession.email)
    }
  }, [buyerSession?.email])

  useEffect(() => {
    const saved = readSavedPromo()
    if (saved) setPromoCodeInput(prev => prev || saved)
    const savedEmail = readCartDraftEmail()
    if (savedEmail) {
      emailTouchedRef.current = true
      setEmail(savedEmail)
    }
  }, [])

  // Back from the hosted checkout page can restore this page from the
  // back/forward cache with the submit still spinning.
  useEffect(() => {
    function handlePageShow(event: PageTransitionEvent) {
      if (event.persisted) setBusy(false)
    }
    window.addEventListener('pageshow', handlePageShow)
    return () => window.removeEventListener('pageshow', handlePageShow)
  }, [])

  useEffect(() => {
    if (initialReferralCode && !referralCode) {
      setReferralCode(initialReferralCode)
    }
  }, [initialReferralCode, referralCode])

  const uncheckedSet = useMemo(() => new Set(unchecked), [unchecked])

  const fixedRows = useMemo(
    () => lines.map(line => fixedCartRow(line, itemMap.get(line.skuId), nowMs)),
    [lines, itemMap, nowMs],
  )
  const selection = useMemo(
    () => cartSelection(fixedRows, configuredItems, uncheckedSet, nowMs),
    [fixedRows, configuredItems, uncheckedSet, nowMs],
  )
  const { items: selectedCheckoutItems, subtotal: subtotalMinor, totalUnits, selectedCount: totalSelectedCount } = selection
  const totalSelectableCount = selection.selectableKeys.length
  const allSelected = totalSelectableCount > 0 && totalSelectedCount === totalSelectableCount

  const promoPreviewState = usePromoPreview({
    items: selectedCheckoutItems,
    promoCode: promoCodeInput,
    email,
    enabled: selectedCheckoutItems.length > 0,
  })

  function toggleAll(checked: boolean) {
    setUnchecked(checked ? [] : selection.selectableKeys)
  }

  function toggleKey(key: string, checked: boolean) {
    setUnchecked(prev => (checked ? prev.filter(item => item !== key) : [...new Set([...prev, key])]))
  }

  async function handleRemoveConfigured(priceRequestId: string) {
    if (removingQuoteId || busy) return
    setRemovingQuoteId(priceRequestId)
    setError(null)
    try {
      const res = await removeConfigured(priceRequestId)
      if (!res.ok) {
        setError(localizedNorenError(locale, res.code, t.removeConfiguredError))
        return
      }
      setConfirmRemoveQuoteId(null)
    } finally {
      setRemovingQuoteId(null)
    }
  }

  async function handleCheckout(event: FormEvent) {
    event.preventDefault()
    if (busy || subtotalMinor === null) return
    if (selectedCheckoutItems.length === 0) {
      setError(localizedNorenError(locale, 'cart_empty', t.unavailable))
      return
    }
    setBusy(true)
    setError(null)

    try {
      const cartCheckoutId = crypto.randomUUID()
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': cartCheckoutId,
        },
        body: JSON.stringify({
          items: selectedCheckoutItems,
          cartCheckoutId,
          ...(promoPreviewState.value ? { promoCode: promoPreviewState.value.promoCode } : {}),
          ...(catalog.store.affiliateEnabled && referralCode.trim()
            ? { referralCode: referralCode.trim().toUpperCase() }
            : {}),
          ...(email.trim() ? { email: email.trim() } : {}),
          locale,
          currency,
        }),
      })
      const payload = await res.json().catch(() => ({})) as { checkoutUrl?: string; code?: string }
      if (!res.ok || !payload.checkoutUrl) {
        setError(localizedNorenError(locale, payload.code, prodT.checkoutError))
        setBusy(false)
        return
      }
      rememberCartCheckout(cartCheckoutId, selectedCheckoutItems)
      window.location.assign(payload.checkoutUrl)
    } catch {
      setError(prodT.checkoutError)
      setBusy(false)
    }
  }

  if (!hydrated && lines.length === 0 && configuredItems.length === 0) {
    return (
      <Stack gap="lg">
        <Title order={1}>{t.title}</Title>
        <Group justify="center" py="xl" role="status">
          <Loader size="sm" />
        </Group>
      </Stack>
    )
  }

  if (lines.length === 0 && configuredItems.length === 0) {
    return (
      <Stack gap="lg">
        <Title order={1}>{t.title}</Title>
        <Paper withBorder p="xl">
          <EmptyState icon={<ShoppingCart aria-hidden="true" />} title={t.empty} description={t.emptyHint}>
            <EmptyState.Actions>
              <Button component={Link} href="/products" variant="default">
                {t.browse}
              </Button>
            </EmptyState.Actions>
          </EmptyState>
        </Paper>
      </Stack>
    )
  }

  const effectiveTotalMinor = promoPreviewState.value ? BigInt(promoPreviewState.value.totalMinor) : subtotalMinor
  const promoHasError = Boolean(promoCodeInput.trim() && promoPreviewState.errorCode)
  const promoVerified = Boolean(promoCodeInput.trim() && promoPreviewState.value?.promoCode)
  const checkoutBlockedByPromo = Boolean(promoCodeInput.trim() && (promoPreviewState.loading || promoPreviewState.errorCode))

  return (
    <Stack gap="lg">
      <Title order={1}>{t.title}</Title>

      {error && (
        <Alert color="red" variant="light" role="alert">
          {error}
        </Alert>
      )}

      <Grid gap={{ base: 'md', sm: 'xl' }}>
        <Grid.Col span={{ base: 12, sm: 7, md: 8 }}>
          <Stack component="section" aria-label={t.items} gap="md">
            <Paper withBorder radius="md" px={{ base: 'md', md: 'lg' }}>
              {totalSelectableCount > 0 && (
                <>
                  <Checkbox
                    my="md"
                    label={t.selectAll}
                    checked={allSelected}
                    indeterminate={totalSelectedCount > 0 && !allSelected}
                    disabled={busy}
                    onChange={e => toggleAll(e.currentTarget.checked)}
                  />
                  <Divider />
                </>
              )}

              <Box component="ul" m={0} p={0} style={{ listStyle: 'none' }}>
                {configuredItems.map((ci, index) => {
                  const key = `q:${ci.priceRequestId}`
                  const expired = !currentCartQuote(ci, nowMs)
                  const catalogItem = itemMap.get(ci.skuId)
                  const imgs = catalogItem ? itemImages(catalogItem) : []
                  const href = catalogItem ? productUrl(catalogItem) : `/products/${encodeURIComponent(ci.skuId)}`
                  const replaceHref = `${href}${href.includes('?') ? '&' : '?'}replaceQuote=${encodeURIComponent(ci.priceRequestId)}`
                  const expiryStr = new Intl.DateTimeFormat(locale, { timeStyle: 'short' }).format(new Date(ci.expiresAt))

                  return (
                    <li key={key}>
                      {index > 0 && <Divider />}
                      <Group py="md" align="start" wrap="nowrap" gap="sm">
                        <Checkbox
                          aria-label={t.select(ci.title)}
                          checked={!expired && !uncheckedSet.has(key)}
                          disabled={expired || busy}
                          onChange={e => toggleKey(key, e.currentTarget.checked)}
                        />
                        <Box w={{ base: 60, md: 82 }} bdrs="sm" style={{ overflow: 'hidden', flexShrink: 0 }}>
                          <ProductCover image={imgs[0]} title={ci.title} ratio={1} placeholderSrc={PLACEHOLDER} />
                        </Box>
                        <Stack flex={1} miw={0} gap="xs">
                          <Flex gap={{ base: 2, xs: 'md' }} justify="space-between" align="start" direction={{ base: 'column', xs: 'row' }}>
                            <Anchor component={Link} href={href} c="inherit" fw={600}>
                              {ci.title}
                            </Anchor>
                            <OfferPriceText minor={ci.total} size="md" fw={700} align="flex-end" />
                          </Flex>
                          <Stack gap={2}>
                            {ci.cartLabel && (
                              <Text size="sm" fw={500} style={{ overflowWrap: 'anywhere' }}>
                                {ci.cartLabel}
                              </Text>
                            )}
                            {ci.accountMask && (
                              <Text size="xs" c="dimmed" style={{ overflowWrap: 'anywhere' }}>
                                {ci.accountMask}
                              </Text>
                            )}
                            <Text size="xs" c={expired ? 'orange' : 'dimmed'}>
                              {expired ? t.expiredBadge : t.validUntilLabel(expiryStr)}
                            </Text>
                          </Stack>
                          <Group gap="xs">
                            <Text size="sm" c="dimmed">{norenMessages[locale].orders.quantityText(1)}</Text>
                            {catalogItem && (
                              <Anchor component={Link} size="sm" href={replaceHref}>
                                {t.reQuote}
                              </Anchor>
                            )}
                            {confirmRemoveQuoteId === ci.priceRequestId ? (
                              <Group gap="xs">
                                <Button
                                  size="xs"
                                  variant="default"
                                  disabled={busy || removingQuoteId === ci.priceRequestId}
                                  onClick={() => setConfirmRemoveQuoteId(null)}
                                >
                                  {norenMessages[locale].account.cancel}
                                </Button>
                                <Button
                                  size="xs"
                                  color="red"
                                  loading={removingQuoteId === ci.priceRequestId}
                                  disabled={busy}
                                  onClick={() => void handleRemoveConfigured(ci.priceRequestId)}
                                >
                                  {t.remove}
                                </Button>
                              </Group>
                            ) : (
                              <ActionIcon
                                size="input-sm"
                                variant="subtle"
                                color="gray"
                                aria-label={t.removeItemAria(ci.title)}
                                disabled={busy || removingQuoteId !== null}
                                onClick={() => setConfirmRemoveQuoteId(ci.priceRequestId)}
                              >
                                <Trash2 size={17} aria-hidden="true" />
                              </ActionIcon>
                            )}
                          </Group>
                        </Stack>
                      </Group>
                    </li>
                  )
                })}

                {fixedRows.map(({ line, item, stale, maxQty, overLimit, subtotal }, index) => {
                  const key = `s:${line.skuId}`
                  const listIndex = configuredItems.length + index
                  const available = maxQty > 0
                  const stockHintId = `cart-stock-${index}`
                  const imgs = item ? itemImages(item) : []
                  const displayName = item ? itemDisplayName(item) : t.unavailable
                  const variantName = item ? itemVariantTitle(item) : null
                  const rowTitle = item && item.productName && variantName && variantName.trim().toLowerCase() !== item.productName.trim().toLowerCase()
                    ? `${item.productName} - ${variantName}`
                    : displayName
                  return (
                    <li key={key}>
                      {listIndex > 0 && <Divider />}
                      <Group py="md" align="start" wrap="nowrap" gap="sm">
                        <Checkbox
                          aria-label={t.select(rowTitle)}
                          checked={available && !uncheckedSet.has(key)}
                          disabled={!available || busy}
                          onChange={e => toggleKey(key, e.currentTarget.checked)}
                        />
                        <Box w={{ base: 60, md: 82 }} bdrs="sm" style={{ overflow: 'hidden', flexShrink: 0 }}>
                          <ProductCover image={imgs[0]} title={rowTitle} ratio={1} placeholderSrc={PLACEHOLDER} />
                        </Box>
                        <Stack flex={1} miw={0} gap="xs">
                          <Flex gap={{ base: 2, xs: 'md' }} justify="space-between" align="start" direction={{ base: 'column', xs: 'row' }}>
                            {item ? (
                              <Anchor component={Link} href={productUrl(item)} c="inherit" fw={600}>
                                {rowTitle}
                              </Anchor>
                            ) : (
                              <Text fw={600} c="red">{rowTitle}</Text>
                            )}
                            {subtotal !== null ? (
                              <OfferPriceText minor={subtotal.toString()} size="md" fw={700} align="flex-end" />
                            ) : (
                              <Text size="sm" c="dimmed">—</Text>
                            )}
                          </Flex>
                          {item && stale && (
                            <Text size="sm" c="orange">{storeT.stalePriceLabel}</Text>
                          )}
                          {item && !stale && !available && (
                            <Text size="sm" c="dimmed">{isConfigurableItem(item) || item.retailUnitMinor === null ? t.unavailable : storeT.outOfStock}</Text>
                          )}
                          {overLimit && (
                            <Text size="sm" c="red" id={stockHintId}>{t.maxStockHint(maxQty)}</Text>
                          )}
                          <Group gap="xs">
                            <NumberInput
                              min={1}
                              max={Math.max(1, maxQty)}
                              clampBehavior="none"
                              value={line.quantity}
                              disabled={!available || busy}
                              w={96}
                              size="sm"
                              allowDecimal={false}
                              allowNegative={false}
                              aria-label={t.quantityAria(rowTitle)}
                              aria-invalid={overLimit || undefined}
                              aria-describedby={overLimit ? stockHintId : undefined}
                              onChange={val => {
                                const num = typeof val === 'number' ? val : Number(val)
                                if (Number.isSafeInteger(num) && num >= 1) {
                                  setQuantity(line.skuId, num)
                                }
                              }}
                            />
                            {overLimit && (
                              <Button size="xs" variant="light" disabled={busy} onClick={() => setQuantity(line.skuId, maxQty)}>
                                {t.adjustQuantity(maxQty)}
                              </Button>
                            )}
                            <ActionIcon
                              size="input-sm"
                              variant="subtle"
                              color="gray"
                              aria-label={t.removeItemAria(rowTitle)}
                              disabled={busy}
                              onClick={() => remove(line.skuId)}
                            >
                              <Trash2 size={17} aria-hidden="true" />
                            </ActionIcon>
                          </Group>
                        </Stack>
                      </Group>
                    </li>
                  )
                })}
              </Box>
            </Paper>
            <Anchor component={Link} href="/products" size="sm" w="fit-content">
              <Group gap={6}>
                <ArrowLeft size={15} aria-hidden="true" />
                {t.browse}
              </Group>
            </Anchor>
          </Stack>
        </Grid.Col>

        <Grid.Col span={{ base: 12, sm: 5, md: 4 }}>
          <Paper
            component="aside"
            aria-labelledby="cart-summary"
            withBorder
            radius="md"
            p={{ base: 'md', md: 'lg' }}
            pos={{ sm: 'sticky' }}
            top="var(--mantine-spacing-lg)"
          >
            <form onSubmit={handleCheckout}>
              <Stack gap="md">
                <Group justify="space-between" align="baseline" gap="xs">
                  <Title order={2} size="h3" id="cart-summary">{t.summary}</Title>
                  <Text size="sm" c="dimmed">{t.count(totalUnits)}</Text>
                </Group>

                <Divider />

                {effectiveTotalMinor === null ? (
                  <Alert color="orange" variant="light" role="status">{t.reviewQuantities}</Alert>
                ) : <NorenCheckoutAmounts
                  calculator
                  total={effectiveTotalMinor}
                  currency={baseCurrency}
                  reviewed={false}
                  discount={promoPreviewState.value
                    ? { code: promoPreviewState.value.promoCode, savings: BigInt(promoPreviewState.value.discountMinor) }
                    : undefined}
                />}

                <TextInput
                  label={t.promoCodeLabel}
                  placeholder={t.promoPlaceholder}
                  maxLength={48}
                  autoComplete="off"
                  spellCheck={false}
                  value={promoCodeInput}
                  disabled={busy || selectedCheckoutItems.length === 0}
                  error={promoHasError ? localizedNorenError(locale, promoPreviewState.errorCode, localizedNorenError(locale, 'promo_unavailable', prodT.checkoutError)) : undefined}
                  description={promoPreviewState.loading ? t.checkingPromo : undefined}
                  classNames={{ input: promoVerified ? 'promo-verified' : undefined }}
                  rightSection={
                    promoHasError ? (
                      <CircleAlert size={16} aria-hidden="true" />
                    ) : promoVerified ? (
                      <Check size={18} color="var(--mantine-color-teal-text)" aria-label={t.validPromo} role="img" />
                    ) : undefined
                  }
                  onChange={e => {
                    const val = e.currentTarget.value
                    setPromoCodeInput(val)
                    clearSavedPromo()
                    savePromo(val)
                    setError(null)
                  }}
                />

                <TextInput
                  type="email"
                  label={prodT.optionalEmailLabel}
                  description={prodT.optionalEmailHint}
                  placeholder={norenMessages[locale].orders.emailPlaceholder}
                  value={email}
                  onChange={e => {
                    const val = e.currentTarget.value
                    emailTouchedRef.current = true
                    setEmail(val)
                    saveCartDraftEmail(val)
                  }}
                  maxLength={254}
                  disabled={busy}
                />

                {catalog.store.affiliateEnabled && (
                  <TextInput
                    label={t.referralCodeLabel}
                    placeholder={t.referralPlaceholder}
                    description={
                      initialReferralCode && referralCode.trim().toUpperCase() === initialReferralCode
                        ? t.referralAppliedNote(initialReferralCode)
                        : undefined
                    }
                    value={referralCode}
                    onChange={e => setReferralCode(e.currentTarget.value)}
                    maxLength={32}
                    disabled={busy}
                  />
                )}

                <Button
                  type="submit"
                  fullWidth
                  loading={busy}
                  disabled={selectedCheckoutItems.length === 0 || checkoutBlockedByPromo}
                  rightSection={<ArrowRight size={16} aria-hidden />}
                >
                  {busy ? t.checkoutBusy : t.checkout}
                </Button>
              </Stack>
            </form>
          </Paper>
        </Grid.Col>
      </Grid>

      {missingRate && (
        <Text size="sm" c="dimmed">
          {regionT.missingRate(currency, baseCurrency)}
        </Text>
      )}
    </Stack>
  )
}
