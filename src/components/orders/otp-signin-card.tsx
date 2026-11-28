'use client'

import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, Button, Group, Paper, Stack, Text, TextInput, Title } from '@mantine/core'
import {
  resolvePublicBotCheck,
  type BotCheckProvider,
  type PublicBotCheck,
  type ResellerLocale,
  type ResellerPublicInfo,
} from '@misebako/sdk/schemas'
import { BotCheckError, useBotCheck } from '@misebako/ui/bot-check'
import { OtpCodeInput } from '@misebako/ui/otp-input'
import { Mail } from 'lucide-react'
import { useBuyer } from '@/components/orders/buyer-provider'
import { localizedNorenError, norenMessages } from '@/i18n'

interface OtpSigninCardProps {
  locale: ResellerLocale
  store?: Pick<ResellerPublicInfo, 'id' | 'botCheck' | 'botCheckProvider' | 'botCheckSiteKey'> | null
  resellerId?: string
  botCheckProvider?: BotCheckProvider
  botCheckSiteKey?: string | null
  botCheck?: PublicBotCheck
  nextPath?: string | null
  onVerified?: () => void
  embedded?: boolean
  title?: string
  subtitle?: string
}

function sanitizeNextPath(candidate?: string | null): string | null {
  if (!candidate) return null
  if (!candidate.startsWith('/') || candidate.startsWith('//') || candidate.includes('\\')) return null
  return candidate
}

function resolveGrantReturnPath(candidate?: string | null): string {
  const safe = sanitizeNextPath(candidate)
  if (safe && /^\/(?:account|orders(?:\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})?)$/i.test(safe)) {
    return safe
  }
  if (typeof window !== 'undefined') {
    const current = window.location.pathname
    if (/^\/(?:account|orders(?:\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})?)$/i.test(current)) {
      return current
    }
  }
  return '/orders'
}

