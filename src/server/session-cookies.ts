import { cookies } from 'next/headers'
import {
  HTTP_BUYER_COOKIE_NAME,
  HTTP_QUOTE_SESSION_COOKIE_NAME,
  HTTPS_BUYER_COOKIE_NAME,
  HTTPS_QUOTE_SESSION_COOKIE_NAME,
  isHttpsRequest,
  normalizeReferralCode,
  REFERRAL_COOKIE_NAME,
} from '@/shared/cookie-names'

function parseCookieHeader(header: string | null): Map<string, string> {
  const map = new Map<string, string>()
  if (!header) return map
  for (const part of header.split(';')) {
    const idx = part.indexOf('=')
    if (idx <= 0) continue
    const key = part.slice(0, idx).trim()
    const value = part.slice(idx + 1).trim()
    if (key) {
      try {
        map.set(key, decodeURIComponent(value))
      } catch {
        map.set(key, value)
      }
    }
  }
  return map
}

export function readBuyerTokenFromCookieHeader(cookieHeader: string | null): string | null {
  const parsed = parseCookieHeader(cookieHeader)
  return parsed.get(HTTPS_BUYER_COOKIE_NAME) ?? parsed.get(HTTP_BUYER_COOKIE_NAME) ?? null
}

export async function readBuyerToken(): Promise<string | null> {
  const store = await cookies()
  return store.get(HTTPS_BUYER_COOKIE_NAME)?.value ?? store.get(HTTP_BUYER_COOKIE_NAME)?.value ?? null
}

export function buildSetBuyerCookieHeader(token: string, expiresAtIso: string, isHttps: boolean): string {
  const name = isHttps ? HTTPS_BUYER_COOKIE_NAME : HTTP_BUYER_COOKIE_NAME
  const expiresMs = Date.parse(expiresAtIso)
  const maxAge = Number.isFinite(expiresMs)
    ? Math.max(60, Math.floor((expiresMs - Date.now()) / 1000))
    : 30 * 86_400
  const parts = [
    `${name}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ]
  if (isHttps) parts.push('Secure')
  return parts.join('; ')
}

export function buildClearBuyerCookieHeaders(isHttps: boolean): string[] {
  const list = [`${HTTP_BUYER_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`]
  if (isHttps) {
    list.push(`${HTTPS_BUYER_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=0`)
  }
  return list
}

export function readQuoteSessionFromRequest(request: Request): string | null {
  const parsed = parseCookieHeader(request.headers.get('cookie'))
  const raw = parsed.get(HTTPS_QUOTE_SESSION_COOKIE_NAME) ?? parsed.get(HTTP_QUOTE_SESSION_COOKIE_NAME) ?? null
  return raw && raw.length >= 16 && raw.length <= 256 ? raw : null
}

export function getOrCreateQuoteSession(request: Request): { token: string; setCookieHeader?: string } {
  const existing = readQuoteSessionFromRequest(request)
  if (existing) {
    return { token: existing }
  }
  const token = `${crypto.randomUUID()}-${crypto.randomUUID()}`.slice(0, 64)
  const https = isHttpsRequest(request)
  const name = https ? HTTPS_QUOTE_SESSION_COOKIE_NAME : HTTP_QUOTE_SESSION_COOKIE_NAME
  const parts = [
    `${name}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${30 * 86_400}`,
  ]
  if (https) parts.push('Secure')
  return { token, setCookieHeader: parts.join('; ') }
}

export function readReferralCodeFromRequest(request: Request): string | null {
  const parsed = parseCookieHeader(request.headers.get('cookie'))
  return normalizeReferralCode(parsed.get(REFERRAL_COOKIE_NAME))
}

export async function readReferralCode(): Promise<string | null> {
  const store = await cookies()
  return normalizeReferralCode(store.get(REFERRAL_COOKIE_NAME)?.value)
}

export function buildSetReferralCookieHeader(code: string, isHttps: boolean): string {
  const parts = [
    `${REFERRAL_COOKIE_NAME}=${encodeURIComponent(code)}`,
    'Path=/',
    'SameSite=Lax',
    `Max-Age=${30 * 86_400}`,
  ]
  if (isHttps) parts.push('Secure')
  return parts.join('; ')
}
