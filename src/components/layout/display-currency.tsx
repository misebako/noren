'use client'

import { useRouter } from 'next/navigation'
import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react'
import { formatConversion, formatPrice } from '@misebako/sdk/money'
import type { ResellerDisplayRate, ResellerLocale } from '@misebako/sdk/schemas'
import {
  DisplayCurrencyProvider,
  useDisplayCurrency,
  useOptionalDisplayCurrency,
  type DisplayCurrencyRate,
} from '@misebako/ui/display-currency'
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
  rates: DisplayCurrencyRate[]
  activeRate: DisplayCurrencyRate | null
  missingRate: boolean
  formatAmount: (minor: string | bigint, sourceCurrency?: string) => FormattedDisplayPrice
}

const DisplayLocaleContext = createContext<ResellerLocale>('en-US')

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
  const router = useRouter()

  const menuCurrencies = useMemo(
    () => Array.from(new Set([baseCurrency, ...currencies, ...FALLBACK_CURRENCIES])),
    [baseCurrency, currencies],
  )

  const normalizedInitial = useMemo(() => {
    if (!initialCurrency) return null
    if (
      initialCurrency === baseCurrency
      || currencies.includes(initialCurrency)
      || rates.some(r => r.currency === initialCurrency)
    ) {
      return initialCurrency
    }
    return baseCurrency
  }, [initialCurrency, baseCurrency, currencies, rates])

  const handleSelectCurrency = useCallback((next: string) => {
    const secure = typeof location !== 'undefined' && location.protocol === 'https:' ? '; Secure' : ''
    document.cookie = `${CURRENCY_COOKIE_NAME}=${encodeURIComponent(next)}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`
    router.refresh()
  }, [router])

  return (
    <DisplayLocaleContext.Provider value={locale}>
      <DisplayCurrencyProvider
        baseCurrency={baseCurrency}
        initialCurrency={normalizedInitial}
        currencies={menuCurrencies}
        rates={rates}
        renderedAt={renderedAt}
        onSelectCurrency={handleSelectCurrency}
      >
        {children}
      </DisplayCurrencyProvider>
    </DisplayLocaleContext.Provider>
  )
}

export function useDisplayPrices(): DisplayPricesContextValue {
  const locale = useContext(DisplayLocaleContext)
  const ctx = useOptionalDisplayCurrency()

  return useMemo<DisplayPricesContextValue>(() => {
    if (!ctx) {
      return {
        locale,
        currency: 'USD',
        baseCurrency: 'USD',
        currencies: ['USD'],
        rates: [],
        activeRate: null,
        missingRate: false,
        formatAmount: (minor, cur = 'USD') => {
          const text = formatPrice(typeof minor === 'bigint' ? minor : BigInt(minor), cur, locale)
          return { primary: text, base: text, isConverted: false }
        },
      }
    }

    const { baseCurrency, targetCurrency, selectedCurrency, currencies, rates, activeRate, missingRate } = ctx
    const formatAmount = (minor: string | bigint, sourceCurrency = baseCurrency): FormattedDisplayPrice => {
      const amount = typeof minor === 'bigint' ? minor : BigInt(minor)
      const baseText = formatPrice(amount, sourceCurrency, locale)
      if (sourceCurrency === baseCurrency && activeRate) {
        return {
          primary: formatConversion(amount, sourceCurrency, {
            currency: activeRate.currency,
            factorE8: activeRate.factorE8,
            rounding: activeRate.rounding,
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

    return {
      locale,
      currency: missingRate && targetCurrency ? targetCurrency : selectedCurrency,
      baseCurrency,
      currencies,
      rates,
      activeRate,
      missingRate,
      formatAmount,
    }
  }, [ctx, locale])
}

const localeOptions = supportedLocales.map(code => ({ code, name: localeLabels[code] }))

export function RegionMenu() {
  const router = useRouter()
  const locale = useContext(DisplayLocaleContext)
  const { baseCurrency, selectedCurrency, targetCurrency, missingRate, currencies, rates, chooseCurrency } = useDisplayCurrency()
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
      selectedCurrency={missingRate && targetCurrency ? targetCurrency : selectedCurrency}
      currencies={currencies}
      availableCurrencies={availableCurrencies}
      onCurrencyChange={chooseCurrency}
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
