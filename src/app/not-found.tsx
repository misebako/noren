'use client'

import Link from 'next/link'
import { Button, EmptyState } from '@mantine/core'
import { FileQuestionMark } from 'lucide-react'
import { useDisplayPrices } from '@/components/layout/display-currency'
import { norenMessages } from '@/i18n'

export default function NotFound() {
  const { locale } = useDisplayPrices()
  const t = norenMessages[locale].notFound

  return (
    <EmptyState py="xl" icon={<FileQuestionMark aria-hidden="true" />}>
      <EmptyState.Title order={1}>{t.title}</EmptyState.Title>
      <EmptyState.Description>{t.description}</EmptyState.Description>
      <EmptyState.Actions>
        <Button component={Link} href="/">
          {t.backHome}
        </Button>
      </EmptyState.Actions>
    </EmptyState>
  )
}
