'use client'

import { useEffect, useState } from 'react'
import { z } from 'zod'
import { Alert, Button, Group, Stack, Text, TextInput } from '@mantine/core'
import { decimalAmount, formatMoney, refundPreview } from '@misebako/sdk/money'
import { resellerOriginalRefundResponseSchema, type ResellerLocale, type ResellerOriginalRefundResponse } from '@misebako/sdk/schemas'
import { localizedNorenError, norenMessages } from '@/i18n'

type RefundDetails = NonNullable<ResellerOriginalRefundResponse['details']>

const labels = {
  'en-US': { title: 'Original Payment Refund', request: 'Request', withdraw: 'Withdraw', amount: 'Requested Amount', wire: 'Amount to Original Payment Method', available: 'Available to Refund',
    hint: 'You cannot spend the requested amount while it is under review. You can withdraw the request before an admin approves it.',
    closeHint: 'Submitting this request closes this item. You cannot retry delivery afterward.', closeRequest: 'Close Item and Request Refund', withdrawHint: 'Withdrawing returns the requested amount to your balance.',
    unavailable: 'Unable to load refund status. Check your connection and try again.', range: (minimum: string, maximum: string) => `Enter an amount from ${minimum} to ${maximum}.`,
    states: { AVAILABLE: 'Available to Request', PENDING: 'Awaiting Review', APPROVED: 'Approved, Not Submitted', PROCESSING: 'Awaiting Provider Confirmation',
      SUCCEEDED: 'Refund Confirmed', REJECTED: 'Declined — Returned to Balance', WITHDRAWN: 'Withdrawn — Returned to Balance', FAILED: 'Failed — Returned to Balance' } },
  'zh-CN': { title: '原路退款', request: '申请', withdraw: '撤回', amount: '申请金额', wire: '原路退回金额', available: '可申请金额',
    hint: '审核期间不能使用这笔金额。管理员批准前可以撤回申请。', closeHint: '提交申请会关闭此商品，之后不能再重试交付。',
    closeRequest: '关闭商品并申请退款', withdrawHint: '撤回后，申请金额将退至余额。', unavailable: '无法读取退款状态，请检查网络后重试。', range: (minimum: string, maximum: string) => `可申请金额：${minimum} 至 ${maximum}。`,
    states: { AVAILABLE: '可申请', PENDING: '待管理员审核', APPROVED: '已批准，尚未提交退款', PROCESSING: '等待支付渠道确认', SUCCEEDED: '支付渠道已确认退款',
      REJECTED: '申请已驳回，款项已退至余额', WITHDRAWN: '申请已撤回，款项已退至余额', FAILED: '退款失败，款项已退至余额' } },
  'zh-HK': { title: '原路退款', request: '申請', withdraw: '撤回', amount: '申請金額', wire: '原路退回金額', available: '可申請金額',
    hint: '審核期間不能使用這筆款項。管理員批准前可以撤回申請。', closeHint: '提交申請會關閉此商品，之後不能再重試交付。',
    closeRequest: '關閉商品並申請退款', withdrawHint: '撤回後，申請金額將退至餘額。', unavailable: '無法讀取退款狀態，請檢查網絡連線後再試。', range: (minimum: string, maximum: string) => `可申請金額：${minimum} 至 ${maximum}。`,
    states: { AVAILABLE: '可申請', PENDING: '待管理員審核', APPROVED: '已批准，尚未提交退款', PROCESSING: '等待付款渠道確認', SUCCEEDED: '付款渠道已確認退款',
      REJECTED: '申請被拒，款項已退至餘額', WITHDRAWN: '申請已撤回，款項已退至餘額', FAILED: '退款失敗，款項已退至餘額' } },
}

export function OriginalRefund({ id, locale, status, refresh }: { id: string; locale: ResellerLocale; status: string; refresh: () => Promise<void> }) {
  const [details, setDetails] = useState<RefundDetails | null>(null), [amount, setAmount] = useState('')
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
