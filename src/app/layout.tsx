import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import '@mantine/core/styles.css'
import '@misebako/ui/styles.css'
import './style.css'
import { ColorSchemeScript, mantineHtmlProps, MantineProvider } from '@mantine/core'
import { misebakoTheme } from '@misebako/ui/theme'
import { CartProvider } from '@/components/checkout/cart-provider'
import { DisplayPricesProvider } from '@/components/layout/display-currency'
import { NorenAppShell } from '@/components/layout/noren-shell'
import { BuyerProvider } from '@/components/orders/buyer-provider'
import { norenMessages } from '@/i18n'
import { getRequestCatalog } from '@/server/edge-cache'
import { getServerPreferences } from '@/server/request-context'

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await getServerPreferences()
  const catalogRes = await getRequestCatalog(locale)
  const storeName = catalogRes.state === 'ok'
    ? catalogRes.catalog.store.name
    : norenMessages[locale].nav.defaultStoreName
  return {
    title: {
      default: storeName,
      template: `%s - ${storeName}`,
    },
    description: norenMessages[locale].footer.description,
    icons: { icon: '/store-default.svg' },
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
    <html lang={prefs.locale} {...mantineHtmlProps} {...(prefs.colorScheme !== 'auto' ? { 'data-mantine-color-scheme': prefs.colorScheme } : {})}>
      <head>
        <ColorSchemeScript defaultColorScheme={prefs.colorScheme} />
      </head>
      <body>
        <MantineProvider defaultColorScheme={prefs.colorScheme} theme={misebakoTheme}>
          <DisplayPricesProvider
            locale={prefs.locale}
            baseCurrency={baseCurrency}
            initialCurrency={prefs.currency}
            currencies={currencies}
            rates={rates}
            renderedAt={Date.now()}
          >
            <BuyerProvider>
              <CartProvider>
                <NorenAppShell locale={prefs.locale} store={catalog?.store ?? null}>
                  {children}
                </NorenAppShell>
              </CartProvider>
            </BuyerProvider>
          </DisplayPricesProvider>
        </MantineProvider>
      </body>
    </html>
  )
}
