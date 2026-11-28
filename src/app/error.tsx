'use client'

import Link from 'next/link'
import { Button, EmptyState } from '@mantine/core'
import { CircleAlert } from 'lucide-react'
import { useDisplayPrices } from '@/components/layout/display-currency'
import { norenMessages } from '@/i18n'

export default function ErrorPage({ reset }: { reset: () => void }) {
  const { locale } = useDisplayPrices()
  const messages = norenMessages[locale]
  const t = messages.unavailable

  return (
    <EmptyState py="xl" icon={<CircleAlert aria-hidden="true" />}>
      <EmptyState.Title order={1}>{t.errorTitle}</EmptyState.Title>
      <EmptyState.Description>{t.errorBody}</EmptyState.Description>
      <EmptyState.Actions>
        <Button onClick={reset}>{t.retry}</Button>
        <Button component={Link} href="/" variant="default">
          {messages.notFound.backHome}
        </Button>
      </EmptyState.Actions>
    </EmptyState>
  )
}
