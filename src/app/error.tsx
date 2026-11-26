'use client'

import { Button, EmptyState } from '@mantine/core'
import { CircleAlert } from 'lucide-react'
import { useDisplayPrices } from '@/components/layout/display-currency'
import { norenMessages } from '@/i18n'

export default function ErrorPage({ reset }: { reset: () => void }) {
  const { locale } = useDisplayPrices()
  const t = norenMessages[locale].unavailable

  return (
    <EmptyState py="xl" icon={<CircleAlert aria-hidden="true" />}>
      <EmptyState.Title order={1}>{t.errorTitle}</EmptyState.Title>
      <EmptyState.Description>{t.errorBody}</EmptyState.Description>
      <EmptyState.Actions>
        <Button onClick={reset}>{t.retry}</Button>
      </EmptyState.Actions>
    </EmptyState>
  )
}
