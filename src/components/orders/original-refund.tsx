'use client'

import { useEffect, useState } from 'react'
import { z } from 'zod'
import { Alert, Button, Group, Stack, Text, TextInput } from '@mantine/core'
import { decimalAmount, formatMoney, refundPreview } from '@misebako/sdk/money'
import { resellerOriginalRefundResponseSchema, type ResellerLocale, type ResellerOriginalRefundResponse } from '@misebako/sdk/schemas'
import { localizedNorenError, norenMessages } from '@/i18n'

type RefundDetails = NonNullable<ResellerOriginalRefundResponse['details']>

export function OriginalRefund({ id, locale, status, refresh }: { id: string; locale: ResellerLocale; status: string; refresh: () => Promise<void> }) {
  const [details, setDetails] = useState<RefundDetails | null>(null), [amount, setAmount] = useState('')
  const [action, setAction] = useState<'request' | 'withdraw' | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const [readFailed, setReadFailed] = useState(false), [retry, setRetry] = useState(0)
  const url = `/api/orders/${encodeURIComponent(id)}/original-refund`, text = norenMessages[locale].originalRefund
  const pending = !!details && ['PENDING','APPROVED','PROCESSING'].includes(details.state)
  useEffect(() => {
    if (busy) return
    const controller = new AbortController()
    let loading = false
    async function read() {
      if (loading || document.hidden) return
      loading = true
      try {
        const res = await fetch(url, { signal: controller.signal, cache: 'no-store' })
        if (!res.ok && ![401,403,404].includes(res.status)) throw new Error()
        const next = res.ok ? resellerOriginalRefundResponseSchema.parse(await res.json()).details : null
        if (!controller.signal.aborted) { setReadFailed(false); setDetails(next) }
      } catch { if (!controller.signal.aborted) setReadFailed(true) } finally { loading = false }
    }
    void read()
    document.addEventListener('visibilitychange', read)
    const timer = pending ? window.setInterval(read, 15000) : undefined
    return () => { controller.abort(); document.removeEventListener('visibilitychange', read); window.clearInterval(timer) }
  }, [url, status, busy, pending, retry])
  if (readFailed) return <Group gap="xs" role="status"><Text size="sm">{text.unavailable}</Text>
    <Button size="compact-sm" variant="default" onClick={() => setRetry(value => value + 1)}>{norenMessages[locale].orders.retryLoad}</Button></Group>
  if (!details) return null
  const { available, currency, wireCurrency } = details
  const { minor, output, canRequest, valid } = refundPreview(amount, details)
  async function submit() {
    if (!details || !action || busy || (action === 'request' && !valid)) return
    setBusy(true); setError('')
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify(action === 'request' ? { action, amountMinor: String(minor), previousCase: details.caseId } : { action, caseId: details.caseId }) })
      const result = await res.json()
      if (!res.ok) throw new Error(z.object({ code: z.string() }).parse(result).code)
      setDetails(resellerOriginalRefundResponseSchema.parse(result).details); setAction(null); await refresh()
    } catch (cause) { setError(localizedNorenError(locale, cause instanceof Error ? cause.message : '', norenMessages[locale].orders.actionError)) }
    finally { setBusy(false) }
  }
  return <Stack gap="xs">
    <Text fw={600}>{text.title}</Text><Text size="sm" role="status">{text.states[details.state]}</Text>
    {details.amount && <Text size="sm">{text.amount}: {formatMoney(BigInt(details.amount), currency, locale)}</Text>}
    {details.wireAmount && <Text size="sm">{text.wire}: {formatMoney(BigInt(details.wireAmount), wireCurrency, locale)}</Text>}
    {BigInt(available) > 0n && <Text size="sm">{text.available}: {formatMoney(BigInt(available), currency, locale)}</Text>}
    {action === 'request' && <>{details.closesOrder && <Text size="sm" fw={600}>{text.closeHint}</Text>}<Text size="sm">{text.hint}</Text>
      <TextInput label={`${text.amount} (${currency})`} value={amount} inputMode="decimal"
        error={amount && !valid ? text.range(formatMoney(BigInt(details.minimum ?? 1), currency, locale), formatMoney(BigInt(available), currency, locale)) : undefined}
        onChange={event => setAmount(event.currentTarget.value)} />
      {valid && <Text size="sm">{text.wire}: {formatMoney(output, wireCurrency, locale)}</Text>}</>}
    {action === 'withdraw' && <Text size="sm">{text.withdrawHint}</Text>}
    <Group gap="xs">{action ? <><Button disabled={busy} variant="default" onClick={() => setAction(null)}>{norenMessages[locale].region.back}</Button>
      <Button color="red" loading={busy} disabled={action === 'request' && !valid} onClick={() => void submit()}>{action === 'request' ? details.closesOrder ? text.closeRequest : text.request : text.withdraw}</Button></> :
      canRequest ? <Button variant="light" onClick={() => { setAmount(decimalAmount(BigInt(available), currency)); setAction('request') }}>{text.request}</Button> :
      details.state === 'PENDING' ? <Button variant="light" onClick={() => setAction('withdraw')}>{text.withdraw}</Button> : null}</Group>
    {error && <Alert color="red" role="alert">{error}</Alert>}
  </Stack>
}
