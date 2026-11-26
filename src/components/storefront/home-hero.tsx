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
  const hero = store?.hero

  return (
    <SharedHomeHero
      LinkComponent={Link}
      eyebrow={hero?.eyebrow || t.heroEyebrow}
      title={store?.name || t.heroTitle}
      highlight={hero?.highlight || t.heroHighlight}
      description={hero?.description || t.heroSubtitle}
      bullets={hero?.bullets && hero.bullets.length > 0 ? hero.bullets : t.heroBullets}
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
