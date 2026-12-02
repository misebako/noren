'use client'

import { useState } from 'react'
import { Alert, Button, Checkbox, Group, Stack, Text, Title } from '@mantine/core'
import type { ResellerLocale } from '@misebako/sdk/schemas'
import { localizedNorenError, norenMessages } from '@/i18n'

const STAY_SIGNED_IN_KEY = 'noren:stay-signed-in-prompt'

export type StaySignedInPreference = 'ask' | 'always' | 'never'

export function readNorenStaySignedInPreference(): StaySignedInPreference {
  if (typeof window === 'undefined') return 'never'
  try {
    const saved = window.localStorage.getItem(STAY_SIGNED_IN_KEY)
    if (saved === 'always' || saved === 'never') return saved
    return 'ask'
  } catch {
    return 'ask'
  }
}

export function saveNorenStaySignedInPreference(preference: 'always' | 'never'): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(STAY_SIGNED_IN_KEY, preference)
  } catch {
    // Ignore storage errors in restricted browsing contexts.
  }
}

export async function applyNorenStaySignedInPreference(): Promise<'prompt' | 'done'> {
  const preference = readNorenStaySignedInPreference()
  if (preference === 'ask') return 'prompt'
  if (preference === 'always') {
    await fetch('/api/auth/remember', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    }).catch(() => undefined)
  }
  return 'done'
}

export function StaySignedInPrompt({
  locale,
  onDone,
  showHeader = true,
  headingOrder = 2,
}: {
  locale: ResellerLocale
  onDone: () => void | Promise<void>
  showHeader?: boolean
  headingOrder?: 1 | 2
}) {
  const copy = norenMessages[locale].account.staySignedIn
  const fallbackError = norenMessages[locale].account.actionError
  const [dontAskAgain, setDontAskAgain] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function remember() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/auth/remember', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      })
      const payload = (await res.json().catch(() => ({}))) as { code?: string }
      if (!res.ok) {
        setError(localizedNorenError(locale, payload.code, fallbackError))
        setBusy(false)
        return
      }
      if (dontAskAgain) saveNorenStaySignedInPreference('always')
      await onDone()
    } catch {
      setError(localizedNorenError(locale, 'upstream_unreachable', fallbackError))
      setBusy(false)
    }
  }

  async function decline() {
    if (busy) return
    setBusy(true)
    if (dontAskAgain) saveNorenStaySignedInPreference('never')
    await onDone()
  }

  return (
    <Stack gap="md">
      <Stack gap={4}>
        {showHeader && (
          <Title order={headingOrder} size={headingOrder === 1 ? 'h3' : 'h4'}>
            {copy.title}
          </Title>
        )}
        <Text size="sm" c="dimmed">{copy.description}</Text>
      </Stack>

      {error && <Alert color="red" variant="light" role="alert">{error}</Alert>}

      <Stack gap="sm">
        <Checkbox
          size="xs"
          label={copy.dontAskAgain}
          checked={dontAskAgain}
          onChange={event => setDontAskAgain(event.currentTarget.checked)}
          disabled={busy}
        />
        <Group grow gap="xs">
          <Button type="button" size="sm" variant="default" disabled={busy} onClick={() => void decline()}>
            {copy.notNow}
          </Button>
          <Button type="button" size="sm" loading={busy} onClick={() => void remember()}>
            {copy.remember}
          </Button>
        </Group>
      </Stack>
    </Stack>
  )
}
