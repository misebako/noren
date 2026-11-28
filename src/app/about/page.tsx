import type { Metadata } from 'next'
import Link from 'next/link'
import { Anchor, Box, Group, Stack, Text, Title } from '@mantine/core'
import { mailtoHref } from '@misebako/sdk/schemas'
import { norenMessages } from '@/i18n'
import { getRequestCatalog } from '@/server/edge-cache'
import { getServerLocale } from '@/server/request-context'
import { activeSocialLinks } from '@/shared/catalog'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale()
  return { title: norenMessages[locale].about.title }
}

export default async function AboutPage({
  searchParams,
}: {
  searchParams: Promise<{ locale?: string }>
}) {
  const sp = await searchParams
  const locale = await getServerLocale(sp.locale)
  const t = norenMessages[locale].about
  const catalogRes = await getRequestCatalog(locale)
  const store = catalogRes.state === 'ok' ? catalogRes.catalog.store : null

  const activeSocials = activeSocialLinks(store?.socialLinks)

  return (
    <Stack component="article" maw="68ch" mx="auto" py={{ base: 'xs', sm: 'lg' }} gap="xl">
      <Stack gap="sm">
        <Title order={1}>
          {store ? `${t.title} · ${store.name}` : t.title}
        </Title>
        <Text size="lg">{t.subtitle}</Text>
      </Stack>

      {t.highlights.map(item => (
        <Stack component="section" key={item.title} gap="xs">
          <Title order={2} size="h3">{item.title}</Title>
          <Text lh={1.7}>{item.body}</Text>
        </Stack>
      ))}

      {(store?.supportEmail || activeSocials.length > 0) && (
        <Stack component="section" aria-labelledby="support" align="start" gap="xs">
          <Title order={2} size="h3" id="support">{t.contactHeading}</Title>
          <Text lh={1.7}>{t.contactBody}</Text>
          <Group gap="md" wrap="wrap">
            {store?.supportEmail && (
              <Anchor href={mailtoHref(store.supportEmail)}>
                {store.supportEmail}
              </Anchor>
            )}
            {activeSocials.map(social => (
              <Anchor key={social.id} href={social.href} target="_blank" rel="external noreferrer">
                {social.label}
              </Anchor>
            ))}
          </Group>
        </Stack>
      )}

      <Box>
        <Anchor component={Link} href="/products">
          {norenMessages[locale].storefront.viewAll}
        </Anchor>
      </Box>
    </Stack>
  )
}
