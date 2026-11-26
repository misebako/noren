import { cache } from 'react'
import { createResellerClient, ResellerClientError } from '@misebako/sdk/client'
import {
  resellerLocales,
  type ResellerCatalogResponse,
  type ResellerHelpDetailResponse,
  type ResellerHelpListResponse,
  type ResellerLocale,
} from '@misebako/sdk/schemas'
import { getNorenEnv, safeWaitUntil } from './env'

export type CatalogLoadResult =
  | { state: 'ok'; catalog: ResellerCatalogResponse; stale: boolean }
  | { state: 'unavailable'; reason: 'suspended' | 'disabled' | 'unconfigured' | 'error'; message?: string }

interface CachedOkRecord {
  kind: 'ok'
  catalog: ResellerCatalogResponse
  etag: string | null
  webhookKey: string | null
  fetchedAt: number
}

interface CachedUnavailableRecord {
  kind: 'unavailable'
  reason: 'suspended' | 'disabled'
  message?: string
  fetchedAt: number
}

type CacheRecord = CachedOkRecord | CachedUnavailableRecord

const L1_FRESH_MS = 10_000
const L1_UNAVAILABLE_MS = 15_000
const L2_FRESH_MS = 5 * 60_000
const L2_KV_TTL_SECONDS = 24 * 60 * 60
const L2_UNAVAILABLE_TTL_SECONDS = 60
const WEBHOOK_KEY_KV = 'noren:webhook-key:v1'
const WEBHOOK_KEY_TTL_SECONDS = 7 * 24 * 60 * 60

const l1Cache = new Map<ResellerLocale, CacheRecord>()
const inflightSync = new Map<ResellerLocale, Promise<CatalogLoadResult>>()
const inflightBg = new Map<ResellerLocale, Promise<void>>()
let l1WebhookKey: string | null = null

const kvCatalogKey = (locale: ResellerLocale) => `noren:catalog:v1:${locale}`

async function persistWebhookKey(kv: KVNamespace | null, webhookKey: string | null): Promise<void> {
  if (!webhookKey) return
  l1WebhookKey = webhookKey
  if (!kv) return
  try {
    await kv.put(WEBHOOK_KEY_KV, webhookKey, { expirationTtl: WEBHOOK_KEY_TTL_SECONDS })
  } catch {
    // Non-fatal KV write error
  }
}

async function writeCacheRecord(locale: ResellerLocale, kv: KVNamespace | null, record: CacheRecord): Promise<void> {
  l1Cache.set(locale, record)
  if (!kv) return
  const ttl = record.kind === 'unavailable' ? L2_UNAVAILABLE_TTL_SECONDS : L2_KV_TTL_SECONDS
  try {
    await kv.put(kvCatalogKey(locale), JSON.stringify(record), { expirationTtl: ttl })
  } catch {
    // Non-fatal KV write error
  }
}

async function readKvRecord(locale: ResellerLocale, kv: KVNamespace | null): Promise<CacheRecord | null> {
  if (!kv) return null
  try {
    const raw = await kv.get(kvCatalogKey(locale), 'json') as CacheRecord | null
    if (!raw || typeof raw !== 'object') return null
    if (raw.kind === 'ok' && raw.catalog && typeof raw.fetchedAt === 'number') return raw
    if (raw.kind === 'unavailable' && typeof raw.fetchedAt === 'number') return raw
    return null
  } catch {
    return null
  }
}

