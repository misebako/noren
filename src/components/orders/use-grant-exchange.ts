'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { consumePendingCheckoutSkus, useCart } from '@/components/checkout/cart-provider'
import { useBuyer } from '@/components/orders/buyer-provider'

export function useGrantExchange({
  initialGrant,
  errorFallback,
  replacePath,
}: {
  initialGrant: string | null
  errorFallback: string
  replacePath: string
}) {
  const router = useRouter()
  const { removeMany, refreshConfigured } = useCart()
  const { refresh: refreshBuyer, broadcastAuth } = useBuyer()
  const exchangedRef = useRef<string | null>(null)
  const [exchanging, setExchanging] = useState(Boolean(initialGrant))
  const [exchangeError, setExchangeError] = useState<string | null>(null)

  useEffect(() => {
    if (!initialGrant || exchangedRef.current === initialGrant) return
    exchangedRef.current = initialGrant

    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch('/api/auth/exchange', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ grant: initialGrant }),
        })
        if (!res.ok) {
          if (!cancelled) {
            setExchangeError(errorFallback)
            setExchanging(false)
          }
          return
        }
        const pending = consumePendingCheckoutSkus()
        if (pending.length > 0) removeMany(pending)
        await Promise.all([refreshConfigured(), refreshBuyer()])
        broadcastAuth('signin')

        if (replacePath !== window.location.pathname) {
          router.replace(replacePath)
        } else {
          window.history.replaceState(null, '', replacePath)
          if (!cancelled) {
            setExchanging(false)
            router.refresh()
          }
        }
      } catch {
        if (!cancelled) {
          setExchangeError(errorFallback)
          setExchanging(false)
        }
      }
    })()

    return () => {
      cancelled = true
    }
  }, [initialGrant, errorFallback, replacePath, removeMany, refreshConfigured, refreshBuyer, broadcastAuth, router])

  return { exchanging, exchangeError }
}
