import {
  resellerCheckoutCreateInputSchema,
  resellerCheckoutLineInputSchema,
  resellerLocales,
  resellerShortagePolicies,
} from '@misebako/sdk/schemas'
import { z } from 'zod'
import { getCachedCatalog } from '@/server/edge-cache'
import { jsonUpstreamError, requireResellerClient, unconfiguredResponse } from '@/server/route-helpers'
import {
  readBuyerTokenFromCookieHeader,
  readQuoteSessionFromRequest,
  readReferralCodeFromRequest,
} from '@/server/session-cookies'
import { normalizeReferralCode } from '@/shared/cookie-names'

const checkoutRequestSchema = z.strictObject({
  skuId: z.string().min(1).max(128).optional(),
  quantity: z.int().min(1).max(100).optional(),
  priceRequestId: z.string().min(1).max(128).optional(),
  items: z.array(resellerCheckoutLineInputSchema).min(1).max(10).optional(),
  email: z.email().max(254).optional(),
  policy: z.enum(resellerShortagePolicies).optional(),
  promoCode: z.string().trim().min(1).max(48).optional(),
  referralCode: z.string().trim().min(1).max(64).optional(),
  fulfillmentInputs: z.record(z.string(), z.string()).optional(),
  locale: z.enum(resellerLocales).optional(),
  currency: z.string().regex(/^[A-Z]{3}$/).optional(),
  returnUrl: z.url().optional(),
}).refine(
  data => Boolean(data.items?.length || (data.skuId && data.quantity !== undefined)),
  { message: 'Provide items or skuId and quantity' },
)

function resolveReturnUrl(domain: string, candidate?: string): string {
  const allowHttp = domain.endsWith('.test') || domain.endsWith('.local')
  if (candidate) {
    try {
      const parsed = new URL(candidate)
      const protoOk = parsed.protocol === 'https:' || (allowHttp && parsed.protocol === 'http:')
      if (protoOk && parsed.hostname.toLowerCase() === domain.toLowerCase()) {
        return parsed.href
      }
    } catch {
      // Fallback below
    }
  }
  return `${allowHttp ? 'http' : 'https'}://${domain}/orders`
}

export async function POST(request: Request) {
  const client = requireResellerClient()
  if (!client) return unconfiguredResponse()

  let body: z.infer<typeof checkoutRequestSchema>
  try {
    const raw = await request.json()
    const parsed = checkoutRequestSchema.safeParse(raw)
    if (!parsed.success) {
      return Response.json({ code: 'invalid_request' }, { status: 400 })
    }
    body = parsed.data
  } catch {
    return Response.json({ code: 'invalid_request' }, { status: 400 })
  }

  const locale = body.locale ?? 'en-US'
  const catalogRes = await getCachedCatalog(locale)
  if (catalogRes.state !== 'ok') {
    const status = catalogRes.reason === 'suspended' ? 403 : 503
    return Response.json({ code: `reseller_${catalogRes.reason}` }, { status })
  }

  const buyerToken = readBuyerTokenFromCookieHeader(request.headers.get('cookie'))
  const quoteSession = readQuoteSessionFromRequest(request) ?? undefined
  const cookieReferral = readReferralCodeFromRequest(request)
  const resolvedReferral = normalizeReferralCode(body.referralCode) ?? cookieReferral
  const idempotencyKey = request.headers.get('idempotency-key') ?? crypto.randomUUID()
  const returnUrl = resolveReturnUrl(catalogRes.catalog.store.domain, body.returnUrl)

  const payload = resellerCheckoutCreateInputSchema.safeParse({
    ...(body.items?.length
      ? { items: body.items }
      : {
          skuId: body.skuId,
          quantity: body.quantity,
          ...(body.priceRequestId ? { priceRequestId: body.priceRequestId } : {}),
        }),
    email: body.email,
    buyerToken: buyerToken ?? undefined,
    policy: body.policy,
    promoCode: body.promoCode,
    referralCode: catalogRes.catalog.store.affiliateEnabled && resolvedReferral ? resolvedReferral : undefined,
    fulfillmentInputs: body.fulfillmentInputs,
    locale,
    currency: body.currency,
    returnUrl,
  })
  if (!payload.success) {
    return Response.json({ code: 'invalid_request' }, { status: 400 })
  }

  try {
    const result = await client.createCheckout(payload.data, idempotencyKey, quoteSession)
    return Response.json(result)
  } catch (err) {
    return jsonUpstreamError(err, 'checkout_failed')
  }
}
