'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  Alert,
  Anchor,
  Box,
  Breadcrumbs,
  Button,
  Grid,
  Group,
  Modal,
  NumberInput,
  Paper,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core'
import { richTextSchema } from '@misebako/sdk/rich-text'
import type {
  ResellerCatalogItem,
  ResellerCatalogResponse,
  ResellerLocale,
} from '@misebako/sdk/schemas'
import { DeliveryNote } from '@misebako/ui/delivery-note'
import { PromoCodeInput } from '@misebako/ui/cart'
import { RichContent } from '@misebako/ui/rich-text'
import { ArrowRight, Check } from 'lucide-react'
import { CartItemBadge, useCart } from '@/components/checkout/cart-provider'
import { NorenCheckoutAmounts, OfferPriceText } from '@/components/checkout/checkout-amounts'
import { QuoteCheckoutModal } from '@/components/checkout/quote-checkout-modal'
import { usePromoPreview } from '@/components/checkout/use-promo-preview'
import { useDisplayPrices } from '@/components/layout/display-currency'
import { useBuyer } from '@/components/orders/buyer-provider'
import { localizedNorenError, norenMessages } from '@/i18n'
import { CART_MAX_QTY } from '@/shared/cart-codec'
import { clearSavedPromo, readSavedPromo } from '@/shared/promo-storage'
import {
  isAvailableForOrder,
  isConfigurableItem,
  isOfferStale,
  itemDisplayName,
  itemImages,
  itemVariantTitle,
  deliveryKind,
  productUrl,
  quantityLimit,
  splitVariantOptionsAndModes,
} from '@/shared/catalog'
import { StockBadge, useCatalogClock } from './product-card'
import { ProductGallery } from './product-gallery'

