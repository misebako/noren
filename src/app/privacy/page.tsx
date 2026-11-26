import type { Metadata } from 'next'
import { Anchor, Stack, Text, Title } from '@mantine/core'
import { mailtoHref } from '@misebako/sdk/schemas'
import { norenMessages } from '@/i18n'
import { getRequestCatalog } from '@/server/edge-cache'
import { getServerLocale } from '@/server/request-context'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale()
  return { title: norenMessages[locale].privacy.title }
}

export default async function PrivacyPage({
  searchParams,
}: {
  searchParams: Promise<{ locale?: string }>
}) {
  const sp = await searchParams
  const locale = await getServerLocale(sp.locale)
  const t = norenMessages[locale].privacy
  const catalogRes = await getRequestCatalog(locale)
  const store = catalogRes.state === 'ok' ? catalogRes.catalog.store : null

  return (
    <Stack component="article" maw="68ch" mx="auto" py={{ base: 'xs', sm: 'lg' }} gap="xl">
      <Stack gap="sm">
        <Title order={1}>{t.title}</Title>
        <Text size="lg">{t.subtitle}</Text>
      </Stack>

      {t.sections.map(section => (
        <Stack component="section" key={section.title} gap="xs">
          <Title order={2} size="h3">{section.title}</Title>
          <Text lh={1.7}>{section.body}</Text>
        </Stack>
      ))}

      {store?.supportEmail && (
        <Stack component="section" aria-labelledby="contact" align="start" gap="xs">
          <Title order={2} size="h3" id="contact">{t.contactHeading}</Title>
          <Anchor href={mailtoHref(store.supportEmail)}>
            {store.supportEmail}
          </Anchor>
        </Stack>
      )}
    </Stack>
  )
}
