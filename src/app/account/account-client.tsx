'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import {
  ActionIcon,
  Alert,
  Anchor,
  Avatar,
  Badge,
  Button,
  CopyButton,
  DataList,
  EmptyState,
  Grid,
  Group,
  Loader,
  Modal,
  Paper,
  Stack,
  Text,
  ThemeIcon,
  Title,
  Tooltip,
} from '@mantine/core'
import { formatPrice } from '@misebako/sdk/money'
import {
  resolvePublicBotCheck,
  type ResellerBuyerProfileResponse,
  type ResellerLocale,
  type ResellerPhoneConfigResponse,
  type ResellerPhoneSendInput,
  type ResellerPhoneSendResponse,
  type ResellerPhoneVerifyInput,
  type ResellerPhoneVerifyResponse,
  type ResellerPublicInfo,
} from '@misebako/sdk/schemas'
import { PhoneVerifyModal } from '@misebako/ui/phone-verify-modal'
import { Check, Copy, Laptop, LogOut, RefreshCw, Smartphone, Trash2 } from 'lucide-react'
import { useBuyer } from '@/components/orders/buyer-provider'
import { OtpSigninCard } from '@/components/orders/otp-signin-card'
import { useGrantExchange } from '@/components/orders/use-grant-exchange'
import { localizedNorenError, norenMessages } from '@/i18n'
import { forgetRecentOrders, readRecentOrders, type RecentOrderEntry } from '@/shared/recent-orders'

class NorenApiError extends Error {
  readonly code: string
  constructor(code: string) {
    super(code)
    this.code = code
  }
}

async function fetchNorenJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { cache: 'no-store', ...init })
  const payload = (await res.json().catch(() => ({}))) as { code?: string }
  if (!res.ok) {
    throw new NorenApiError(payload.code ?? 'network')
  }
  return payload as T
}