export function ProductDetails({
  variants,
  activeItem,
  catalog,
  locale,
  initialImageId,
  initialReferralCode = null,
  replacePriceRequestId = null,
  initialQty = null,
}: {
  variants: ResellerCatalogItem[]
  activeItem: ResellerCatalogItem
  catalog: ResellerCatalogResponse
  locale: ResellerLocale
  initialImageId?: string | null
  initialReferralCode?: string | null
  replacePriceRequestId?: string | null
  initialQty?: string | null
}) {
  const { add, countFor, hydrated } = useCart()
  const { baseCurrency, currency, missingRate } = useDisplayPrices()
  const nowMs = useCatalogClock()
  const prodT = norenMessages[locale].product
  const storeT = norenMessages[locale].storefront
  const cartT = norenMessages[locale].cart
  const regionT = norenMessages[locale].region
  const navT = norenMessages[locale].nav

  const inCartCount = countFor(activeItem.skuId)

  const configurable = isConfigurableItem(activeItem)
  const stale = activeItem.priceUnavailable || (nowMs !== null && isOfferStale(activeItem, nowMs))
  const available = !stale && isAvailableForOrder(activeItem)
  const purchaseReady = hydrated && available
  const maxQty = Math.max(1, quantityLimit(activeItem))
  const parsedInitialQty = initialQty && /^(?:[1-9]\d?|100)$/.test(initialQty)
    ? Math.min(Number(initialQty), maxQty)
    : null

  const [qty, setQty] = useState<number | string>(() => (parsedInitialQty && !configurable ? parsedInitialQty : 1))
  const [cartNotice, setCartNotice] = useState<{ color: 'teal' | 'orange'; text: string } | null>(null)
  const [fixedModalOpen, setFixedModalOpen] = useState(() => Boolean(parsedInitialQty !== null && !configurable && available))
  const [quoteModalOpen, setQuoteModalOpen] = useState(() => Boolean((replacePriceRequestId || parsedInitialQty !== null) && configurable && available))

  const [email, setEmail] = useState('')
  const [promoCodeInput, setPromoCodeInput] = useState('')
  const [referralCode, setReferralCode] = useState(initialReferralCode ?? '')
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
  }, [])

  const prevSkuRef = useRef(activeItem.skuId)
  useEffect(() => {
    if (prevSkuRef.current === activeItem.skuId) return
    prevSkuRef.current = activeItem.skuId
    setQty(1)
    setCartNotice(null)
    setError(null)
    setPromoCodeInput('')
    setFixedModalOpen(false)
    setQuoteModalOpen(false)
  }, [activeItem.skuId])

  useEffect(() => {
    const url = new URL(window.location.href)
    let changed = false
    if (replacePriceRequestId && configurable && available) {
      setQuoteModalOpen(true)
      if (url.searchParams.has('replaceQuote')) {
        url.searchParams.delete('replaceQuote')
        changed = true
      }
    }
    if (parsedInitialQty !== null && available && url.searchParams.has('qty')) {
      url.searchParams.delete('qty')
      changed = true
    }
    if (changed) {
      window.history.replaceState(window.history.state, '', url.pathname + url.search)
    }
  }, [replacePriceRequestId, parsedInitialQty, configurable, available])

  useEffect(() => {
    if (initialReferralCode && !referralCode) {
      setReferralCode(initialReferralCode)
    }
  }, [initialReferralCode, referralCode])

  const title = itemDisplayName(activeItem)
  const images = useMemo(() => itemImages(activeItem), [activeItem])
  const parsedDetails = useMemo(() => richTextSchema.safeParse(activeItem.details), [activeItem.details])
  const { options, modes } = useMemo(
    () => splitVariantOptionsAndModes(variants, activeItem.optionKey ?? activeItem.skuId),
    [variants, activeItem.optionKey, activeItem.skuId],
  )

  const qtyNum = typeof qty === 'number' ? qty : Number(qty)
  const validQty = Number.isInteger(qtyNum) && qtyNum >= 1 && qtyNum <= maxQty
  const qtyOverMax = Number.isFinite(qtyNum) && qtyNum > maxQty
  const cartCap = Math.max(1, Math.min(CART_MAX_QTY, maxQty))
  const cartRemaining = Math.max(0, cartCap - inCartCount)
  const qtyHint = hydrated && inCartCount > 0
    ? (cartRemaining > 0 ? prodT.cartRemaining(cartRemaining, inCartCount) : prodT.cartLimitReached(inCartCount))
    : undefined
  const unitMinorBig = activeItem.retailUnitMinor !== null ? BigInt(activeItem.retailUnitMinor) : null
  const lineTotalBig = unitMinorBig !== null && validQty ? unitMinorBig * BigInt(qtyNum) : null

  const fixedModalItems = useMemo(
    () => (validQty ? [{ skuId: activeItem.skuId, quantity: qtyNum }] : []),
    [activeItem.skuId, validQty, qtyNum],
  )
  const promoPreviewState = usePromoPreview({
    items: fixedModalItems,
    promoCode: promoCodeInput,
    email,
    enabled: fixedModalOpen && !configurable && available && validQty,
  })

  function handleAddToCart() {
    if (!available || configurable || !validQty) return
    if (qtyNum > cartRemaining) {
      setCartNotice({
        color: 'orange',
        text: inCartCount === 0
          ? prodT.cartLimit(cartCap)
          : cartRemaining > 0
            ? prodT.cartRemaining(cartRemaining, inCartCount)
            : prodT.cartLimitReached(inCartCount),
      })
      return
    }
    const res = add(activeItem.skuId, qtyNum, maxQty)
    if (res.added > 0) {
      setCartNotice({ color: 'teal', text: prodT.addedToCart })
    } else if (res.reason === 'full') {
      setCartNotice({ color: 'orange', text: cartT.full })
    } else {
      setCartNotice({ color: 'orange', text: prodT.cartLimit(maxQty) })
    }
  }

  async function handleFixedDirectCheckout(event: FormEvent) {
    event.preventDefault()
    if (!available || busy || configurable || !validQty) return
    setBusy(true)
    setError(null)

    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': crypto.randomUUID(),
        },
        body: JSON.stringify({
          items: [{ skuId: activeItem.skuId, quantity: qtyNum }],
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
      clearSavedPromo()
      window.location.assign(payload.checkoutUrl)
    } catch {
      setError(prodT.checkoutError)
      setBusy(false)
    }
  }

  const effectiveModalTotal = promoPreviewState.value
    ? BigInt(promoPreviewState.value.totalMinor)
    : (lineTotalBig ?? 0n)
  const promoHasError = Boolean(promoCodeInput.trim() && promoPreviewState.errorCode)
  const promoVerified = Boolean(promoCodeInput.trim() && promoPreviewState.value?.promoCode)
  const checkoutBlockedByPromo = Boolean(promoCodeInput.trim() && (promoPreviewState.loading || promoPreviewState.errorCode))

  return (
    <Stack gap="lg">
      <Breadcrumbs>
        <Anchor component={Link} href="/products">
          {navT.products}
        </Anchor>
        {activeItem.categorySlug && activeItem.categoryName && (
          <Anchor component={Link} href={`/products?category=${encodeURIComponent(activeItem.categorySlug)}`}>
            {activeItem.categoryName}
          </Anchor>
        )}
        <Text component="span" fz="inherit" c="dimmed" aria-current="page" lineClamp={1}>
          {title}
        </Text>
      </Breadcrumbs>

      {stale && (
        <Alert color="orange" variant="light">
          {prodT.stalePriceNotice}
        </Alert>
      )}

      <Grid gap={{ base: 'lg', md: 'xl' }}>
        <Grid.Col span={{ base: 12, sm: 5 }}>
          <ProductGallery
            href={productUrl(activeItem)}
            images={images}
            alt={title}
            locale={locale}
            initialImageId={initialImageId}
          />
        </Grid.Col>

        <Grid.Col span={{ base: 12, sm: 7 }}>
          <Stack gap="lg" pos={{ sm: 'sticky' }} top="var(--mantine-spacing-lg)">
            <Stack gap="xs" align="start">
              <StockBadge item={activeItem} locale={locale} nowMs={nowMs} />
              <Title order={1}>{title}</Title>
            </Stack>

            {activeItem.description && (
              <Text c="dimmed" style={{ whiteSpace: 'pre-line' }}>
                {activeItem.description}
              </Text>
            )}

            {options.length > 1 && (
              <Stack gap={6}>
                <Text fw={500} size="sm">
                  {prodT.variant}
                </Text>
                <Group gap="xs" wrap="wrap" component="nav" aria-label={prodT.variant}>
                  {options.map(option => {
                    const active = (option.optionKey ?? option.skuId) === (activeItem.optionKey ?? activeItem.skuId)
                    const vAvailable = isAvailableForOrder(option)
                    return (
                      <Button
                        key={option.skuId}
                        component={Link}
                        href={productUrl(option)}
                        scroll={false}
                        variant={active ? 'light' : 'default'}
                        aria-current={active ? 'true' : undefined}
                        style={!vAvailable && !active ? { opacity: 0.65 } : undefined}
                      >
                        {itemVariantTitle(option)}
                      </Button>
                    )
                  })}
                </Group>
              </Stack>
            )}

            {modes.length > 1 && (
              <Stack gap={6}>
                <Text size="sm" fw={500}>
                  {prodT.purchaseModeLabel}
                </Text>
                <Group gap="xs" wrap="wrap" component="nav" aria-label={prodT.purchaseModeLabel}>
                  {modes.map(modeVariant => {
                    const active = modeVariant.skuId === activeItem.skuId
                    const vAvailable = isAvailableForOrder(modeVariant)
                    return (
                      <Button
                        key={modeVariant.skuId}
                        component={Link}
                        href={productUrl(modeVariant)}
                        scroll={false}
                        variant={active ? 'light' : 'default'}
                        aria-current={active ? 'page' : undefined}
                        style={!vAvailable && !active ? { opacity: 0.65 } : undefined}
                      >
                        {prodT.fulfillmentMode[modeVariant.fulfillmentMode]}
                      </Button>
                    )
                  })}
                </Group>
              </Stack>
            )}

            <Paper withBorder radius="md" p={{ base: 'md', sm: 'lg' }} className="misebako-buy-panel">
              <Stack gap="md">
                {activeItem.retailUnitMinor !== null ? (
                  <Stack gap={4}>
                    <OfferPriceText
                      minor={activeItem.retailUnitMinor}
                      compareAtMinor={activeItem.compareAtUnitMinor}
                      size="xl"
                      fw={700}
                      showSavingsBadge
                    />
                    {!configurable && !stale && activeItem.priceUntil && (
                      <Text size="xs" c="dimmed">
                        {storeT.priceValidUntil(
                          new Intl.DateTimeFormat(locale, { timeStyle: 'short' }).format(new Date(activeItem.priceUntil)),
                        )}
                      </Text>
                    )}
                  </Stack>
                ) : (
                  <Text size="md" fw={600}>
                    {storeT.dynamicPriceLabel}
                  </Text>
                )}

                <DeliveryNote kind={deliveryKind(activeItem)}>{prodT.delivery[deliveryKind(activeItem)]}</DeliveryNote>

                {!configurable ? (
                  <Stack gap="sm">
                    <Group align="end" justify="space-between" wrap="wrap" gap="md">
                      <NumberInput
                        label={prodT.quantity}
                        min={1}
                        max={maxQty}
                        clampBehavior="none"
                        allowDecimal={false}
                        allowNegative={false}
                        value={qty}
                        disabled={!purchaseReady}
                        maw={320}
                        styles={{ wrapper: { width: 110 } }}
                        inputWrapperOrder={['label', 'input', 'description', 'error']}
                        description={qtyHint}
                        error={qtyOverMax ? prodT.quantityOverMax(maxQty) : undefined}
                        onChange={val => {
                          setQty(val)
                          setCartNotice(null)
                        }}
                      />

                      {validQty && qtyNum > 1 && lineTotalBig !== null && (
                        <Stack gap={2} align="flex-end">
                          <Text size="xs" c="dimmed">{prodT.total}</Text>
                          <OfferPriceText minor={lineTotalBig} size="xl" fw={700} align="flex-end" />
                        </Stack>
                      )}
                    </Group>

                    <Group grow maw={420}>
                      <Button
                        variant="default"
                        disabled={!purchaseReady || !validQty}
                        onClick={handleAddToCart}
                      >
                        {prodT.addToCart}
                      </Button>
                      <Button
                        disabled={!purchaseReady || !validQty}
                        onClick={() => {
                          setError(null)
                          setFixedModalOpen(true)
                        }}
                        rightSection={<ArrowRight size={16} aria-hidden />}
                      >
                        {prodT.checkoutNow}
                      </Button>
                    </Group>

                    {cartNotice && (cartNotice.color === 'teal' ? (
                      <Group gap="xs" role="status">
                        <Check size={16} color="var(--mantine-color-teal-text)" aria-hidden="true" />
                        <Text size="sm">{cartNotice.text}</Text>
                        <Anchor component={Link} href="/cart" size="sm" fw={500}>
                          {cartT.viewCart}
                        </Anchor>
                      </Group>
                    ) : (
                      <Text size="sm" c="red" role="alert">
                        {cartNotice.text}
                      </Text>
                    ))}
                  </Stack>
                ) : (
                  <Stack gap="sm">
                    <Button
                      w="fit-content"
                      disabled={!purchaseReady}
                      rightSection={<ArrowRight size={16} aria-hidden />}
                      onClick={() => setQuoteModalOpen(true)}
                    >
                      {prodT.configureAndQuote}
                    </Button>
                    {cartNotice ? (
                      cartNotice.color === 'teal' ? (
                        <Group gap="xs" role="status">
                          <Check size={16} color="var(--mantine-color-teal-text)" aria-hidden="true" />
                          <Text size="sm">{cartNotice.text}</Text>
                          <Anchor component={Link} href="/cart" size="sm" fw={500}>
                            {cartT.viewCart}
                          </Anchor>
                        </Group>
                      ) : (
                        <Text size="sm" c="red" role="alert">
                          {cartNotice.text}
                        </Text>
                      )
                    ) : (
                      <CartItemBadge locale={locale} skuId={activeItem.skuId} />
                    )}
                  </Stack>
                )}
              </Stack>
            </Paper>
          </Stack>
        </Grid.Col>
      </Grid>

      {missingRate && (
        <Text size="sm" c="dimmed">
          {regionT.missingRate(currency, baseCurrency)}
        </Text>
      )}

      {parsedDetails.success && (
        <Paper component="section" withBorder p={{ base: 'md', sm: 'xl' }} aria-labelledby="product-details">
          <Title id="product-details" order={2} size="h3" mb="md">
            {prodT.productDetails}
          </Title>
          <Box maw="78ch">
            <RichContent value={parsedDetails.data} lang={locale} />
          </Box>
        </Paper>
      )}

      {!configurable && lineTotalBig !== null && (
        <Modal
          opened={fixedModalOpen}
          onClose={() => { if (!busy) setFixedModalOpen(false) }}
          title={title}
          centered
          closeButtonProps={{ 'aria-label': navT.close, disabled: busy }}
        >
          <form onSubmit={handleFixedDirectCheckout}>
            <Stack gap="md">
              <Group justify="space-between">
                <Text size="sm" c="dimmed">
                  {itemVariantTitle(activeItem)} × {qtyNum}
                </Text>
              </Group>

              <NorenCheckoutAmounts
                total={effectiveModalTotal}
                currency={baseCurrency}
                reviewed={false}
                discount={promoPreviewState.value
                  ? { code: promoPreviewState.value.promoCode, savings: BigInt(promoPreviewState.value.discountMinor) }
                  : undefined}
              />

              <PromoCodeInput
                label={cartT.promoCodeLabel}
                placeholder={cartT.promoPlaceholder}
                value={promoCodeInput}
                disabled={busy}
                error={promoHasError ? localizedNorenError(locale, promoPreviewState.errorCode, localizedNorenError(locale, 'promo_unavailable', prodT.checkoutError)) : undefined}
                checking={promoPreviewState.loading}
                checkingLabel={cartT.checkingPromo}
                verified={promoVerified}
                verifiedLabel={cartT.validPromo}
                onChange={val => {
                  setPromoCodeInput(val)
                  if (!val.trim()) clearSavedPromo()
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
                  emailTouchedRef.current = true
                  setEmail(e.currentTarget.value)
                }}
                maxLength={254}
                disabled={busy}
              />

              {catalog.store.affiliateEnabled && (
                <TextInput
                  label={cartT.referralCodeLabel}
                  placeholder={cartT.referralPlaceholder}
                  description={
                    initialReferralCode && referralCode.trim().toUpperCase() === initialReferralCode
                      ? cartT.referralAppliedNote(initialReferralCode)
                      : undefined
                  }
                  value={referralCode}
                  onChange={e => setReferralCode(e.currentTarget.value)}
                  maxLength={64}
                  disabled={busy}
                />
              )}

              {error && (
                <Alert color="red" variant="light" role="alert">
                  {error}
                </Alert>
              )}

              <Group justify="flex-end" gap="xs">
                <Button variant="default" disabled={busy} onClick={() => setFixedModalOpen(false)}>
                  {norenMessages[locale].account.cancel}
                </Button>
                <Button
                  type="submit"
                  loading={busy}
                  disabled={checkoutBlockedByPromo}
                  rightSection={<ArrowRight size={16} aria-hidden />}
                >
                  {busy ? prodT.checkoutRedirecting : prodT.proceedToCheckout}
                </Button>
              </Group>
            </Stack>
          </form>
        </Modal>
      )}

      {configurable && (
        <QuoteCheckoutModal
          key={activeItem.skuId}
          opened={quoteModalOpen}
          onClose={() => setQuoteModalOpen(false)}
          onAddedToCart={() => setCartNotice({ color: 'teal', text: prodT.addedToCart })}
          item={activeItem}
          locale={locale}
          affiliateEnabled={catalog.store.affiliateEnabled}
          initialReferralCode={initialReferralCode}
          replacePriceRequestId={replacePriceRequestId ?? undefined}
        />
      )}
    </Stack>
  )
}
