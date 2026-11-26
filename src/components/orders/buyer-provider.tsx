'use client'

import { useRouter } from 'next/navigation'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { ResellerAuthLogoutResponse, ResellerBuyerProfileResponse } from '@misebako/sdk/schemas'

const AUTH_CHANNEL_NAME = 'noren:auth'
const AUTH_STORAGE_KEY = 'noren:auth-sync'

export interface BuyerSignOutOptions {
  scope?: 'current' | 'others' | 'all' | 'one'
  sessionId?: string
}

export interface BuyerContextValue {
  session: ResellerBuyerProfileResponse | null
  loading: boolean
  refresh: () => Promise<void>
  signOut: (opts?: BuyerSignOutOptions) => Promise<ResellerAuthLogoutResponse | null>
  broadcastAuth: (kind: 'signin' | 'signout') => void
}

const BuyerContext = createContext<BuyerContextValue | null>(null)

export function BuyerProvider({ children }: { children: ReactNode }) {
  const router = useRouter()
  const [session, setSession] = useState<ResellerBuyerProfileResponse | null>(null)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/session', { method: 'GET', cache: 'no-store' })
      if (!res.ok) {
        setSession(null)
        return
      }
      const payload = (await res.json().catch(() => null)) as {
        authenticated?: boolean
        session?: ResellerBuyerProfileResponse | null
      } | null
      setSession(payload?.authenticated && payload.session ? payload.session : null)
    } catch {
      // Ignore transient network errors on background session check
    } finally {
      setLoading(false)
    }
  }, [])

  const broadcastAuth = useCallback((kind: 'signin' | 'signout') => {
    if (typeof window === 'undefined') return
    try {
      if ('BroadcastChannel' in window) {
        const ch = new BroadcastChannel(AUTH_CHANNEL_NAME)
        ch.postMessage({ type: kind, at: Date.now() })
        ch.close()
      }
    } catch {
      // Ignore BroadcastChannel errors
    }
    try {
      window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({ type: kind, at: Date.now() }))
    } catch {
      // Ignore localStorage errors
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    if (typeof window === 'undefined') return
    let channel: BroadcastChannel | null = null

    const handleSync = (kind?: string) => {
      if (kind === 'signout') {
        setSession(null)
        router.refresh()
      } else if (kind === 'signin') {
        void refresh()
        router.refresh()
      }
    }

    try {
      if ('BroadcastChannel' in window) {
        channel = new BroadcastChannel(AUTH_CHANNEL_NAME)
        channel.onmessage = event => {
          handleSync((event.data as { type?: string } | null)?.type)
        }
      }
    } catch {
      // Ignore BroadcastChannel errors
    }

    const onStorage = (event: StorageEvent) => {
      if (event.key !== AUTH_STORAGE_KEY || !event.newValue) return
      try {
        const parsed = JSON.parse(event.newValue) as { type?: string }
        handleSync(parsed.type)
      } catch {
        // Ignore malformed payloads
      }
    }

    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener('storage', onStorage)
      try {
        channel?.close()
      } catch {
        // Ignore channel close errors
      }
    }
  }, [refresh, router])

  const signOut = useCallback(async (opts?: BuyerSignOutOptions): Promise<ResellerAuthLogoutResponse | null> => {
    try {
      const res = await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scope: opts?.scope ?? 'current',
          ...(opts?.sessionId ? { sessionId: opts.sessionId } : {}),
        }),
      })
      const payload = (await res.json().catch(() => null)) as ResellerAuthLogoutResponse | null
      if (!res.ok || !payload) return null
      if (payload.signedOut) {
        setSession(null)
        broadcastAuth('signout')
        router.refresh()
      } else {
        await refresh()
      }
      return payload
    } catch {
      return null
    }
  }, [broadcastAuth, refresh, router])

  const value = useMemo<BuyerContextValue>(
    () => ({ session, loading, refresh, signOut, broadcastAuth }),
    [session, loading, refresh, signOut, broadcastAuth],
  )

  return <BuyerContext.Provider value={value}>{children}</BuyerContext.Provider>
}

export function useBuyer(): BuyerContextValue {
  const ctx = useContext(BuyerContext)
  if (!ctx) {
    return {
      session: null,
      loading: false,
      refresh: async () => undefined,
      signOut: async () => null,
      broadcastAuth: () => undefined,
    }
  }
  return ctx
}
