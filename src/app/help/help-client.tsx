'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import {
  Anchor,
  Button,
  CloseButton,
  Divider,
  EmptyState,
  Group,
  Paper,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core'
import {
  mailtoHref,
  type ResellerHelpArticleSummary,
  type ResellerHelpCategory,
  type ResellerLocale,
  type ResellerPublicInfo,
} from '@misebako/sdk/schemas'
import { HelpCircle, Search } from 'lucide-react'
import { HelpArticleCards } from '@/components/storefront/help-article-cards'
import { norenMessages } from '@/i18n'
import { activeSocialLinks } from '@/shared/catalog'

export function HelpClient({
  locale,
  store,
  articles = [],
  articleCategories = [],
  initialCategory = null,
  initialQuery = '',
}: {
  locale: ResellerLocale
  store: ResellerPublicInfo | null
  articles?: ResellerHelpArticleSummary[]
  articleCategories?: ResellerHelpCategory[]
  initialCategory?: string | null
  initialQuery?: string
}) {
  const t = norenMessages[locale].help
  const storeT = norenMessages[locale].storefront
  const [query, setQuery] = useState(initialQuery)
  const [topic, setTopic] = useState<string>(() => {
    if (!initialCategory) return 'all'
    const bySlug = articleCategories.find(c => c.slug === initialCategory)?.name
    if (bySlug) return bySlug
    if (t.faqs.some(f => f.topic === initialCategory)) return initialCategory
    return 'all'
  })

  const topics = useMemo(() => {
    const unique = new Set<string>()
    for (const cat of articleCategories) {
      if (cat.name) unique.add(cat.name)
    }
    for (const item of t.faqs) {
      unique.add(item.topic)
    }
    return [
      { value: 'all', label: t.allTopics },
      ...Array.from(unique).map(name => ({ value: name, label: name })),
    ]
  }, [articleCategories, t.faqs, t.allTopics])

  const filteredArticles = useMemo(() => {
    const q = query.trim().toLowerCase()
    return articles.filter(item => {
      if (topic !== 'all' && item.category?.name !== topic) return false
      if (!q) return true
      return (
        item.title.toLowerCase().includes(q)
        || item.summary.toLowerCase().includes(q)
        || (item.category?.name.toLowerCase().includes(q) ?? false)
        || item.slug.toLowerCase().includes(q)
      )
    })
  }, [articles, topic, query])

  const filteredFaqs = useMemo(() => {
    const q = query.trim().toLowerCase()
    return t.faqs.filter(item => {
      if (topic !== 'all' && item.topic !== topic) return false
      if (!q) return true
      return (
        item.question.toLowerCase().includes(q)
        || item.answer.toLowerCase().includes(q)
        || item.topic.toLowerCase().includes(q)
      )
    })
  }, [t.faqs, topic, query])

  const faqGroups = useMemo(() => {
    const grouped = new Map<string, typeof filteredFaqs>()
    for (const item of filteredFaqs) {
      const bucket = grouped.get(item.topic)
      if (bucket) bucket.push(item)
      else grouped.set(item.topic, [item])
    }
    return Array.from(grouped.entries()).map(([groupTitle, items]) => ({ groupTitle, items }))
  }, [filteredFaqs])

  const activeSocials = activeSocialLinks(store?.socialLinks)
  const hasAnyMatches = filteredArticles.length > 0 || faqGroups.length > 0

  return (
    <Stack maw="64rem" mx="auto" py={{ base: 'xs', sm: 'lg' }} gap="xl">
      <Stack gap="xs">
        <Title order={1}>{t.title}</Title>
        <Text c="dimmed" size="md">{t.subtitle}</Text>
      </Stack>

      <Group justify={topics.length > 1 ? 'space-between' : 'flex-start'} align="center" wrap="wrap" gap="sm">
        {topics.length > 1 && (
          <Group gap="xs" wrap="wrap" component="nav" aria-label={t.title}>
            {topics.map(item => (
              <Button
                key={item.value}
                type="button"
                size="sm"
                variant={topic === item.value ? 'filled' : 'default'}
                aria-pressed={topic === item.value}
                onClick={() => setTopic(item.value)}
              >
                {item.label}
              </Button>
            ))}
          </Group>
        )}

        <Group gap="xs" wrap="nowrap">
          <TextInput
            type="search"
            size="sm"
            aria-label={t.searchPlaceholder}
            placeholder={t.searchPlaceholder}
            leftSection={<Search size={15} aria-hidden />}
            rightSection={query ? <CloseButton onClick={() => setQuery('')} aria-label={t.clearSearch} /> : null}
            value={query}
            onChange={e => setQuery(e.currentTarget.value)}
          />
          {topic !== 'all' && (
            <Anchor
              component="button"
              type="button"
              size="sm"
              onClick={() => {
                setQuery('')
                setTopic('all')
              }}
            >
              {t.clearFilters}
            </Anchor>
          )}
        </Group>
      </Group>

      {!hasAnyMatches ? (
        <Paper withBorder radius="md" p="xl">
          <EmptyState
            icon={<HelpCircle aria-hidden="true" />}
            title={query.trim() ? t.noMatchesFor(query.trim()) : t.noMatches}
          >
            <EmptyState.Actions>
              <Button variant="default" onClick={() => { setQuery(''); setTopic('all') }}>
                {t.clearFilters}
              </Button>
            </EmptyState.Actions>
          </EmptyState>
        </Paper>
      ) : (
        <Stack gap="xl">
          {filteredArticles.length > 0 && (
            <Stack gap="sm">
              <Title order={2} size="h3">{storeT.articlesSectionHeading}</Title>
              <HelpArticleCards articles={filteredArticles} locale={locale} />
            </Stack>
          )}

          {filteredArticles.length > 0 && faqGroups.length > 0 && <Divider />}

          {faqGroups.length > 0 && (
            <Stack component="section" gap="md">
              <Title order={2} size="h3">{storeT.quickFaqHeading}</Title>
              {faqGroups.map(group => (
                <Stack key={group.groupTitle} gap="xs">
                  <Text size="sm" fw={600} c="dimmed">{group.groupTitle}</Text>
                  {group.items.map(item => (
                    <Paper component="details" key={item.id} withBorder radius="md" px="md">
                      <Text component="summary" py="sm" fw={500} style={{ cursor: 'pointer' }}>
                        {item.question}
                      </Text>
                      <Text pb="md" size="sm" c="dimmed" lh={1.7} maw="68ch" style={{ whiteSpace: 'pre-line' }}>
                        {item.answer}
                      </Text>
                    </Paper>
                  ))}
                </Stack>
              ))}
            </Stack>
          )}
        </Stack>
      )}

      <Paper component="section" aria-labelledby="help-support" withBorder radius="md" p="lg">
        <Stack align="start" gap="xs">
          <Title id="help-support" order={2} size="h3">{t.contactTitle}</Title>
          <Text size="sm" c="dimmed" lh={1.6}>{t.contactHint}</Text>
          {(store?.supportEmail || activeSocials.length > 0) && (
            <Group gap="md" wrap="wrap">
              {store?.supportEmail && (
                <Anchor size="sm" fw={500} href={mailtoHref(store.supportEmail)}>
                  {store.supportEmail}
                </Anchor>
              )}
              {activeSocials.map(social => (
                <Anchor key={social.id} href={social.href} target="_blank" rel="external noreferrer" size="sm">
                  {social.label}
                </Anchor>
              ))}
            </Group>
          )}
        </Stack>
      </Paper>

      <Group>
        <Anchor component={Link} href="/products">{norenMessages[locale].nav.products}</Anchor>
        <Anchor component={Link} href="/orders">{t.openOrders}</Anchor>
        <Anchor component={Link} href="/privacy">{norenMessages[locale].nav.privacy}</Anchor>
      </Group>
    </Stack>
  )
}