export function AccountClient({
  locale,
  store,
  initialSession,
  initialGrant = null,
  nextPath,
}: {
  locale: ResellerLocale
  store: ResellerPublicInfo | null
  initialSession: ResellerBuyerProfileResponse | null
  initialGrant?: string | null
  nextPath?: string | null
}) {
  const { session: liveSession, refresh, signOut } = useBuyer()
  const session = liveSession ?? initialSession
  const t = norenMessages[locale].account
  const ordT = norenMessages[locale].orders
  const pCopy = norenMessages[locale].phone
  const botLabels = norenMessages[locale].botCheck

  const { exchanging, exchangeError } = useGrantExchange({
    initialGrant,
    errorFallback: ordT.exchangeFailed,
    replacePath: '/account',
  })

  const resolvedBotCheck = useMemo(() => resolvePublicBotCheck(store), [store])

  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [confirmRevokeId, setConfirmRevokeId] = useState('')
  const [confirmRevokeOthers, setConfirmRevokeOthers] = useState(false)
  const [revokeAllOpen, setRevokeAllOpen] = useState(false)
  const [revokeAllError, setRevokeAllError] = useState<string | null>(null)
  const [phoneModalMode, setPhoneModalMode] = useState<'bind' | 'rebind' | null>(null)
  const [verifyEmailOpen, setVerifyEmailOpen] = useState(false)
  const [recentOrders, setRecentOrders] = useState<RecentOrderEntry[]>([])

  const phoneVerified = Boolean(session?.phone?.verified)
  const phoneMask = session?.phone?.mask ?? null
  const showPhoneCard = Boolean(session && (session.smsEnabled || phoneVerified))

  useEffect(() => {
    setRecentOrders(readRecentOrders())
  }, [session?.email])

  const formatDate = (iso: string) => (
    <time dateTime={iso} suppressHydrationWarning>
      {new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))}
    </time>
  )

  async function handleRefresh() {
    if (busy) return
    setBusy(true)
    setNotice(null)
    setActionError(null)
    try {
      const ok = await refresh()
      if (!ok) {
        setActionError(t.actionError)
      }
    } finally {
      setBusy(false)
    }
  }

  async function handleRevokeOne(sessionId: string) {
    if (busy) return
    setBusy(true)
    setNotice(null)
    setActionError(null)
    try {
      const res = await signOut({ scope: 'one', sessionId })
      if (!res.ok) {
        setActionError(localizedNorenError(locale, res.code, t.actionError))
        return
      }
      setConfirmRevokeId('')
      if (!res.data.signedOut) {
        setNotice(t.revokedOne)
      }
    } finally {
      setBusy(false)
    }
  }

  async function handleRevokeOthers() {
    if (busy) return
    setBusy(true)
    setNotice(null)
    setActionError(null)
    try {
      const res = await signOut({ scope: 'others' })
      if (!res.ok) {
        setActionError(localizedNorenError(locale, res.code, t.actionError))
        return
      }
      setConfirmRevokeOthers(false)
      setNotice(t.revokedOthers(res.data.revokedCount))
    } finally {
      setBusy(false)
    }
  }

  async function handleRevokeAll() {
    if (busy) return
    setBusy(true)
    setNotice(null)
    setRevokeAllError(null)
    try {
      const res = await signOut({ scope: 'all' })
      if (!res.ok) {
        setRevokeAllError(localizedNorenError(locale, res.code, t.actionError))
        return
      }
      setRevokeAllOpen(false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Stack gap="lg" maw={760} mx="auto">
      {exchanging ? (
        <Paper withBorder radius="md" p="xl">
          <Group gap="sm" justify="center" role="status">
            <Loader size="sm" />
            <Text size="sm" c="dimmed">{ordT.exchangingGrant}</Text>
          </Group>
        </Paper>
      ) : !session ? (
        <Stack gap="lg">
          <Stack gap={4}>
            <Title order={1} size="h2">{t.title}</Title>
            <Text size="sm" c="dimmed">{t.subtitle}</Text>
          </Stack>
          {exchangeError && (
            <Alert color="red" variant="light" role="alert">
              {exchangeError}
            </Alert>
          )}
          <OtpSigninCard locale={locale} store={store} nextPath={nextPath ?? '/account'} />
          {recentOrders.length > 0 && (
            <RecentOrdersCard
              title={t.recentOrdersTitle}
              hint={t.recentOrdersHint}
              forgetLabel={t.forgetRecentOrders}
              cancelLabel={t.cancel}
              copyLabel={ordT.copyOrderId}
              copiedLabel={ordT.orderIdCopied}
              entries={recentOrders}
              locale={locale}
              onForget={() => {
                forgetRecentOrders()
                setRecentOrders([])
              }}
            />
          )}
        </Stack>
      ) : (
        <Stack gap="lg">
          <Group justify="space-between" align="center" wrap="wrap" gap="sm">
            <Group wrap="nowrap">
              <Avatar size={44} radius="xl" color="blue" aria-hidden="true">
                {session.email[0]?.toUpperCase() ?? 'U'}
              </Avatar>
              <Stack gap={2} miw={0}>
                <Title order={1} size="h2">{t.title}</Title>
                <Group gap="xs" wrap="wrap">
                  <Text size="sm" c="dimmed" style={{ overflowWrap: 'anywhere' }}>
                    {session.email}
                  </Text>
                  <Badge variant="light" color={session.hasMainAccount ? 'blue' : 'gray'} size="sm">
                    {session.hasMainAccount ? t.mainAccountLinked : t.guestOnlyBadge}
                  </Badge>
                </Group>
              </Stack>
            </Group>
            <Group gap="md">
              <Anchor component={Link} href="/orders" size="sm">{t.openOrders}</Anchor>
              <Anchor component={Link} href="/cart" size="sm">{t.openCart}</Anchor>
            </Group>
          </Group>

          {notice && (
            <Alert color="teal" variant="light" role="status">
              {notice}
            </Alert>
          )}

          {actionError && (
            <Alert color="red" variant="light" role="alert">
              <Group justify="space-between" align="center" gap="sm" wrap="wrap">
                <Text size="sm">{actionError}</Text>
                <Button size="xs" variant="default" disabled={busy} onClick={() => void handleRefresh()}>
                  {t.refresh}
                </Button>
              </Group>
            </Alert>
          )}

          {session.walletAvailableMinor !== null && (
            <Paper component="article" withBorder radius="md" p={{ base: 'md', sm: 'lg' }}>
              <Stack gap="xs">
                <Group justify="space-between" gap="sm">
                  <Text size="sm" fw={500}>{t.walletBalanceLabel}</Text>
                  <Badge variant="default" size="sm">{session.currency}</Badge>
                </Group>
                <Text fz="h2" fw={700} lh={1.2}>
                  {formatPrice(BigInt(session.walletAvailableMinor), session.currency, locale)}
                </Text>
                <Text size="xs" c="dimmed">{t.walletManageHint}</Text>
              </Stack>
            </Paper>
          )}

          {showPhoneCard && (
            <Paper withBorder radius="md" p={{ base: 'md', sm: 'lg' }} id="phone">
              <Grid gap="lg" align="center">
                <Grid.Col span={{ base: 12, md: 5 }}>
                  <Group gap="xs">
                    <ThemeIcon variant="light" radius="md" size="md" color={phoneVerified ? 'teal' : 'gray'}>
                      <Smartphone size={16} aria-hidden />
                    </ThemeIcon>
                    <Title order={2} size="h4">{pCopy.sectionTitle}</Title>
                    <Badge color={phoneVerified ? 'teal' : 'gray'} variant="light" size="sm">
                      {phoneVerified ? pCopy.verifiedBadge : pCopy.unverifiedBadge}
                    </Badge>
                  </Group>
                </Grid.Col>
                <Grid.Col span={{ base: 12, md: 7 }}>
                  <Stack gap="sm">
                    {phoneVerified && phoneMask && (
                      <Group gap="xs">
                        <Text size="sm" c="dimmed">{pCopy.currentPhone}:</Text>
                        <Text size="sm" fw={600}>{phoneMask}</Text>
                      </Group>
                    )}
                    {!session.mailboxVerified ? (
                      <Stack gap="xs" align="flex-start">
                        <Text size="xs" c="dimmed">{pCopy.verifyEmailFirstHint}</Text>
                        <Button
                          variant="light"
                          size="sm"
                          disabled={busy}
                          onClick={() => setVerifyEmailOpen(true)}
                        >
                          {pCopy.verifyEmailFirstButton}
                        </Button>
                      </Stack>
                    ) : (
                      <Group gap="xs">
                        <Button
                          variant={phoneVerified ? 'light' : 'filled'}
                          size="sm"
                          disabled={busy}
                          onClick={() => setPhoneModalMode(phoneVerified ? 'rebind' : 'bind')}
                        >
                          {phoneVerified ? pCopy.rebindButton : pCopy.bindButton}
                        </Button>
                      </Group>
                    )}
                  </Stack>
                </Grid.Col>
              </Grid>
            </Paper>
          )}

          <Paper withBorder radius="md" p={{ base: 'md', sm: 'lg' }}>
            <Stack gap="md">
              <Group justify="space-between" align="flex-start" wrap="wrap" gap="xs">
                <Stack gap={2}>
                  <Group gap="xs">
                    <Title order={2} size="h4">{t.sessionsTitle}</Title>
                    <Badge variant="light" color="gray" size="sm">{session.sessions.length}</Badge>
                  </Group>
                  <Text size="xs" c="dimmed">{t.sessionsSubtitle}</Text>
                </Stack>
                <Group gap="xs">
                  {session.sessions.length > 1 && (
                    confirmRevokeOthers ? (
                      <>
                        <Button size="xs" variant="default" disabled={busy} onClick={() => setConfirmRevokeOthers(false)}>
                          {t.cancel}
                        </Button>
                        <Button size="xs" color="red" loading={busy} onClick={() => void handleRevokeOthers()}>
                          {t.revokeOthersConfirm}
                        </Button>
                      </>
                    ) : (
                      <Button
                        size="xs"
                        variant="light"
                        color="red"
                        disabled={busy}
                        onClick={() => setConfirmRevokeOthers(true)}
                      >
                        {t.revokeOthers}
                      </Button>
                    )
                  )}
                  <Tooltip label={t.refresh}>
                    <ActionIcon
                      variant="default"
                      size="md"
                      aria-label={t.refresh}
                      disabled={busy}
                      onClick={() => void handleRefresh()}
                    >
                      <RefreshCw size={15} aria-hidden />
                    </ActionIcon>
                  </Tooltip>
                </Group>
              </Group>

              {session.sessions.length === 0 ? (
                <EmptyState icon={<Laptop aria-hidden />} title={t.sessionsEmpty} description={t.sessionsEmptyHint}>
                  <EmptyState.Actions>
                    <Button size="xs" variant="default" disabled={busy} onClick={() => void handleRefresh()}>
                      {t.refresh}
                    </Button>
                  </EmptyState.Actions>
                </EmptyState>
              ) : (
                <Stack gap="xs">
                  {session.sessions.map(item => (
                    <Paper key={item.id} withBorder radius="md" p="sm">
                      <Group justify="space-between" align="flex-start" wrap="wrap" gap="xs">
                        <Group align="flex-start" gap="sm" wrap="nowrap" miw={0} flex={1}>
                          <ThemeIcon variant="light" color={item.current ? 'teal' : 'gray'} radius="sm" size="lg" aria-hidden>
                            <Laptop size={18} aria-hidden />
                          </ThemeIcon>
                          <Stack gap={3} miw={0}>
                            <Group gap={6} wrap="wrap">
                              <Text size="sm" fw={600}>
                                {t.otherDevice}
                              </Text>
                              {item.current && (
                                <Badge size="xs" color="teal" variant="light">
                                  {t.currentDevice}
                                </Badge>
                              )}
                            </Group>
                            <Text size="xs" c="dimmed">
                              {t.signedInAt}: {formatDate(item.createdAt)} · {t.expiresAt}: {formatDate(item.expiresAt)}
                            </Text>
                          </Stack>
                        </Group>
                        <Group gap={6}>
                          {confirmRevokeId === item.id ? (
                            <>
                              <Button size="xs" variant="default" disabled={busy} onClick={() => setConfirmRevokeId('')}>
                                {t.cancel}
                              </Button>
                              <Button size="xs" color="red" loading={busy} onClick={() => void handleRevokeOne(item.id)}>
                                {t.revokeConfirm}
                              </Button>
                            </>
                          ) : (
                            <Button
                              size="xs"
                              variant="subtle"
                              color={item.current ? 'red' : 'gray'}
                              disabled={busy}
                              leftSection={<LogOut size={14} aria-hidden />}
                              onClick={() => setConfirmRevokeId(item.id)}
                            >
                              {t.revoke}
                            </Button>
                          )}
                        </Group>
                      </Group>
                    </Paper>
                  ))}
                </Stack>
              )}

              {session.sessions.length > 0 && (
                <Group justify="flex-end">
                  <Button
                    size="xs"
                    variant="subtle"
                    color="red"
                    disabled={busy}
                    onClick={() => {
                      setRevokeAllError(null)
                      setRevokeAllOpen(true)
                    }}
                  >
                    {t.revokeAll}
                  </Button>
                </Group>
              )}
            </Stack>
          </Paper>

          {recentOrders.length > 0 && (
            <RecentOrdersCard
              title={t.recentOrdersTitle}
              hint={t.recentOrdersHint}
              forgetLabel={t.forgetRecentOrders}
              cancelLabel={t.cancel}
              copyLabel={ordT.copyOrderId}
              copiedLabel={ordT.orderIdCopied}
              entries={recentOrders}
              locale={locale}
              onForget={() => {
                forgetRecentOrders()
                setRecentOrders([])
              }}
            />
          )}

          <PhoneVerifyModal
            opened={phoneModalMode !== null}
            mode={phoneModalMode ?? 'bind'}
            locale={locale}
            botCheck={resolvedBotCheck}
            labels={{
              modalBindTitle: pCopy.modalBindTitle,
              modalRebindTitle: pCopy.modalRebindTitle,
              unavailableNotice: pCopy.unavailableNotice,
              rebindStep1Title: pCopy.rebindStep1Title,
              rebindStep1Desc: pCopy.rebindStep1Desc,
              oldPhoneLostHint: pCopy.oldPhoneLostHint,
              rebindStep2Title: pCopy.rebindStep2Title,
              rebindStep2Desc: pCopy.rebindStep2Desc,
              callingCodeLabel: pCopy.callingCodeLabel,
              phoneNumberLabel: pCopy.phoneNumberLabel,
              phoneNumberPlaceholder: pCopy.phoneNumberPlaceholder,
              codeLabel: pCopy.codeLabel,
              sendCode: pCopy.sendCode,
              resendIn: pCopy.resendIn,
              verifyAndBind: pCopy.verifyAndBind,
              verifyOldContinue: pCopy.verifyOldContinue,
              verifyAndRebind: pCopy.verifyAndRebind,
              codeSentHint: pCopy.codeSentHint,
              close: norenMessages[locale].nav.close,
              botCheck: botLabels,
            }}
            formatError={code => localizedNorenError(locale, code, pCopy.failedFallback)}
            onLoadConfig={() => fetchNorenJson<ResellerPhoneConfigResponse>('/api/auth/phone/config')}
            onSendCode={(input: ResellerPhoneSendInput) =>
              fetchNorenJson<ResellerPhoneSendResponse>('/api/auth/phone/send', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...input, locale }),
              })}
            onVerifyCode={(input: ResellerPhoneVerifyInput) =>
              fetchNorenJson<ResellerPhoneVerifyResponse>('/api/auth/phone/verify', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(input),
              })}
            onClose={() => setPhoneModalMode(null)}
            onVerified={res => {
              setPhoneModalMode(null)
              setNotice(res.purpose === 'rebind_new' ? pCopy.rebindSuccess : pCopy.bindSuccess)
              void refresh()
            }}
          />

          <Modal
            opened={verifyEmailOpen}
            onClose={() => setVerifyEmailOpen(false)}
            title={pCopy.verifyEmailTitle}
            centered
            closeButtonProps={{ 'aria-label': norenMessages[locale].nav.close }}
          >
            <OtpSigninCard
              locale={locale}
              store={store}
              embedded
              title=""
              subtitle={pCopy.verifyEmailSubtitle}
              onVerified={() => {
                setVerifyEmailOpen(false)
                setPhoneModalMode(phoneVerified ? 'rebind' : 'bind')
              }}
            />
          </Modal>

          <Modal
            opened={revokeAllOpen}
            onClose={() => { if (!busy) setRevokeAllOpen(false) }}
            title={t.revokeAllTitle}
            centered
            closeButtonProps={{ 'aria-label': norenMessages[locale].nav.close, disabled: busy }}
          >
            <Stack gap="md">
              <Text size="sm" c="dimmed">{t.revokeAllHint}</Text>
              {revokeAllError && (
                <Alert color="red" variant="light" role="alert">
                  {revokeAllError}
                </Alert>
              )}
              <Group justify="flex-end" gap="xs">
                <Button variant="default" disabled={busy} onClick={() => setRevokeAllOpen(false)}>
                  {t.cancel}
                </Button>
                <Button color="red" loading={busy} onClick={() => void handleRevokeAll()}>
                  {t.revokeAllConfirm}
                </Button>
              </Group>
            </Stack>
          </Modal>
        </Stack>
      )}
    </Stack>
  )
}

