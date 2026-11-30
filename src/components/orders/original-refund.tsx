'use client'

import { useEffect, useState } from 'react'
import { z } from 'zod'
import { Alert, Button, Group, Stack, Text, TextInput } from '@mantine/core'
import { decimalAmount, exactMinor, formatMoney } from '@misebako/sdk/money'
import type { ResellerLocale } from '@misebako/sdk/schemas'
import { localizedNorenError, norenMessages } from '@/i18n'

const labels = {
  'en-US': { title: 'Original Payment Refund', request: 'Request Original Refund', withdraw: 'Withdraw Request', amount: 'Requested Amount', wire: 'Refund to Original Payment Method', available: 'Available to Refund',
    hint: 'You cannot spend the requested amount while it is under review. You can withdraw the request before an admin approves it.',
    closeHint: 'Submitting this request closes the order. You cannot retry delivery afterward.', closeRequest: 'Close Order and Request Refund', withdrawHint: 'Withdrawing the request returns the requested amount to your store balance.',
    unavailable: 'Unable to load refund status. Check your connection and try again.', range: (minimum: string, maximum: string) => `Enter an amount from ${minimum} to ${maximum}.`,
    states: ['You can request a refund to your original payment method.','Waiting for admin review.','Approved. Waiting to be sent to the payment provider.','Waiting for the payment provider to confirm.','Refund confirmed by the payment provider.','Request declined. The funds were returned to your store balance.','Request withdrawn. The funds were returned to your store balance.','Refund failed. The funds were returned to your store balance.'] },
  'zh-CN': { title: '原路退款', request: '申请原路退款', withdraw: '撤回申请', amount: '申请金额', wire: '原路退回金额', available: '可申请金额',
    hint: '审核期间不能使用这笔金额。管理员批准前可以撤回申请。', closeHint: '提交申请会关闭这笔订单，之后不能再重试交付。',
    closeRequest: '关闭订单并申请退款', withdrawHint: '撤回后，申请金额将退至商店余额。', unavailable: '无法读取原路退款状态。', range: (minimum: string, maximum: string) => `可申请金额：${minimum} 至 ${maximum}。`,
    states: ['可申请','待管理员审核','已批准，尚未提交退款','等待支付渠道确认','支付渠道已确认退款','申请已驳回，款项已退至商店余额','申请已撤回，款项已退至商店余额','退款失败，款项已退至商店余额'] },
  'zh-HK': { title: '原路退款', request: '申請原路退款', withdraw: '撤回申請', amount: '申請金額', wire: '原路退回金額', available: '可申請金額',
    hint: '審核期間不能使用這筆款項。管理員批准前可以撤回申請。', closeHint: '提交申請會關閉這筆訂單，之後不能再重試交付。',
    closeRequest: '關閉訂單並申請退款', withdrawHint: '撤回後，申請金額將退至商店結餘。', unavailable: '無法讀取原路退款狀態。', range: (minimum: string, maximum: string) => `可申請金額：${minimum} 至 ${maximum}。`,
    states: ['可申請','待管理員審核','已批准，尚未提交退款','等待付款渠道確認','付款渠道已確認退款','申請被拒，款項已退至商店結餘','申請已撤回，款項已退至商店結餘','退款失敗，款項已退至商店結餘'] },
}
const digits = z.string().regex(/^\d+$/), currencyCode = z.string().regex(/^[A-Z]{3}$/)
const response = z.object({ details: z.object({ state: z.string(), caseId: z.uuid().optional(), closesOrder: z.boolean().optional(), minimum: digits.optional(), currency: currencyCode,
  wireCurrency: currencyCode, available: digits, principal: z.string().regex(/^[1-9]\d*$/), gross: digits, paid: digits, wireAmount: digits.optional() }).nullable() })
type Details = NonNullable<z.infer<typeof response>['details']>

export function OriginalRefund({ id, locale, status, refresh }: { id: string; locale: ResellerLocale; status: string; refresh: () => Promise<void> }) {
  const [details, setDetails] = useState<Details | null>(null), [amount, setAmount] = useState('')
  const [action, setAction] = useState<'request' | 'withdraw' | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const [readFailed, setReadFailed] = useState(false), [retry, setRetry] = useState(0)
  const url = `/api/orders/${encodeURIComponent(id)}/original-refund`, text = labels[locale]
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
        const next = res.ok ? response.parse(await res.json()).details : null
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
  let minor = 0n
  try { minor = exactMinor(amount, currency) } catch {}
  const convert = (value: bigint) => value * BigInt(details.gross) / BigInt(details.principal)
  const output = convert(BigInt(details.paid) + minor) - convert(BigInt(details.paid))
  const valid = minor > 0n && minor <= BigInt(available) && output > 0n
  async function submit() {
    if (!details || !action || busy) return
    setBusy(true); setError('')
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify(action === 'request' ? { action, amountMinor: String(minor), previousCase: details.caseId } : { action, caseId: details.caseId }) })
      const result = await res.json()
      if (!res.ok) throw new Error(z.object({ code: z.string() }).parse(result).code)
      setDetails(response.parse(result).details); setAction(null); await refresh()
    } catch (cause) { setError(localizedNorenError(locale, cause instanceof Error ? cause.message : '', norenMessages[locale].orders.actionError)) }
    finally { setBusy(false) }
  }
  const state = text.states[['AVAILABLE','PENDING','APPROVED','PROCESSING','SUCCEEDED','REJECTED','WITHDRAWN','FAILED'].indexOf(details.state)]
  return <Stack gap="xs">
    <Text fw={600}>{text.title}</Text><Text size="sm" role="status">{state}</Text>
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
      BigInt(available) > 0n ? <Button variant="light" onClick={() => { setAmount(decimalAmount(BigInt(available), currency)); setAction('request') }}>{text.request}</Button> :
      details.state === 'PENDING' ? <Button variant="light" onClick={() => setAction('withdraw')}>{text.withdraw}</Button> : null}</Group>
    {error && <Alert color="red" role="alert">{error}</Alert>}
  </Stack>
}
