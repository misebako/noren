import { z } from 'zod'
import { getNorenEnv } from '@/server/env'
import { readBuyerTokenFromCookieHeader } from '@/server/session-cookies'
import { unauthorizedSessionResponse, unconfiguredResponse } from '@/server/route-helpers'

const mutation = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('request'), previousCase: z.uuid().optional(), amountMinor: z.string().regex(/^[1-9]\d{0,18}$/) }),
  z.strictObject({ action: z.literal('withdraw'), caseId: z.uuid() }),
])

async function handle(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params
  if (!z.uuid().safeParse(id).success) return Response.json({ code: 'invalid_request' }, { status: 400 })
  const config = getNorenEnv()
  if (!config.configured) return unconfiguredResponse()
  const token = readBuyerTokenFromCookieHeader(request.headers.get('cookie'))
  if (!token) return unauthorizedSessionResponse()
  let body: string | undefined
  if (request.method === 'POST') {
    if (request.headers.get('origin') !== new URL(request.url).origin) return Response.json({ code: 'forbidden' }, { status: 403 })
    const parsed = mutation.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return Response.json({ code: 'invalid_request' }, { status: 400 })
    body = JSON.stringify(parsed.data)
  }
  try {
    const result = await fetch(`${config.upstreamOrigin}/api/v1/reseller-edge/orders/${id}/original-refund`, { method: request.method, body,
      headers: { authorization: `Bearer ${config.apiKey}`, 'x-reseller-buyer-token': token, 'content-type': 'application/json' },
      redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(10000) })
    if (result.status >= 300 && result.status < 400) {
      return Response.json({ code: 'upstream_unreachable' }, { status: 502 })
    }
    return new Response(result.body, { status: result.status, headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store' } })
  } catch { return Response.json({ code: 'upstream_unreachable' }, { status: 502 }) }
}
export { handle as GET, handle as POST }
