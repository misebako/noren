'use client'

import Link from 'next/link'
import { Badge, Card, Group, SimpleGrid, Stack, Text, Title } from '@mantine/core'
import type { ResellerHelpArticleSummary, ResellerLocale } from '@misebako/sdk/schemas'
import { ArrowRight, Star } from 'lucide-react'
import { norenMessages } from '@/i18n'

export function HelpArticleCards({
  articles,
  locale,
  home = false,
}: {
  articles: ResellerHelpArticleSummary[]
  locale: ResellerLocale
  home?: boolean
}) {
  if (articles.length === 0) return null
  const storeT = norenMessages[locale].storefront
  const dateFmt = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' })

  return (
    <SimpleGrid cols={{ base: 1, sm: 2, md: home ? 3 : 2 }} spacing="md">
      {articles.map(article => (
        <Card
          key={article.slug}
          component={Link}
          href={`/help/${encodeURIComponent(article.slug)}`}
          lang={article.locale}
          withBorder
          radius="md"
          p="lg"
          className="catalog-card"
          style={{ textDecoration: 'none', color: 'inherit' }}
        >
          <Stack gap="xs" h="100%" justify="space-between">
            <Stack gap="xs">
              {(article.category || (article.featuredRank !== null && !home)) && (
                <Group gap="xs" justify="space-between" wrap="nowrap">
                  {article.category ? (
                    <Badge size="sm" variant="light" color="gray">
                      {article.category.name}
                    </Badge>
                  ) : (
                    <span />
                  )}
                  {article.featuredRank !== null && !home && (
                    <Badge size="xs" variant="outline" color="blue" leftSection={<Star size={12} aria-hidden />}>
                      {storeT.featuredBadge}
                    </Badge>
                  )}
                </Group>
              )}
              <Title order={3} size="h5" lineClamp={2}>
                {article.title}
              </Title>
              {article.summary && (
                <Text size="sm" c="dimmed" lineClamp={3} lh={1.6}>
                  {article.summary}
                </Text>
              )}
            </Stack>
            <Group
              justify="space-between"
              align="center"
              mt="xs"
              pt="xs"
              style={{ borderTop: '1px solid var(--mantine-color-default-border)' }}
            >
              <Text size="xs" c="dimmed">
                <time dateTime={article.updatedAt} suppressHydrationWarning>
                  {dateFmt.format(new Date(article.updatedAt))}
                </time>
              </Text>
              <Group gap={4} c="var(--mantine-primary-color-text)">
                <Text size="xs" fw={600}>{storeT.readMore}</Text>
                <ArrowRight size={13} aria-hidden />
              </Group>
            </Group>
          </Stack>
        </Card>
      ))}
    </SimpleGrid>
  )
}