export function OtpSigninCard({
  locale,
  store,
  resellerId,
  botCheckProvider = 'none',
  botCheckSiteKey = null,
  botCheck,
  nextPath,
  onVerified,
  embedded = false,
  title,
  subtitle,
}: OtpSigninCardProps) {
  const router = useRouter()
  const { refresh, broadcastAuth } = useBuyer()
  const t = norenMessages[locale].orders
  const botLabels = norenMessages[locale].botCheck

  const resolvedBotCheck = useMemo(
    () =>
      botCheck ?? resolvePublicBotCheck(
        store ?? {
          botCheckProvider,
          botCheckSiteKey,
        },
      ),
    [botCheck, store, botCheckProvider, botCheckSiteKey],
  )
  const resolvedResellerId = store?.id ?? resellerId
  const safeNext = sanitizeNextPath(nextPath)

  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [codeSent, setCodeSent] = useState(false)
  const [resendCooldown, setResendCooldown] = useState(0)
  const [sending, setSending] = useState(false)
  const [redirecting, setRedirecting] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [otpError, setOtpError] = useState<string | null>(null)

  useEffect(() => {
    if (resendCooldown <= 0) return
    const timer = setInterval(() => {
      setResendCooldown(prev => (prev > 1 ? prev - 1 : 0))
    }, 1000)
    return () => clearInterval(timer)
  }, [resendCooldown])

  const check = useBotCheck(resolvedBotCheck, codeSent ? null : 'guest', {
    locale,
    labels: botLabels,
  })

  function handleStartOver() {
    setCodeSent(false)
    setCode('')
    setNotice(null)
    setError(null)
    setOtpError(null)
    setResendCooldown(0)
    check.reset()
  }

  async function handleSendCode(e: FormEvent) {
    e.preventDefault()
    if (!email.trim() || sending || verifying || redirecting) return
    if (codeSent && resendCooldown > 0) return
    if (!codeSent && check.blocked) return

    setSending(true)
    setError(null)
    setOtpError(null)
    setNotice(null)
    let usedBotToken = false

    try {
      const botCheckToken = !codeSent ? await check.verify() : undefined
      usedBotToken = Boolean(botCheckToken)

      const res = await fetch('/api/auth/send-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(resolvedResellerId ? { resellerId: resolvedResellerId } : {}),
          email: email.trim(),
          ...(botCheckToken ? { botCheckToken } : {}),
          locale,
          nextPath: resolveGrantReturnPath(safeNext),
        }),
      })
      const payload = await res.json().catch(() => ({})) as {
        code?: string
        method?: 'email' | 'main_auth'
        authorizeUrl?: string
      }
      if (!res.ok) {
        if (payload.code === 'bot_check_required') {
          if (codeSent) {
            setCodeSent(false)
            setCode('')
          }
          setError(t.botCheckRequired)
        } else {
          setError(localizedNorenError(locale, payload.code, t.authFailed))
        }
        return
      }
      if (payload.method === 'main_auth' && payload.authorizeUrl) {
        setRedirecting(true)
        setNotice(t.redirectingSignIn)
        window.location.assign(payload.authorizeUrl)
        return
      }
      setCodeSent(true)
      setResendCooldown(60)
      setNotice(t.codeSentToast)
    } catch (cause) {
      if (cause instanceof BotCheckError) {
        setError(localizedNorenError(locale, cause.code, t.authFailed))
      } else {
        setError(localizedNorenError(locale, 'upstream_unreachable', t.authFailed))
      }
    } finally {
      if (usedBotToken || check.response) check.reset()
      setSending(false)
    }
  }

  async function handleVerifyCode(e: FormEvent) {
    e.preventDefault()
    if (!email.trim()) {
      setError(localizedNorenError(locale, 'invalid_request', t.authFailed))
      return
    }
    if (!/^\d{6}$/.test(code.trim())) {
      setOtpError(t.invalidOtpLength)
      return
    }
    setVerifying(true)
    setError(null)
    setOtpError(null)
    try {
      const res = await fetch('/api/auth/verify-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(resolvedResellerId ? { resellerId: resolvedResellerId } : {}),
          email: email.trim(),
          code: code.trim(),
          locale,
        }),
      })
      const payload = await res.json().catch(() => ({})) as { code?: string }
      if (!res.ok) {
        setOtpError(localizedNorenError(locale, payload.code, t.authFailed))
        return
      }
      await refresh()
      broadcastAuth('signin')
      if (onVerified) {
        onVerified()
      } else if (safeNext) {
        router.push(safeNext)
        router.refresh()
      } else {
        router.refresh()
      }
    } catch {
      setError(localizedNorenError(locale, 'upstream_unreachable', t.authFailed))
    } finally {
      setVerifying(false)
    }
  }

  const heading = title !== undefined ? title : t.signInTitle
  const description = subtitle !== undefined ? subtitle : t.signInSubtitle

  const content = (
    <Stack gap="md">
      {(heading || description) && (
        <div>
          {heading && <Title order={2} size="h4">{heading}</Title>}
          {description && (
            <Text size="sm" c="dimmed" mt={heading ? 4 : 0}>
              {description}
            </Text>
          )}
        </div>
      )}

      {notice && (
        <Alert color="teal" variant="light" role="status">
          {notice}
        </Alert>
      )}
      {error && (
        <Alert color="red" variant="light" role="alert">
          {error}
        </Alert>
      )}

      <form onSubmit={codeSent ? handleVerifyCode : handleSendCode}>
        <Stack gap="sm">
          <TextInput
            type="email"
            required
            autoComplete="email"
            label={t.emailLabel}
            placeholder={t.emailPlaceholder}
            leftSection={<Mail size={16} aria-hidden="true" />}
            value={email}
            onChange={e => setEmail(e.currentTarget.value)}
            disabled={sending || verifying || redirecting || codeSent}
          />

          {!codeSent && check.field}

          {codeSent && (
            <OtpCodeInput
              required
              label={t.codeLabel}
              value={code}
              onChange={next => {
                setCode(next)
                if (otpError) setOtpError(null)
              }}
              error={otpError ?? undefined}
              disabled={verifying}
              autoFocus
            />
          )}

          {!codeSent ? (
            <Button type="submit" loading={sending || redirecting} disabled={check.blocked || redirecting}>
              {redirecting ? t.redirectingSignIn : sending ? t.sendingCode : t.sendCode}
            </Button>
          ) : (
            <Group justify="space-between" gap="xs" wrap="wrap">
              <Group gap="xs">
                <Button
                  type="button"
                  variant="subtle"
                  size="xs"
                  onClick={handleSendCode}
                  loading={sending}
                  disabled={verifying || resendCooldown > 0}
                >
                  {resendCooldown > 0 ? t.resendIn(resendCooldown) : t.resendCode}
                </Button>
                <Button
                  type="button"
                  variant="subtle"
                  color="gray"
                  size="xs"
                  onClick={handleStartOver}
                  disabled={sending || verifying}
                >
                  {t.startOver}
                </Button>
              </Group>
              <Button type="submit" loading={verifying} disabled={code.trim().length !== 6}>
                {verifying ? t.verifyingCode : t.verifyCode}
              </Button>
            </Group>
          )}
        </Stack>
      </form>
    </Stack>
  )

  if (embedded) return content

  return (
    <Paper withBorder radius="md" p="lg" maw={480} mx="auto">
      {content}
    </Paper>
  )
}
