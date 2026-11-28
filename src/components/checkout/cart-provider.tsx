'use client'

import Link from 'next/link'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { ActionIcon, Badge, Group, Indicator, Text } from '@mantine/core'
import type { ResellerLocale, ResellerQuotedSnapshot } from '@misebako/sdk/schemas'
import { ShoppingCart } from 'lucide-react'
import { norenMessages } from '@/i18n'
import {
  CART_MAX_ITEMS,
  CART_MAX_QTY,
  CART_STORAGE_KEY,
  mergeCartLines,
  normalizeCartLines,
  parseCartCookie,
  parseLocalCart,
  serializeLocalCart,
  type CartLine,
} from '@/shared/cart-codec'
import { CART_COOKIE_NAME } from '@/shared/cookie-names'
import { savePromo } from '@/shared/promo-storage'

const PENDING_CHECKOUT_STORAGE_KEY = 'noren:pending-checkout-skus'

export function savePendingCheckoutSkus(skuIds: string[]): void {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.setItem(PENDING_CHECKOUT_STORAGE_KEY, JSON.stringify(skuIds))
  } catch {
    // Ignore storage errors
  }
}

export function consumePendingCheckoutSkus(): string[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.sessionStorage.getItem(PENDING_CHECKOUT_STORAGE_KEY)
    if (!raw) return []
    window.sessionStorage.removeItem(PENDING_CHECKOUT_STORAGE_KEY)
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : []
  } catch {
    return []
  }
}

function readLegacyCartCookie(): CartLine[] {
  if (typeof document === 'undefined') return []
  const prefix = `${CART_COOKIE_NAME}=`
  for (const part of document.cookie.split(';')) {
    const trimmed = part.trim()
    if (!trimmed.startsWith(prefix)) continue
    try {
      return parseCartCookie(decodeURIComponent(trimmed.slice(prefix.length)))
    } catch {
      return []
    }
  }
  return []
}

function clearLegacyCartCookie(): void {
  if (typeof document === 'undefined') return
  document.cookie = `${CART_COOKIE_NAME}=; Path=/; Max-Age=0; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`
}

function readLocalCartClient(): CartLine[] {
  if (typeof window === 'undefined') return []
  try {
    return parseLocalCart(window.localStorage.getItem(CART_STORAGE_KEY))
  } catch {
    return []
  }
}

function writeLocalCartClient(lines: CartLine[]): void {
  if (typeof window === 'undefined') return
  try {
    if (lines.length > 0) {
      window.localStorage.setItem(CART_STORAGE_KEY, serializeLocalCart(lines))
    } else {
      window.localStorage.removeItem(CART_STORAGE_KEY)
    }
  } catch {
    // Ignore storage quota or privacy mode errors
  }
}

interface CartContextValue {
  lines: CartLine[]
  configuredItems: ResellerQuotedSnapshot[]
  hydrated: boolean
  totalCount: number
  countFor: (skuId: string) => number
  add: (skuId: string, quantity: number, maxPerItem?: number) => { added: number; reason?: 'full' | 'limit' }
  setQuantity: (skuId: string, quantity: number, maxPerItem?: number) => void
  remove: (skuId: string) => void
  removeMany: (skuIds: string[]) => void
  clear: () => void
  refreshConfigured: () => Promise<void>
  addConfigured: (priceRequestId: string, replacePriceRequestId?: string) => Promise<{ ok: boolean; code?: string }>
  removeConfigured: (priceRequestId: string) => Promise<{ ok: boolean; code?: string }>
}

const CartContext = createContext<CartContextValue | null>(null)

