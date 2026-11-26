import { CART_ITEM_LIMIT } from '@misebako/sdk/catalog-helpers'

export const CART_MAX_ITEMS = 10
export const CART_MAX_QTY = CART_ITEM_LIMIT
export const CART_STORAGE_KEY = 'noren.cart'

export interface CartLine {
  skuId: string
  quantity: number
}

export function normalizeCartLines(raw: unknown): CartLine[] {
  if (!Array.isArray(raw)) return []
  const bySku = new Map<string, number>()
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue
    const skuId = typeof (entry as { skuId?: unknown }).skuId === 'string'
      ? (entry as { skuId: string }).skuId.trim()
      : ''
    const qtyRaw = (entry as { quantity?: unknown }).quantity
    const qty = typeof qtyRaw === 'number' && Number.isInteger(qtyRaw) ? qtyRaw : 0
    if (!skuId || skuId.length > 128 || qty < 1) continue
    const prev = bySku.get(skuId) ?? 0
    if (prev === 0 && bySku.size >= CART_MAX_ITEMS) break
    bySku.set(skuId, Math.min(CART_MAX_QTY, prev + qty))
  }
  return Array.from(bySku.entries()).map(([skuId, quantity]) => ({ skuId, quantity }))
}

export function parseCartCookie(raw?: string | null): CartLine[] {
  if (!raw) return []
  try {
    return normalizeCartLines(JSON.parse(raw))
  } catch {
    return []
  }
}

export function serializeCartCookie(lines: CartLine[]): string {
  return JSON.stringify(normalizeCartLines(lines))
}

export function parseLocalCart(raw: string | null): CartLine[] {
  return parseCartCookie(raw)
}

export function serializeLocalCart(lines: CartLine[]): string {
  return serializeCartCookie(lines)
}

export function mergeCartLines(
  existing: CartLine[],
  skuId: string,
  delta: number,
  maxPerItem = CART_MAX_QTY,
  reservedSlots = 0,
): { lines: CartLine[]; added: number; reason?: 'full' | 'limit' } {
  const cap = Math.max(1, Math.min(CART_MAX_QTY, maxPerItem))
  const next = existing.map(line => ({ ...line }))
  const idx = next.findIndex(line => line.skuId === skuId)
  if (idx === -1) {
    if (next.length + Math.max(0, reservedSlots) >= CART_MAX_ITEMS) {
      return { lines: existing, added: 0, reason: 'full' }
    }
    const qty = Math.max(1, Math.min(cap, delta))
    next.push({ skuId, quantity: qty })
    return { lines: next, added: qty }
  }
  const current = next[idx]!
  const target = Math.min(cap, current.quantity + delta)
  const added = Math.max(0, target - current.quantity)
  if (added === 0) {
    return { lines: existing, added: 0, reason: 'limit' }
  }
  next[idx] = { skuId, quantity: target }
  return { lines: next, added }
}
