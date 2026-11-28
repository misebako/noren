'use client'

import { useRouter } from 'next/navigation'
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { formatConversion, formatPrice } from '@misebako/sdk/money'
import type { ResellerDisplayRate, ResellerLocale } from '@misebako/sdk/schemas'
import { RegionMenu as SharedRegionMenu } from '@misebako/ui/region-menu'
import { localeLabels, norenMessages, supportedLocales } from '@/i18n'
import { CURRENCY_COOKIE_NAME, LOCALE_COOKIE_NAME } from '@/shared/cookie-names'

export { RegionMark } from '@misebako/ui/region-menu'

const FALLBACK_CURRENCIES = ['USD', 'EUR', 'GBP', 'JPY', 'CNY', 'HKD', 'TWD', 'SGD', 'KRW', 'AUD', 'CAD'] as const

export interface FormattedDisplayPrice {
  primary: string
  base: string
  isConverted: boolean
}

export interface DisplayPricesContextValue {
  locale: ResellerLocale
  currency: string
  baseCurrency: string
  currencies: string[]
  rates: ResellerDisplayRate[]
  activeRate: ResellerDisplayRate | null
  missingRate: boolean
  formatAmount: (minor: string | bigint, sourceCurrency?: string) => FormattedDisplayPrice
}

const DisplayPricesContext = createContext<DisplayPricesContextValue | null>(null)

export function DisplayPricesProvider({
  locale,
  baseCurrency,
  initialCurrency,
  currencies,
  rates,
  renderedAt,
  children,
}: {
  locale: ResellerLocale
  baseCurrency: string
  initialCurrency: string | null
  currencies: string[]
  rates: ResellerDisplayRate[]
  renderedAt?: number
  children: ReactNode
}) {
  const [clock, setClock] = useState(() => renderedAt ?? Date.now())
  const now = renderedAt !== undefined ? Math.max(renderedAt, clock) : clock

  const liveRates = useMemo(
    () => rates.filter(r => r.currency !== baseCurrency && Date.parse(r.expiresAt) > now),
    [rates, baseCurrency, now],
  )

  const earliestExpiry = useMemo(
    () => liveRates.reduce((min, r) => Math.min(min, Date.parse(r.expiresAt)), Infinity),
    [liveRates],
  )

  useEffect(() => {
    if (!Number.isFinite(earliestExpiry)) return
    const delay = Math.min(2_147_483_647, Math.max(1, earliestExpiry - Date.now()))
    const timer = setTimeout(() => setClock(Date.now()), delay)
    return () => clearTimeout(timer)
  }, [earliestExpiry, clock])

  const effectiveCurrency = initialCurrency && (initialCurrency === baseCurrency || currencies.includes(initialCurrency) || liveRates.some(r => r.currency === initialCurrency))
    ? initialCurrency
    : baseCurrency

  const value = useMemo<DisplayPricesContextValue>(() => {
    const rateMatch = effectiveCurrency !== baseCurrency
      ? liveRates.find(r => r.currency === effectiveCurrency) ?? null
      : null
    const missingRate = effectiveCurrency !== baseCurrency && !rateMatch

    const formatAmount = (minor: string | bigint, sourceCurrency = baseCurrency): FormattedDisplayPrice => {
      const amount = typeof minor === 'bigint' ? minor : BigInt(minor)
      const baseText = formatPrice(amount, sourceCurrency, locale)
      if (sourceCurrency === baseCurrency && rateMatch) {
        return {
          primary: formatConversion(amount, sourceCurrency, {
            currency: rateMatch.currency,
            factorE8: rateMatch.factorE8,
            rounding: rateMatch.rounding,
          }, locale),
          base: baseText,
          isConverted: true,
        }
      }
      return {
        primary: baseText,
        base: baseText,
        isConverted: false,
      }
    }

    const menuCurrencies = Array.from(new Set([baseCurrency, ...currencies, ...FALLBACK_CURRENCIES]))

    return {
      locale,
      currency: effectiveCurrency,
      baseCurrency,
      currencies: menuCurrencies,
      rates: liveRates,
      activeRate: rateMatch,
      missingRate,
      formatAmount,
    }
  }, [locale, baseCurrency, effectiveCurrency, currencies, liveRates])

  return (
    <DisplayPricesContext.Provider value={value}>
      {children}
    </DisplayPricesContext.Provider>
  )
}

export function useDisplayPrices(): DisplayPricesContextValue {
  const ctx = useContext(DisplayPricesContext)
  if (!ctx) {
    return {
      locale: 'en-US',
      currency: 'USD',
      baseCurrency: 'USD',
      currencies: ['USD'],
      rates: [],
      activeRate: null,
      missingRate: false,
      formatAmount: (minor, cur = 'USD') => {
        const text = formatPrice(typeof minor === 'bigint' ? minor : BigInt(minor), cur, 'en-US')
        return { primary: text, base: text, isConverted: false }
      },
    }
  }
  return ctx
}

const localeOptions = supportedLocales.map(code => ({ code, name: localeLabels[code] }))

export function RegionMenu() {
  const router = useRouter()
  const { locale, currency, baseCurrency, currencies, rates } = useDisplayPrices()
  const t = norenMessages[locale].region

  const availableCurrencies = useMemo(
    () => new Set([baseCurrency, ...rates.map(r => r.currency)]),
    [baseCurrency, rates],
  )

  return (
    <SharedRegionMenu
      locale={locale}
      locales={localeOptions}
      onLocaleChange={next => {
        if (!supportedLocales.includes(next as ResellerLocale) || next === locale) return
        const secure = typeof location !== 'undefined' && location.protocol === 'https:' ? '; Secure' : ''
        document.cookie = `${LOCALE_COOKIE_NAME}=${encodeURIComponent(next)}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`
        router.refresh()
      }}
      selectedCurrency={currency}
      currencies={currencies}
      availableCurrencies={availableCurrencies}
      onCurrencyChange={next => {
        if (!availableCurrencies.has(next)) return
        const secure = typeof location !== 'undefined' && location.protocol === 'https:' ? '; Secure' : ''
        document.cookie = `${CURRENCY_COOKIE_NAME}=${encodeURIComponent(next)}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`
        router.refresh()
      }}
      labels={{
        region: t.title,
        regionAriaLabel: t.ariaLabel,
        language: t.language,
        currency: t.currency,
        back: t.back,
        search: t.search,
        clearSearch: t.clearSearch,
        noLanguage: t.noLanguage,
        noLanguageFor: t.noLanguageFor,
        noCurrency: t.noCurrency,
        noCurrencyFor: t.noCurrencyFor,
        missingFx: t.missingFx,
      }}
    />
  )
}