async function fetchAndUpdateCatalog(
  locale: ResellerLocale,
  existing: CachedOkRecord | null,
): Promise<CatalogLoadResult> {
  const config = getNorenEnv()
  if (!config.configured) {
    return { state: 'unavailable', reason: 'unconfigured' }
  }

  const client = createResellerClient({
    upstreamOrigin: config.upstreamOrigin,
    apiKey: config.apiKey,
  })
  const now = Date.now()

  try {
    const res = await client.fetchCatalog({
      etag: existing?.etag ?? undefined,
      locale,
    })

    if (res.status === 'not_modified' && existing) {
      const nextWebhookKey = res.webhookKey ?? existing.webhookKey
      const refreshed: CachedOkRecord = {
        kind: 'ok',
        catalog: existing.catalog,
        etag: res.etag ?? existing.etag,
        webhookKey: nextWebhookKey,
        fetchedAt: now,
      }
      await Promise.all([
        writeCacheRecord(locale, config.kv, refreshed),
        persistWebhookKey(config.kv, nextWebhookKey),
      ])
      return { state: 'ok', catalog: refreshed.catalog, stale: false }
    }

    if (res.status === 'not_modified') {
      const full = await client.fetchCatalog({ locale })
      if (full.status === 'ok') {
        const record: CachedOkRecord = {
          kind: 'ok',
          catalog: full.data,
          etag: full.etag,
          webhookKey: full.webhookKey,
          fetchedAt: now,
        }
        await Promise.all([
          writeCacheRecord(locale, config.kv, record),
          persistWebhookKey(config.kv, full.webhookKey),
        ])
        return { state: 'ok', catalog: record.catalog, stale: false }
      }
      return { state: 'unavailable', reason: 'disabled' }
    }

    if (res.status === 'disabled') {
      const record: CachedUnavailableRecord = {
        kind: 'unavailable',
        reason: 'disabled',
        message: res.code,
        fetchedAt: now,
      }
      await writeCacheRecord(locale, config.kv, record)
      return { state: 'unavailable', reason: 'disabled', message: res.code }
    }

    const record: CachedOkRecord = {
      kind: 'ok',
      catalog: res.data,
      etag: res.etag,
      webhookKey: res.webhookKey,
      fetchedAt: now,
    }
    await Promise.all([
      writeCacheRecord(locale, config.kv, record),
      persistWebhookKey(config.kv, res.webhookKey),
    ])
    return { state: 'ok', catalog: record.catalog, stale: false }
  } catch (err) {
    if (err instanceof ResellerClientError) {
      if (err.code === 'reseller_suspended' || err.status === 403) {
        const record: CachedUnavailableRecord = {
          kind: 'unavailable',
          reason: 'suspended',
          message: err.message,
          fetchedAt: now,
        }
        await writeCacheRecord(locale, config.kv, record)
        return { state: 'unavailable', reason: 'suspended', message: err.message }
      }
      if (err.code === 'reseller_disabled' || err.status === 503) {
        const record: CachedUnavailableRecord = {
          kind: 'unavailable',
          reason: 'disabled',
          message: err.message,
          fetchedAt: now,
        }
        await writeCacheRecord(locale, config.kv, record)
        return { state: 'unavailable', reason: 'disabled', message: err.message }
      }
    }

    if (existing) {
      return { state: 'ok', catalog: existing.catalog, stale: true }
    }
    return {
      state: 'unavailable',
      reason: 'error',
      message: err instanceof Error ? err.message : 'Catalog fetch failed',
    }
  }
}

function scheduleBackgroundRefresh(locale: ResellerLocale, existing: CachedOkRecord): void {
  if (inflightBg.has(locale)) return
  const task = fetchAndUpdateCatalog(locale, existing)
    .then(() => undefined)
    .catch(() => undefined)
    .finally(() => {
      inflightBg.delete(locale)
    })
  inflightBg.set(locale, task)
  safeWaitUntil(task)
}

/** Load the curated reseller store catalog via L1 (10s) -> L2 KV (5m SWR / 24h stale fallback) -> Upstream. */
export async function getCachedCatalog(locale: ResellerLocale = 'en-US'): Promise<CatalogLoadResult> {
  const config = getNorenEnv()
  if (!config.configured) {
    return { state: 'unavailable', reason: 'unconfigured' }
  }

  const now = Date.now()
  const l1 = l1Cache.get(locale)
  if (l1) {
    if (l1.kind === 'unavailable' && now - l1.fetchedAt < L1_UNAVAILABLE_MS) {
      return { state: 'unavailable', reason: l1.reason, message: l1.message }
    }
    if (l1.kind === 'ok' && now - l1.fetchedAt < L1_FRESH_MS) {
      if (l1.webhookKey) l1WebhookKey = l1.webhookKey
      return { state: 'ok', catalog: l1.catalog, stale: false }
    }
  }

  const pending = inflightSync.get(locale)
  if (pending) return pending

  const promise = (async (): Promise<CatalogLoadResult> => {
    const kvRecord = await readKvRecord(locale, config.kv)
    if (kvRecord) {
      if (kvRecord.kind === 'unavailable' && Date.now() - kvRecord.fetchedAt < L2_UNAVAILABLE_TTL_SECONDS * 1000) {
        l1Cache.set(locale, kvRecord)
        return { state: 'unavailable', reason: kvRecord.reason, message: kvRecord.message }
      }
      if (kvRecord.kind === 'ok') {
        l1Cache.set(locale, kvRecord)
        if (kvRecord.webhookKey) l1WebhookKey = kvRecord.webhookKey
        if (Date.now() - kvRecord.fetchedAt < L2_FRESH_MS) {
          return { state: 'ok', catalog: kvRecord.catalog, stale: false }
        }
        scheduleBackgroundRefresh(locale, kvRecord)
        return { state: 'ok', catalog: kvRecord.catalog, stale: true }
      }
    }

    const fallbackOk = l1?.kind === 'ok' ? l1 : null
    return fetchAndUpdateCatalog(locale, fallbackOk)
  })().finally(() => {
    inflightSync.delete(locale)
  })

  inflightSync.set(locale, promise)
  return promise
}

