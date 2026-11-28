'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import {
  Badge,
  Button,
  Checkbox,
  CloseButton,
  EmptyState,
  Flex,
  Grid,
  Group,
  NativeSelect,
  NavLink,
  Paper,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core'
import type { ResellerCatalogResponse, ResellerLocale } from '@misebako/sdk/schemas'
import { ArrowRight, PackageOpen, Search } from 'lucide-react'
import { useDisplayPrices } from '@/components/layout/display-currency'
import { norenMessages } from '@/i18n'
import { isAvailableForOrder, isOfferStale, representatives } from '@/shared/catalog'
import { ProductCards, useCatalogClock } from './product-card'

export type ProductSort = 'featured' | 'price_asc' | 'price_desc'

export function HomeProducts({
  catalog,
  locale,
}: {
  catalog: ResellerCatalogResponse
  locale: ResellerLocale
}) {
  const t = norenMessages[locale].storefront
  const regionT = norenMessages[locale].region
  const { currency, baseCurrency, missingRate } = useDisplayPrices()
  const featured = useMemo(() => {
    const flagged = catalog.items.filter(item => item.featured)
    const source = flagged.length > 0
      ? [...flagged].sort((a, b) => (a.featuredRank ?? Number.MAX_SAFE_INTEGER) - (b.featuredRank ?? Number.MAX_SAFE_INTEGER))
      : catalog.items
    return representatives(source).slice(0, 6)
  }, [catalog.items])

  return (
    <Stack gap="lg">
      <Group justify="space-between" align="center">
        <Title order={2}>{t.featured}</Title>
        <Button
          component={Link}
          href="/products"
          variant="subtle"
          rightSection={<ArrowRight size={16} aria-hidden="true" />}
        >
          {t.viewAll}
        </Button>
      </Group>

      {featured.length === 0 ? (
        <Paper withBorder p="xl">
          <EmptyState
            icon={<PackageOpen aria-hidden="true" />}
            title={t.emptyFeatured}
            description={t.emptyCatalogHint}
          >
            <EmptyState.Actions>
              <Button component={Link} href="/help" variant="default">
                {t.heroSecondaryCta}
              </Button>
            </EmptyState.Actions>
          </EmptyState>
        </Paper>
      ) : (
        <>
          <ProductCards items={featured} locale={locale} headingOrder={3} />
          {missingRate && (
            <Text size="sm" c="dimmed">
              {regionT.missingRate(currency, baseCurrency)}
            </Text>
          )}
        </>
      )}
    </Stack>
  )
}

