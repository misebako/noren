import type { Metadata } from 'next'
import { Suspense, type ReactNode } from 'react'
import '@mantine/core/styles.css'
import '@misebako/ui/styles.css'
import { ColorSchemeScript, mantineHtmlProps } from '@mantine/core'
import { AppearanceProvider } from '@misebako/ui/appearance-provider'
import { misebakoTheme } from '@misebako/ui/theme'
import { CartProvider } from '@/components/checkout/cart-provider'
import { DisplayPricesProvider } from '@/components/layout/display-currency'
import { NorenAppShell } from '@/components/layout/noren-shell'
import { RouteProgress } from '@/components/layout/route-progress'
import { BuyerProvider } from '@/components/orders/buyer-provider'
import { norenMessages } from '@/i18n'
import { getRequestCatalog } from '@/server/edge-cache'
import { getServerPreferences } from '@/server/request-context'

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await getServerPreferences()
  const catalogRes = await getRequestCatalog(locale)
  const store = catalogRes.state === 'ok' ? catalogRes.catalog.store : null
  const storeName = store?.name ?? norenMessages[locale].nav.defaultStoreName
  const iconUrl = store?.iconUrl?.trim() || null
  return {
    title: {
      default: storeName,
      template: `%s - ${storeName}`,
    },
    description: norenMessages[locale].footer.description,
    icons: {
      icon: iconUrl
        ? { url: iconUrl, type: 'image/png', sizes: '64x64' }
        : { url: '/store-default.svg', type: 'image/svg+xml' },
    },
  }
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const prefs = await getServerPreferences()
  const catalogRes = await getRequestCatalog(prefs.locale)
  const catalog = catalogRes.state === 'ok' ? catalogRes.catalog : null
  const baseCurrency = catalog?.store.currency ?? 'USD'
  const rates = catalog?.store.displayRates ?? []
  const currencies = Array.from(new Set([baseCurrency, ...rates.map(r => r.currency)]))

  return (
    <html lang={prefs.locale} {...mantineHtmlProps}>
      <head><ColorSchemeScript defaultColorScheme="auto" /></head>
      <body>
        <AppearanceProvider theme={misebakoTheme} legacyCookieName="noren_scheme">
          <Suspense fallback={null}>
            <RouteProgress label={norenMessages[prefs.locale].nav.loadingPage} />
          </Suspense>
          <DisplayPricesProvider
            locale={prefs.locale}
            baseCurrency={baseCurrency}
            initialCurrency={prefs.currency}
            currencies={currencies}
            rates={rates}
            renderedAt={Date.now()}
          >
            <BuyerProvider locale={prefs.locale}>
              <CartProvider>
                <NorenAppShell locale={prefs.locale} store={catalog?.store ?? null}>
                  {children}
                </NorenAppShell>
              </CartProvider>
            </BuyerProvider>
          </DisplayPricesProvider>
        </AppearanceProvider>
      </body>
    </html>
  )
}
