'use client'

import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  Alert,
  Button,
  Group,
  Loader,
  Modal,
  Stack,
  Text,
  TextInput,
} from '@mantine/core'
import { compactQuoteFieldAnswers, stripCredentialAnswers, validateQuoteFieldAnswers } from '@misebako/sdk/quote-form'
import type {
  ResellerCatalogItem,
  ResellerLocale,
  ResellerPriceRequestStatusResponse,
  ResellerQuotedSnapshot,
} from '@misebako/sdk/schemas'
import { QuoteFormFields } from '@misebako/ui/quote-fields'
import { PromoCodeInput } from '@misebako/ui/cart'
import { ArrowRight, RefreshCw, ShoppingCart } from 'lucide-react'
import { useCart } from '@/components/checkout/cart-provider'
import { NorenQuoteSummaryCard } from '@/components/checkout/checkout-amounts'
import { usePromoPreview } from '@/components/checkout/use-promo-preview'
import { useDisplayPrices } from '@/components/layout/display-currency'
import { useBuyer } from '@/components/orders/buyer-provider'
import { localizedNorenError, norenMessages } from '@/i18n'
import { itemDisplayName } from '@/shared/catalog'
import { clearSavedPromo, readSavedPromo } from '@/shared/promo-storage'

interface QuoteCheckoutModalProps {
  opened: boolean
  onClose: () => void
  onAddedToCart?: () => void
  item: ResellerCatalogItem
  locale: ResellerLocale
  affiliateEnabled?: boolean
  initialReferralCode?: string | null
  replacePriceRequestId?: string
}

/** The field a declined quote asks the buyer to correct, when the form has it. */
function fieldForDecline(code: string | null, fields: readonly { key: string; type?: string }[]): string | undefined {
  const sessionError = code === 'quote_session_expired' || code === 'quote_session_invalid'
  return fields.find(field => sessionError ? field.key === 'session' && field.type === 'credential'
    : code === `quote_${field.key}_invalid`)?.key
}

