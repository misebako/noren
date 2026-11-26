import type { Metadata } from 'next'
import { UnavailableView } from '@/components/layout/noren-shell'
import { norenMessages } from '@/i18n'
import { getRequestCatalog } from '@/server/edge-cache'
import { getServerLocale, getServerPreferences } from '@/server/request-context'
import { CartClient } from './cart-client'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale()
  return { title: norenMessages[locale].cart.title }
}

export default async function CartPage({
  searchParams,
}: {
  searchParams: Promise<{ locale?: string }>
}) {
  const sp = await searchParams
  const prefs = await getServerPreferences(sp.locale)
  const result = await getRequestCatalog(prefs.locale)

  if (result.state !== 'ok') {
    return <UnavailableView locale={prefs.locale} reason={result.reason} />
  }

  return (
    <CartClient
      catalog={result.catalog}
      locale={prefs.locale}
      initialReferralCode={prefs.initialReferralCode}
    />
  )
}