function RecentOrdersCard({
  title,
  hint,
  forgetLabel,
  cancelLabel,
  copyLabel,
  copiedLabel,
  entries,
  locale,
  onForget,
}: {
  title: string
  hint: string
  forgetLabel: string
  cancelLabel: string
  copyLabel: string
  copiedLabel: string
  entries: RecentOrderEntry[]
  locale: ResellerLocale
  onForget: () => void
}) {
  const [confirmForget, setConfirmForget] = useState(false)

  return (
    <Paper withBorder radius="md" p="lg">
      <Stack gap="sm">
        <Group justify="space-between" align="flex-start" wrap="wrap" gap="xs">
          <Stack gap={2}>
            <Title order={2} size="h4">{title}</Title>
            <Text size="xs" c="dimmed">{hint}</Text>
          </Stack>
          {confirmForget ? (
            <Group gap="xs">
              <Button size="xs" variant="default" onClick={() => setConfirmForget(false)}>
                {cancelLabel}
              </Button>
              <Button
                size="xs"
                color="red"
                onClick={() => {
                  setConfirmForget(false)
                  onForget()
                }}
              >
                {forgetLabel}
              </Button>
            </Group>
          ) : (
            <Button
              size="xs"
              variant="subtle"
              color="red"
              leftSection={<Trash2 size={14} aria-hidden />}
              onClick={() => setConfirmForget(true)}
            >
              {forgetLabel}
            </Button>
          )}
        </Group>

        <DataList withDivider>
          {entries.map(entry => (
            <DataList.Item key={entry.id}>
              <DataList.ItemLabel>
                <Anchor component={Link} href={`/orders/${encodeURIComponent(entry.id)}`} size="sm" fw={600}>
                  {entry.title}
                </Anchor>
                <Text size="xs" c="dimmed">
                  <time dateTime={entry.createdAt} suppressHydrationWarning>
                    {new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(
                      new Date(entry.createdAt),
                    )}
                  </time>
                </Text>
              </DataList.ItemLabel>
              <DataList.ItemValue>
                <CopyButton value={entry.id}>
                  {({ copied, copy }) => (
                    <Button
                      size="xs"
                      variant={copied ? 'filled' : 'default'}
                      color={copied ? 'teal' : undefined}
                      leftSection={copied ? <Check size={13} aria-hidden /> : <Copy size={13} aria-hidden />}
                      onClick={copy}
                    >
                      {copied ? copiedLabel : copyLabel}
                    </Button>
                  )}
                </CopyButton>
              </DataList.ItemValue>
            </DataList.Item>
          ))}
        </DataList>
      </Stack>
    </Paper>
  )
}
