'use client'

import Link from 'next/link'
import type { ResellerCatalogCategory, ResellerLocale, ResellerPublicInfo } from '@misebako/sdk/schemas'
import { HomeHero as SharedHomeHero } from '@misebako/ui/home-hero'
import { norenMessages } from '@/i18n'

export function HomeHero({
  locale,
  store,
  categories,
}: {
  locale: ResellerLocale
  store?: ResellerPublicInfo
  categories: readonly ResellerCatalogCategory[]
}) {
  const t = norenMessages[locale].storefront

  return (
    <SharedHomeHero
      LinkComponent={Link}
      eyebrow={t.heroEyebrow}
      title={store?.name || t.heroTitle}
      highlight={t.heroHighlight}
      description={t.heroSubtitle}
      bullets={t.heroBullets}
      primaryCta={t.viewAll}
      secondaryCta={t.heroSecondaryCta}
      panelTitle={t.heroPanelTitle}
      searchPlaceholder={t.searchPlaceholder}
      searchButtonLabel={t.searchAction}
      searchFormAction="/products"
      categoriesHeading={t.categories}
      allProductsChip={t.allCategories}
      categories={categories}
    />
  )
}
