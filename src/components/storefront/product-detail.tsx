'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  Alert,
  Anchor,
  Button,
  Group,
  Modal,
  NumberInput,
  Stack,
  Text,
  TextInput,
} from '@mantine/core'
import { richTextSchema } from '@misebako/sdk/rich-text'
import type {
  ResellerCatalogItem,
  ResellerCatalogResponse,
  ResellerLocale,
} from '@misebako/sdk/schemas'
import { DeliveryNote } from '@misebako/ui/delivery-note'
import { PromoCodeInput } from '@misebako/ui/cart'
import { useOfferClock } from '@misebako/ui/offer-price'
import { ProductDetailLayout, VariantSelector } from '@misebako/ui/product-detail'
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
import { StockBadge } from './product-card'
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
  const nowMs = useOfferClock()
  const prodT = norenMessages[locale].product
  const storeT = norenMessages[locale].storefront
  const cartT = norenMessages[locale].cart
  const regionT = norenMessages[locale].region
  const navT = norenMessages[locale].nav

  const inCartCount = countFor(activeItem.skuId)

  const configurable = isConfigurableItem(activeItem)
  const delivery = deliveryKind(activeItem)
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

  const categoryHref = activeItem.categorySlug ? `/products?category=${encodeURIComponent(activeItem.categorySlug)}` : '/products'
  // Sold out with no backorder: show one way back to the catalog instead of controls that can't be used.
  const soldOut = activeItem.availableCount === 0 && !activeItem.allowBackorder
  const breadcrumbs = [
    { label: navT.products, href: '/products' },
    ...(activeItem.categorySlug && activeItem.categoryName
      ? [{ label: activeItem.categoryName, href: categoryHref }]
      : []),
    { label: title },
  ]

  const priceUntilNote = !configurable && !stale && activeItem.priceUntil
    ? storeT.priceValidUntil(
        new Intl.DateTimeFormat(locale, { timeStyle: 'short' }).format(new Date(activeItem.priceUntil)),
      )
    : undefined

  return (
    <>
      <ProductDetailLayout
        LinkComponent={Link}
        breadcrumbs={breadcrumbs}
        notice={stale ? (
          <Alert color="orange" variant="light">
            {prodT.stalePriceNotice}
          </Alert>
        ) : null}
        gallery={
          <ProductGallery
            href={productUrl(activeItem)}
            images={images}
            alt={title}
            locale={locale}
            initialImageId={initialImageId}
          />
        }
        stockBadge={<StockBadge item={activeItem} locale={locale} nowMs={nowMs} />}
        title={title}
        description={activeItem.description}
        selectors={(
          <>
            <VariantSelector
              LinkComponent={Link}
              label={prodT.variant}
              ariaCurrent="true"
              linkProps={{ scroll: false }}
              items={options.map(option => ({
                key: option.skuId,
                label: itemVariantTitle(option),
                href: productUrl(option),
                active: (option.optionKey ?? option.skuId) === (activeItem.optionKey ?? activeItem.skuId),
                unavailable: !isAvailableForOrder(option),
              }))}
            />
            <VariantSelector
              LinkComponent={Link}
              label={prodT.purchaseModeLabel}
              ariaCurrent="page"
              linkProps={{ scroll: false }}
              items={modes.map(modeVariant => ({
                key: modeVariant.skuId,
                label: prodT.fulfillmentMode[modeVariant.fulfillmentMode],
                href: productUrl(modeVariant),
                active: modeVariant.skuId === activeItem.skuId,
                unavailable: !isAvailableForOrder(modeVariant),
              }))}
            />
          </>
        )}
        buyPanel={(
          <Stack gap="md">
            <Stack gap={6}>
              {activeItem.retailUnitMinor !== null ? (
                <OfferPriceText
                  minor={activeItem.retailUnitMinor}
                  compareAtMinor={activeItem.compareAtUnitMinor}
                  size="xl"
                  fw={700}
                  showSavingsBadge
                  priceUntilNote={priceUntilNote}
                />
              ) : (
                <Text size="md" fw={600}>
                  {storeT.dynamicPriceLabel}
                </Text>
              )}

              {delivery && <DeliveryNote kind={delivery}>{prodT.delivery[delivery]}</DeliveryNote>}
            </Stack>

            {soldOut ? (
              <Button component={Link} href={categoryHref} variant="default" w="fit-content">{storeT.viewAll}</Button>
            ) : !configurable ? (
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
        )}
        afterGrid={missingRate ? (
          <Text size="sm" c="dimmed">
            {regionT.missingRate(currency, baseCurrency)}
          </Text>
        ) : null}
        details={parsedDetails.success ? {
          heading: prodT.productDetails,
          content: parsedDetails.data,
          locale,
        } : null}
      />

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
    </>
  )
}