export function ProductDirectory({
  catalog,
  locale,
  initialCategory,
  initialQuery,
  initialSort = 'featured',
  initialInStock = false,
}: {
  catalog: ResellerCatalogResponse
  locale: ResellerLocale
  initialCategory: string | null
  initialQuery: string
  initialSort?: ProductSort
  initialInStock?: boolean
}) {
  const router = useRouter()
  const t = norenMessages[locale].storefront
  const regionT = norenMessages[locale].region
  const { currency, baseCurrency, missingRate } = useDisplayPrices()
  const nowMs = useCatalogClock()

  const [selectedCategory, setSelectedCategory] = useState<string | null>(initialCategory)
  const [search, setSearch] = useState(initialQuery)
  const [sortBy, setSortBy] = useState<ProductSort>(initialSort)
  const [inStockOnly, setInStockOnly] = useState(initialInStock)

  useEffect(() => {
    setSelectedCategory(initialCategory)
  }, [initialCategory])

  useEffect(() => {
    setSearch(initialQuery)
  }, [initialQuery])

  useEffect(() => {
    setSortBy(initialSort)
  }, [initialSort])

  useEffect(() => {
    setInStockOnly(initialInStock)
  }, [initialInStock])

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase()
    const matched = catalog.items.filter(item => {
      if (selectedCategory && item.categorySlug !== selectedCategory) return false
      if (inStockOnly) {
        const stale = item.priceUnavailable || (nowMs !== null && isOfferStale(item, nowMs))
        if (stale || !isAvailableForOrder(item)) return false
      }
      if (!q) return true
      return (
        item.title.toLowerCase().includes(q)
        || (item.productName?.toLowerCase().includes(q) ?? false)
        || (item.skuTitle?.toLowerCase().includes(q) ?? false)
        || item.description.toLowerCase().includes(q)
        || (item.categoryName?.toLowerCase().includes(q) ?? false)
      )
    })

    const reps = representatives(matched)
    if (sortBy === 'price_asc' || sortBy === 'price_desc') {
      const dir = sortBy === 'price_asc' ? 1 : -1
      return [...reps].sort((a, b) => {
        if (a.retailUnitMinor === null && b.retailUnitMinor === null) return 0
        if (a.retailUnitMinor === null) return 1
        if (b.retailUnitMinor === null) return -1
        const diff = BigInt(a.retailUnitMinor) - BigInt(b.retailUnitMinor)
        return diff === 0n ? 0 : (diff < 0n ? -1 : 1) * dir
      })
    }

    return [...reps].sort((a, b) => {
      if (a.featured && !b.featured) return -1
      if (!a.featured && b.featured) return 1
      return (a.featuredRank ?? Number.MAX_SAFE_INTEGER) - (b.featuredRank ?? Number.MAX_SAFE_INTEGER)
    })
  }, [catalog.items, selectedCategory, inStockOnly, nowMs, search, sortBy])

  function syncUrl(next: { category?: string | null; q?: string; sort?: ProductSort; inStock?: boolean }) {
    const params = new URLSearchParams()
    const cat = next.category !== undefined ? next.category : selectedCategory
    const term = (next.q !== undefined ? next.q : search).trim()
    const nextSort = next.sort !== undefined ? next.sort : sortBy
    const stock = next.inStock !== undefined ? next.inStock : inStockOnly
    if (cat) params.set('category', cat)
    if (term) params.set('q', term)
    if (nextSort !== 'featured') params.set('sort', nextSort)
    if (stock) params.set('inStock', '1')
    const qs = params.toString()
    router.replace(qs ? `/products?${qs}` : '/products', { scroll: false })
  }

  function updateCategory(slug: string | null) {
    setSelectedCategory(slug)
    syncUrl({ category: slug })
  }

  function handleClear() {
    setSelectedCategory(null)
    setSearch('')
    setSortBy('featured')
    setInStockOnly(false)
    router.replace('/products', { scroll: false })
  }

  const hasCategories = catalog.categories.length > 0
  const activeCategoryName = catalog.categories.find(cat => cat.slug === selectedCategory)?.name

  return (
    <Grid gap={{ base: 'lg', sm: 'xl' }}>
      {hasCategories && (
        <Grid.Col span={{ base: 12, sm: 3 }}>
          <Stack
            component="aside"
            aria-labelledby="category-title"
            gap="xs"
            pos={{ sm: 'sticky' }}
            top="var(--mantine-spacing-lg)"
          >
            <Text id="category-title" size="sm" fw={600} c="dimmed">
              {t.categories}
            </Text>
            <Flex
              component="nav"
              aria-label={t.categories}
              gap={4}
              direction={{ base: 'row', sm: 'column' }}
              wrap={{ base: 'wrap', sm: 'nowrap' }}
              style={{ overflowY: 'auto', scrollbarGutter: 'stable' }}
              mah={{ sm: '75dvh' }}
            >
              <NavLink
                label={t.allCategories}
                active={selectedCategory === null}
                aria-current={selectedCategory === null ? 'page' : undefined}
                w={{ base: 'max-content', sm: '100%' }}
                bdrs="sm"
                onClick={() => updateCategory(null)}
              />
              {catalog.categories.map(cat => (
                <NavLink
                  key={cat.slug}
                  label={cat.name}
                  active={selectedCategory === cat.slug}
                  aria-current={selectedCategory === cat.slug ? 'page' : undefined}
                  w={{ base: 'max-content', sm: '100%' }}
                  bdrs="sm"
                  onClick={() => updateCategory(cat.slug)}
                />
              ))}
            </Flex>
          </Stack>
        </Grid.Col>
      )}

      <Grid.Col span={{ base: 12, sm: hasCategories ? 9 : 12 }}>
        <Stack component="section" aria-labelledby="products-title" gap="lg">
          <Flex justify="space-between" align={{ sm: 'center' }} gap="sm" direction={{ base: 'column', sm: 'row' }}>
            <Group gap="xs">
              <Title order={1} id="products-title">
                {activeCategoryName ?? norenMessages[locale].nav.products}
              </Title>
              <Badge variant="light">{filteredItems.length}</Badge>
            </Group>
            <Group gap="sm" align="center" wrap="wrap">
              <Checkbox
                label={t.inStockOnly}
                checked={inStockOnly}
                onChange={e => {
                  const checked = e.currentTarget.checked
                  setInStockOnly(checked)
                  syncUrl({ inStock: checked })
                }}
              />
              <NativeSelect
                aria-label={t.sortLabel}
                size="sm"
                value={sortBy}
                onChange={e => {
                  const val = e.currentTarget.value as ProductSort
                  setSortBy(val)
                  syncUrl({ sort: val })
                }}
                data={[
                  { value: 'featured', label: t.sortFeatured },
                  { value: 'price_asc', label: t.sortPriceAsc },
                  { value: 'price_desc', label: t.sortPriceDesc },
                ]}
              />
              <TextInput
                type="search"
                aria-label={t.searchPlaceholder}
                placeholder={t.searchPlaceholder}
                leftSection={<Search size={16} aria-hidden="true" />}
                rightSection={search ? <CloseButton onClick={() => setSearch('')} aria-label={t.clearSearch} /> : null}
                value={search}
                onChange={e => setSearch(e.currentTarget.value)}
                maxLength={120}
              />
            </Group>
          </Flex>

          {filteredItems.length === 0 ? (
            <Paper withBorder p="xl">
              <EmptyState
                icon={<PackageOpen aria-hidden="true" />}
                withIndicatorBackground
                title={
                  catalog.items.length
                    ? (search.trim() ? t.noSearchMatchesFor(search.trim()) : t.noSearchMatches)
                    : t.emptyCatalog
                }
                description={!catalog.items.length ? t.emptyCatalogHint : undefined}
              >
                <EmptyState.Actions>
                  {catalog.items.length > 0 ? (
                    <Button variant="default" onClick={handleClear}>
                      {t.clearFilters}
                    </Button>
                  ) : (
                    <Button component={Link} href="/help" variant="default">
                      {t.heroSecondaryCta}
                    </Button>
                  )}
                </EmptyState.Actions>
              </EmptyState>
            </Paper>
          ) : (
            <>
              <ProductCards items={filteredItems} locale={locale} compact headingOrder={2} />
              {missingRate && (
                <Text size="sm" c="dimmed">
                  {regionT.missingRate(currency, baseCurrency)}
                </Text>
              )}
            </>
          )}
        </Stack>
      </Grid.Col>
    </Grid>
  )
}