/** Deduplicate catalog loads within a single React server render pass. */
export const getRequestCatalog = cache(async (locale: ResellerLocale = 'en-US'): Promise<CatalogLoadResult> => {
  return getCachedCatalog(locale)
})

/** Resolve the webhook HMAC secret from explicit env or the synced `X-Reseller-Webhook-Key`. */
export async function getWebhookSecret(): Promise<string | null> {
  const config = getNorenEnv()
  if (config.configured && config.webhookSecret) return config.webhookSecret
  if (l1WebhookKey) return l1WebhookKey
  if (config.kv) {
    try {
      const stored = await config.kv.get(WEBHOOK_KEY_KV, 'text')
      if (stored && stored.trim().length > 0) {
        l1WebhookKey = stored.trim()
        return l1WebhookKey
      }
    } catch {
      // Ignore KV read failure
    }
  }
  return null
}

const kvHelpKey = (locale: ResellerLocale) => `noren:help:v1:${locale}`
const HELP_KV_TTL_SECONDS = 60 * 60
const helpL1Cache = new Map<ResellerLocale, { data: ResellerHelpListResponse; fetchedAt: number }>()
const helpInflight = new Map<ResellerLocale, Promise<ResellerHelpListResponse>>()
const HELP_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** Load published help categories & articles via L1 -> L2 KV -> Upstream with graceful empty fallback. */
export async function getCachedHelpList(locale: ResellerLocale = 'en-US'): Promise<ResellerHelpListResponse> {
  const config = getNorenEnv()
  if (!config.configured) {
    return { categories: [], articles: [] }
  }

  const now = Date.now()
  const l1 = helpL1Cache.get(locale)
  if (l1 && now - l1.fetchedAt < L1_FRESH_MS) {
    return l1.data
  }

  const pending = helpInflight.get(locale)
  if (pending) return pending

  const promise = (async (): Promise<ResellerHelpListResponse> => {
    if (config.kv) {
      try {
        const kvRaw = await config.kv.get(kvHelpKey(locale), 'json') as { data?: ResellerHelpListResponse; fetchedAt?: number } | null
        if (kvRaw?.data && typeof kvRaw.fetchedAt === 'number' && Date.now() - kvRaw.fetchedAt < L2_FRESH_MS) {
          helpL1Cache.set(locale, { data: kvRaw.data, fetchedAt: kvRaw.fetchedAt })
          return kvRaw.data
        }
      } catch {
        // Non-fatal KV read failure
      }
    }

    const client = createResellerClient({ upstreamOrigin: config.upstreamOrigin, apiKey: config.apiKey })
    try {
      const data = await client.listHelpArticles({ locale })
      const entry = { data, fetchedAt: Date.now() }
      helpL1Cache.set(locale, entry)
      if (config.kv) {
        try {
          await config.kv.put(kvHelpKey(locale), JSON.stringify(entry), { expirationTtl: HELP_KV_TTL_SECONDS })
        } catch {
          // Non-fatal KV write failure
        }
      }
      return data
    } catch {
      return l1?.data ?? { categories: [], articles: [] }
    }
  })().finally(() => {
    helpInflight.delete(locale)
  })

  helpInflight.set(locale, promise)
  return promise
}

export const getRequestHelpList = cache(async (locale: ResellerLocale = 'en-US'): Promise<ResellerHelpListResponse> => {
  return getCachedHelpList(locale)
})

export const getRequestHelpArticle = cache(
  async (slug: string, locale: ResellerLocale = 'en-US'): Promise<ResellerHelpDetailResponse | null> => {
    if (!HELP_SLUG_RE.test(slug)) return null
    const config = getNorenEnv()
    if (!config.configured) return null
    const client = createResellerClient({ upstreamOrigin: config.upstreamOrigin, apiKey: config.apiKey })
    try {
      return await client.getHelpArticle(slug, locale)
    } catch {
      return null
    }
  },
)

/** Purge all cached localized catalogs and help guides from L1 isolate memory and L2 KV (`NOREN_CACHE`). */
export async function purgeCatalogCache(): Promise<void> {
  l1Cache.clear()
  helpL1Cache.clear()
  const config = getNorenEnv()
  if (!config.kv) return
  await Promise.allSettled([
    ...resellerLocales.map(loc => config.kv!.delete(kvCatalogKey(loc))),
    ...resellerLocales.map(loc => config.kv!.delete(kvHelpKey(loc))),
  ])
}