export function CartProvider({ initialCart = [], children }: { initialCart?: CartLine[]; children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>(() => normalizeCartLines(initialCart))
  const [configuredItems, setConfiguredItems] = useState<ResellerQuotedSnapshot[]>([])
  const [hydrated, setHydrated] = useState(false)

  const refreshConfigured = useCallback(async () => {
    try {
      const res = await fetch('/api/cart/configured', { method: 'GET', cache: 'no-store' })
      if (!res.ok) return
      const payload = await res.json().catch(() => null) as { items?: ResellerQuotedSnapshot[] } | null
      if (payload?.items) {
        setConfiguredItems(payload.items)
      }
    } catch {
      // Non-fatal network error
    }
  }, [])

  useEffect(() => {
    const local = readLocalCartClient()
    const legacy = readLegacyCartCookie()
    let resolved = local
    if (legacy.length > 0) {
      const merged = [...legacy]
      for (const item of local) {
        if (merged.length >= CART_MAX_ITEMS) break
        if (!merged.some(line => line.skuId === item.skuId)) {
          merged.push(item)
        }
      }
      resolved = normalizeCartLines(merged)
      writeLocalCartClient(resolved)
      clearLegacyCartCookie()
    }
    setLines(resolved)
    setHydrated(true)
    const promoParam = new URLSearchParams(window.location.search).get('promo')
    if (promoParam) {
      savePromo(promoParam)
    }
    void refreshConfigured()

    const onStorage = (event: StorageEvent) => {
      if (event.key === CART_STORAGE_KEY || event.key === null) {
        setLines(readLocalCartClient())
      }
    }
    const onFocus = () => {
      setLines(readLocalCartClient())
      void refreshConfigured()
    }
    window.addEventListener('storage', onStorage)
    window.addEventListener('focus', onFocus)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('focus', onFocus)
    }
  }, [refreshConfigured])

  const readCurrentLines = useCallback(() => {
    if (typeof window === 'undefined') return lines
    try {
      return parseLocalCart(window.localStorage.getItem(CART_STORAGE_KEY))
    } catch {
      return lines
    }
  }, [lines])

  const update = useCallback((next: CartLine[]) => {
    const normalized = normalizeCartLines(next)
    setLines(normalized)
    writeLocalCartClient(normalized)
  }, [])

  const add = useCallback((skuId: string, quantity: number, maxPerItem = CART_MAX_QTY) => {
    const base = readCurrentLines()
    const res = mergeCartLines(base, skuId, quantity, maxPerItem, configuredItems.length)
    if (res.added > 0) {
      update(res.lines)
    }
    return { added: res.added, reason: res.reason }
  }, [readCurrentLines, configuredItems.length, update])

  const setQuantity = useCallback((skuId: string, quantity: number, maxPerItem = CART_MAX_QTY) => {
    const cap = Math.max(1, Math.min(CART_MAX_QTY, maxPerItem))
    const clamped = Math.max(1, Math.min(cap, Math.trunc(quantity)))
    const base = readCurrentLines()
    const next = base.some(line => line.skuId === skuId)
      ? base.map(line => (line.skuId === skuId ? { skuId, quantity: clamped } : line))
      : base.length + configuredItems.length < CART_MAX_ITEMS
        ? [...base, { skuId, quantity: clamped }]
        : base
    update(next)
  }, [readCurrentLines, configuredItems.length, update])

  const remove = useCallback((skuId: string) => {
    update(readCurrentLines().filter(line => line.skuId !== skuId))
  }, [readCurrentLines, update])

  const removeMany = useCallback((skuIds: string[]) => {
    if (skuIds.length === 0) return
    const target = new Set(skuIds)
    const source = readCurrentLines()
    const filtered = source.filter(line => !target.has(line.skuId))
    if (filtered.length !== source.length) {
      update(filtered)
    }
  }, [readCurrentLines, update])

  const clear = useCallback(() => {
    update([])
  }, [update])

  const addConfigured = useCallback(async (priceRequestId: string, replacePriceRequestId?: string) => {
    const currentFixed = readCurrentLines()
    if (
      !configuredItems.some(ci => ci.priceRequestId === priceRequestId || ci.priceRequestId === replacePriceRequestId)
      && currentFixed.length + configuredItems.length >= CART_MAX_ITEMS
    ) {
      return { ok: false, code: 'cart_full' }
    }
    try {
      const res = await fetch('/api/cart/configured', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          priceRequestId,
          save: true,
          ...(replacePriceRequestId ? { replacePriceRequestId } : {}),
        }),
      })
      const payload = await res.json().catch(() => ({})) as { items?: ResellerQuotedSnapshot[]; code?: string }
      if (!res.ok) {
        return { ok: false, code: payload.code }
      }
      if (payload.items) {
        setConfiguredItems(payload.items)
      }
      return { ok: true }
    } catch {
      return { ok: false, code: 'upstream_unreachable' }
    }
  }, [readCurrentLines, configuredItems])

  const removeConfigured = useCallback(async (priceRequestId: string) => {
    try {
      const res = await fetch('/api/cart/configured', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ priceRequestId, save: false }),
      })
      const payload = await res.json().catch(() => ({})) as { items?: ResellerQuotedSnapshot[]; code?: string }
      if (!res.ok) {
        return { ok: false, code: payload.code }
      }
      if (payload.items) {
        setConfiguredItems(payload.items)
      }
      return { ok: true }
    } catch {
      return { ok: false, code: 'upstream_unreachable' }
    }
  }, [])

  const countFor = useCallback((skuId: string) => {
    const fixedCount = lines.find(line => line.skuId === skuId)?.quantity ?? 0
    const confCount = configuredItems.filter(ci => ci.skuId === skuId).length
    return fixedCount + confCount
  }, [lines, configuredItems])

  const totalCount = useMemo(
    () => lines.reduce((sum, line) => sum + line.quantity, 0) + configuredItems.length,
    [lines, configuredItems.length],
  )

  const value = useMemo<CartContextValue>(() => ({
    lines,
    configuredItems,
    hydrated,
    totalCount,
    countFor,
    add,
    setQuantity,
    remove,
    removeMany,
    clear,
    refreshConfigured,
    addConfigured,
    removeConfigured,
  }), [
    lines,
    configuredItems,
    hydrated,
    totalCount,
    countFor,
    add,
    setQuantity,
    remove,
    removeMany,
    clear,
    refreshConfigured,
    addConfigured,
    removeConfigured,
  ])

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext)
  if (!ctx) {
    return {
      lines: [],
      configuredItems: [],
      hydrated: true,
      totalCount: 0,
      countFor: () => 0,
      add: () => ({ added: 0 }),
      setQuantity: () => undefined,
      remove: () => undefined,
      removeMany: () => undefined,
      clear: () => undefined,
      refreshConfigured: async () => undefined,
      addConfigured: async () => ({ ok: false }),
      removeConfigured: async () => ({ ok: false }),
    }
  }
  return ctx
}

export function CartLink({ locale, active = false }: { locale: ResellerLocale; active?: boolean }) {
  const { totalCount } = useCart()
  const label = norenMessages[locale].nav.cart
  return (
    <Indicator
      label={totalCount}
      size={16}
      disabled={totalCount <= 0}
      offset={3}
      inline
    >
      <ActionIcon
        component={Link}
        href="/cart"
        prefetch={false}
        variant={active ? 'light' : 'subtle'}
        color="gray"
        size="input-sm"
        aria-current={active ? 'page' : undefined}
        aria-label={totalCount > 0 ? `${label} (${totalCount})` : label}
      >
        <ShoppingCart size={20} aria-hidden="true" />
      </ActionIcon>
    </Indicator>
  )
}

export function CartItemBadge({ locale, skuId }: { locale: ResellerLocale; skuId: string }) {
  const { countFor } = useCart()
  const count = countFor(skuId)
  if (count <= 0) return null
  return (
    <Group gap={6}>
      <Badge variant="light" size="sm">
        {norenMessages[locale].product.inCart(count)}
      </Badge>
      <Text component={Link} href="/cart" size="xs" td="underline">
        {norenMessages[locale].cart.viewCart}
      </Text>
    </Group>
  )
}