export function QuoteCheckoutModal({
  opened,
  onClose: dismiss,
  onAddedToCart,
  item,
  locale,
  affiliateEnabled = false,
  initialReferralCode = null,
  replacePriceRequestId,
}: QuoteCheckoutModalProps) {
  const { addConfigured } = useCart()
  const { currency } = useDisplayPrices()
  const prodT = norenMessages[locale].product
  const cartT = norenMessages[locale].cart
  const navT = norenMessages[locale].nav
  const ordT = norenMessages[locale].orders

  const fields = useMemo(() => item.quoteForm ?? [], [item.quoteForm])
  const hasCredentials = useMemo(
    () => fields.some(f => f.type === 'credential'),
    [fields],
  )

  const [inputs, setInputs] = useState<Record<string, string>>({})
  const [phase, setPhase] = useState<'form' | 'polling' | 'quoted' | 'declined' | 'expired'>('form')
  const [quote, setQuote] = useState<ResellerQuotedSnapshot | null>(null)
  const [nowMs, setNowMs] = useState<number>(() => Date.now())
  const [declineCode, setDeclineCode] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const errorGroup = useRef<HTMLDivElement>(null)
  const fieldErrorId = useId()
  // A decline that names one field returns the buyer to that field with the reason beside it.
  const errorField = fieldForDecline(declineCode, fields)
  const blockedQuote = !errorField && declineCode?.startsWith('quote_blocked_')
  useEffect(() => {
    if (phase === 'form' && errorField) errorGroup.current?.querySelector<HTMLElement>('textarea, input, select')?.focus()
  }, [phase, errorField])

  const [email, setEmail] = useState('')
  const [promoCodeInput, setPromoCodeInput] = useState('')
  const [referralCode, setReferralCode] = useState(initialReferralCode ?? '')

  const [addingCart, setAddingCart] = useState(false)
  const [checkoutBusy, setCheckoutBusy] = useState(false)

  const { session: buyerSession } = useBuyer()
  const emailTouchedRef = useRef(false)
  useEffect(() => {
    if (buyerSession?.email && !emailTouchedRef.current && !email) {
      setEmail(buyerSession.email)
    }
  }, [buyerSession?.email])

  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pollGenRef = useRef(0)

  useEffect(() => {
    pollGenRef.current += 1
    if (pollTimerRef.current) clearTimeout(pollTimerRef.current)
    setPhase('form')
    setQuote(null)
    setDeclineCode(null)
    setError(null)
    setPromoCodeInput(readSavedPromo())
  }, [item.skuId, opened])

  useEffect(() => {
    if (initialReferralCode && !referralCode) {
      setReferralCode(initialReferralCode)
    }
  }, [initialReferralCode, referralCode])

  useEffect(() => {
    if (phase !== 'quoted' || !quote) return
    setNowMs(Date.now())
    const interval = setInterval(() => {
      const current = Date.now()
      setNowMs(current)
      if (Date.parse(quote.expiresAt) <= current) {
        setPhase('expired')
      }
    }, 1000)
    return () => clearInterval(interval)
  }, [phase, quote])

  useEffect(() => {
    return () => {
      pollGenRef.current += 1
      if (pollTimerRef.current) clearTimeout(pollTimerRef.current)
    }
  }, [])

  const isBusy = phase === 'polling' || addingCart || checkoutBusy

  function onClose() {
    pollGenRef.current += 1
    if (pollTimerRef.current) clearTimeout(pollTimerRef.current)
    setInputs(current => stripCredentialAnswers(fields, current) ?? {})
    dismiss()
  }

  const promoItems = useMemo(
    () => (quote ? [{ skuId: item.skuId, quantity: 1, priceRequestId: quote.priceRequestId }] : []),
    [item.skuId, quote],
  )
  const promoPreviewState = usePromoPreview({
    items: promoItems,
    promoCode: promoCodeInput,
    email,
    enabled: opened && phase === 'quoted' && Boolean(quote),
  })

  function resetToForm() {
    pollGenRef.current += 1
    if (pollTimerRef.current) clearTimeout(pollTimerRef.current)
    setPhase('form')
    setQuote(null)
    setDeclineCode(null)
    setError(null)
    setPromoCodeInput('')
  }

  async function handleRequestQuote(event: FormEvent) {
    event.preventDefault()
    if (isBusy) return
    setError(null)
    setDeclineCode(null)

    if (!validateQuoteFieldAnswers(fields, inputs)) {
      setError(localizedNorenError(locale, 'invalid_quote_inputs', prodT.quoteError))
      return
    }

    const submittedInputs = compactQuoteFieldAnswers(fields, inputs)
    const gen = ++pollGenRef.current
    setPhase('polling')

    try {
      const createRes = await fetch('/api/price-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          skuId: item.skuId,
          inputs: submittedInputs,
          locale,
        }),
      })
      const createPayload = await createRes.json().catch(() => ({})) as { id?: string; expiresAt?: string; code?: string }
      if (pollGenRef.current !== gen) return
      if (!createRes.ok || !createPayload.id) {
        setError(localizedNorenError(locale, createPayload.code, prodT.quoteError))
        setPhase('form')
        return
      }

      const requestId = createPayload.id
      const expiresAt = Date.parse(createPayload.expiresAt ?? '')

      const poll = async () => {
        if (pollGenRef.current !== gen) return
        if (Date.now() >= expiresAt) { setPhase('expired'); return }
        try {
          const statusRes = await fetch(`/api/price-requests/${encodeURIComponent(requestId)}`, {
            method: 'GET',
            cache: 'no-store',
          })
          if (pollGenRef.current !== gen) return
          const statusJson = await statusRes.json().catch(() => null) as (ResellerPriceRequestStatusResponse & { code?: string }) | null
          if (pollGenRef.current !== gen) return
          if (Number.isFinite(expiresAt) && (statusRes.status === 429 || statusRes.status >= 500)) {
            pollTimerRef.current = setTimeout(poll, 3000)
            return
          }
          if (!statusRes.ok || !statusJson) {
            setError(localizedNorenError(locale, statusJson?.code, prodT.quoteError))
            setPhase('form')
            return
          }
          if (statusJson.status === 'quoted') {
            setQuote(statusJson.quote)
            setNowMs(Date.now())
            setPhase('quoted')
            return
          }
          if (statusJson.status === 'declined') {
            setDeclineCode(statusJson.code ?? null)
            const correctable = fieldForDecline(statusJson.code ?? null, fields) !== undefined
            if (statusJson.code === 'invalid_quote_inputs') {
              setError(localizedNorenError(locale, statusJson.code, prodT.quoteError))
              setPhase('form')
            } else setPhase(correctable ? 'form' : statusJson.code === 'quote_expired' ? 'expired' : 'declined')
            return
          }
          if (statusJson.status === 'expired') {
            setPhase('expired')
            return
          }
          pollTimerRef.current = setTimeout(poll, 1500)
        } catch {
          if (pollGenRef.current !== gen) return
          if (Number.isFinite(expiresAt)) { pollTimerRef.current = setTimeout(poll, 3000); return }
          setError(localizedNorenError(locale, 'upstream_unreachable', prodT.quoteError))
          setPhase('form')
        }
      }

      pollTimerRef.current = setTimeout(poll, 600)
    } catch {
      if (pollGenRef.current !== gen) return
      setError(localizedNorenError(locale, 'upstream_unreachable', prodT.quoteError))
      setPhase('form')
    }
  }

  async function handleAddToCart() {
    if (!quote || isBusy) return
    setAddingCart(true)
    setError(null)
    const result = await addConfigured(quote.priceRequestId, replacePriceRequestId)
    setAddingCart(false)
    if (!result.ok) {
      setError(localizedNorenError(locale, result.code, cartT.addConfiguredError))
      return
    }
    onAddedToCart?.()
    onClose()
  }

  async function handleCheckoutNow() {
    if (!quote || isBusy) return
    setCheckoutBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': crypto.randomUUID(),
        },
        body: JSON.stringify({
          items: [{ skuId: item.skuId, quantity: 1, priceRequestId: quote.priceRequestId }],
          ...(promoPreviewState.value ? { promoCode: promoPreviewState.value.promoCode } : {}),
          ...(affiliateEnabled && referralCode.trim() ? { referralCode: referralCode.trim().toUpperCase() } : {}),
          ...(email.trim() ? { email: email.trim() } : {}),
          locale,
          currency,
        }),
      })
      const payload = await res.json().catch(() => ({})) as { checkoutUrl?: string; code?: string }
      if (!res.ok || !payload.checkoutUrl) {
        setError(localizedNorenError(locale, payload.code, prodT.checkoutError))
        setCheckoutBusy(false)
        return
      }
      clearSavedPromo()
      setInputs(current => stripCredentialAnswers(fields, current) ?? {})
      window.location.assign(payload.checkoutUrl)
    } catch {
      setError(prodT.checkoutError)
      setCheckoutBusy(false)
    }
  }

  const expiryTimeLabel = useMemo(() => {
    if (!quote) return ''
    const msLeft = Math.max(0, Date.parse(quote.expiresAt) - nowMs)
    const secs = Math.floor(msLeft / 1000)
    const timeStr = new Intl.DateTimeFormat(locale, { timeStyle: 'short' }).format(new Date(quote.expiresAt))
    return prodT.quoteValidWithCountdown(timeStr, Math.floor(secs / 60), secs % 60)
  }, [quote, nowMs, locale, prodT])

  const effectiveTotalMinor = quote
    ? BigInt(promoPreviewState.value?.totalMinor ?? quote.total)
    : 0n
  const promoHasError = Boolean(promoCodeInput.trim() && promoPreviewState.errorCode)
  const promoVerified = Boolean(promoCodeInput.trim() && promoPreviewState.value?.promoCode)
  const checkoutBlockedByPromo = Boolean(promoCodeInput.trim() && (promoPreviewState.loading || promoPreviewState.errorCode))

  return (
    <Modal
      opened={opened}
      onClose={() => { if (!addingCart && !checkoutBusy) onClose() }}
      title={itemDisplayName(item)}
      centered
      size="md"
      closeButtonProps={{ 'aria-label': navT.close, disabled: addingCart || checkoutBusy }}
    >
      {phase === 'form' && (
        <form onSubmit={handleRequestQuote}>
          <Stack gap="md">
            {fields.map(field => <div key={field.key} ref={field.key === errorField ? errorGroup : undefined}
              role={field.key === errorField ? 'group' : undefined}
              aria-describedby={field.key === errorField ? fieldErrorId : undefined}>
              <QuoteFormFields
                fields={[field]}
                values={inputs}
                locale={locale}
                onChange={(key, value) => {
                  setInputs(prev => ({ ...prev, [key]: value }))
                  if (key === errorField) setDeclineCode(null)
                }}
                labels={{
                  stepRange: prodT.stepRange,
                  invalidStep: prodT.invalidStep,
                  toggleSecret: prodT.toggleSecret,
                  selectPlaceholder: prodT.selectPlaceholder,
                  optional: prodT.optionalField,
                }}
              />
              {field.key === errorField && <Text id={fieldErrorId} size="sm" c="red" role="alert">{localizedNorenError(locale, declineCode, norenMessages[locale].errors.invalid_quote_field)}</Text>}
            </div>)}

            {hasCredentials && (
              <Alert color="gray" variant="light">
                <Text size="xs">{prodT.credentialPrivacyNote}</Text>
              </Alert>
            )}

            {error && (
              <Alert color="red" variant="light" role="alert">
                {error}
              </Alert>
            )}

            <Group justify="flex-end" gap="xs">
              <Button variant="default" onClick={onClose}>
                {norenMessages[locale].account.cancel}
              </Button>
              <Button type="submit" rightSection={<ArrowRight size={16} aria-hidden />}>
                {prodT.getQuote}
              </Button>
            </Group>
          </Stack>
        </form>
      )}

      {phase === 'polling' && (
        <Stack gap="md" align="center" py="lg">
          <Loader size="md" />
          <Text size="sm" ta="center">{prodT.quotingStatus}</Text>
          <Button variant="subtle" size="xs" onClick={resetToForm}>
            {prodT.cancelQuote}
          </Button>
        </Stack>
      )}

      {(phase === 'declined' || phase === 'expired') && (
        <Stack gap="md">
          <Alert color={phase === 'declined' ? 'red' : 'orange'} variant="light">
            {phase === 'declined'
              ? localizedNorenError(locale, declineCode, prodT.quoteDeclined)
              : prodT.quoteExpired}
          </Alert>
          <Group justify="flex-end" gap="xs">
            <Button variant={blockedQuote ? 'filled' : 'default'} onClick={onClose}>{blockedQuote ? norenMessages[locale].errors.quote_back_to_product : norenMessages[locale].account.cancel}</Button>
            {!blockedQuote && <Button leftSection={<RefreshCw size={15} aria-hidden />} onClick={resetToForm}>
              {prodT.reQuote}
            </Button>}
          </Group>
        </Stack>
      )}

      {phase === 'quoted' && quote && (
        <Stack gap="md">
          <NorenQuoteSummaryCard
            backorder={item.allowBackorder}
            cartLabel={quote.cartLabel}
            accountMask={quote.accountMask}
            eligibilitySummary={quote.eligibilitySummary}
            expiryText={expiryTimeLabel}
            total={effectiveTotalMinor}
            currency={quote.currency}
            discount={promoPreviewState.value
              ? { code: promoPreviewState.value.promoCode, savings: BigInt(promoPreviewState.value.discountMinor) }
              : undefined}
          />

          <PromoCodeInput
            label={cartT.promoCodeLabel}
            placeholder={cartT.promoPlaceholder}
            value={promoCodeInput}
            disabled={isBusy}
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
            placeholder={ordT.emailPlaceholder}
            value={email}
            onChange={e => {
              emailTouchedRef.current = true
              setEmail(e.currentTarget.value)
            }}
            maxLength={254}
            disabled={isBusy}
          />

          {affiliateEnabled && (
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
              disabled={isBusy}
            />
          )}

          {error && (
            <Alert color="red" variant="light" role="alert">
              {error}
            </Alert>
          )}

          <Group justify="space-between" wrap="wrap" gap="xs">
            <Button variant="subtle" size="xs" disabled={isBusy} onClick={resetToForm}>
              {prodT.reQuote}
            </Button>
            <Group gap="xs">
              <Button
                variant="default"
                leftSection={<ShoppingCart size={16} aria-hidden />}
                loading={addingCart}
                disabled={checkoutBusy}
                onClick={handleAddToCart}
              >
                {prodT.addConfiguredToCart}
              </Button>
              <Button
                loading={checkoutBusy}
                disabled={addingCart || checkoutBlockedByPromo}
                rightSection={<ArrowRight size={16} aria-hidden />}
                onClick={handleCheckoutNow}
              >
                {checkoutBusy ? prodT.checkoutRedirecting : prodT.proceedToCheckout}
              </Button>
            </Group>
          </Group>
        </Stack>
      )}
    </Modal>
  )
}
