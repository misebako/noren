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
  const mountedRef = useRef(true)
  const latestRef = useRef({ errorFallback, replacePath, removeMany, refreshConfigured, refreshBuyer, broadcastAuth, router })
  latestRef.current = { errorFallback, replacePath, removeMany, refreshConfigured, refreshBuyer, broadcastAuth, router }
  const [exchanging, setExchanging] = useState(Boolean(initialGrant))
  const [exchangeError, setExchangeError] = useState<string | null>(null)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    if (!initialGrant) {
      setExchanging(false)
      return
    }
    if (exchangedRef.current === initialGrant) return
    exchangedRef.current = initialGrant
    setExchanging(true)

    ;(async () => {
      const {
        errorFallback: fallback,
        replacePath: targetPath,
        removeMany: removeCartSkus,
        refreshConfigured: reloadConfigured,
        refreshBuyer: reloadBuyer,
        broadcastAuth: emitAuth,
        router: navRouter,
      } = latestRef.current
      try {
        const res = await fetch('/api/auth/exchange', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ grant: initialGrant }),
        })
        if (!res.ok) {
          if (mountedRef.current) {
            setExchangeError(fallback)
            setExchanging(false)
          }
          return
        }
        const pending = consumePendingCheckoutSkus()
        if (pending.length > 0) removeCartSkus(pending)
        await Promise.all([reloadConfigured(), reloadBuyer()])
        emitAuth('signin')

        if (!mountedRef.current) return
        if (targetPath !== window.location.pathname) {
          setExchanging(false)
          navRouter.replace(targetPath)
        } else {
          window.history.replaceState(null, '', targetPath)
          setExchanging(false)
          navRouter.refresh()
        }
      } catch {
        if (mountedRef.current) {
          setExchangeError(fallback)
          setExchanging(false)
        }
      }
    })()
  }, [initialGrant])

  return { exchanging, exchangeError }
}
