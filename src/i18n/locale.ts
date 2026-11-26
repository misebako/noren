import type { ResellerLocale } from '@misebako/sdk/schemas'

export const supportedLocales: readonly ResellerLocale[] = ['zh-CN', 'zh-HK', 'en-US'] as const

export const localeLabels: Record<ResellerLocale, string> = {
  'zh-CN': '简体中文',
  'zh-HK': '繁體中文',
  'en-US': 'English',
}

export function normalizeLocale(raw?: string | null): ResellerLocale | null {
  if (!raw) return null
  const lower = raw.trim().toLowerCase()
  if (lower === 'zh-cn' || lower === 'zh_hans' || lower === 'zh-hans' || lower === 'zh') return 'zh-CN'
  if (lower === 'zh-hk' || lower === 'zh-tw' || lower === 'zh-mo' || lower === 'zh-hant') return 'zh-HK'
  if (lower === 'en-us' || lower === 'en-gb' || lower === 'en') return 'en-US'
  return null
}

export function resolveRequestLocale(opts: {
  queryLocale?: string | null
  cookieLocale?: string | null
  acceptLanguage?: string | null
}): ResellerLocale {
  const fromQuery = normalizeLocale(opts.queryLocale)
  if (fromQuery) return fromQuery
  const fromCookie = normalizeLocale(opts.cookieLocale)
  if (fromCookie) return fromCookie
  const al = opts.acceptLanguage ?? ''
  for (const part of al.split(',')) {
    const tag = part.split(';')[0]?.trim()
    const matched = normalizeLocale(tag)
    if (matched) return matched
  }
  return 'en-US'
}
