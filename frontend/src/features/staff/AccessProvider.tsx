import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { API_URL } from '../../lib/config'
import { useAuth } from '../auth/useAuth'
import { AccessContext, assumed, type Access, type Me } from './access'

// Asks GET /me who the person is, again for each person who signs in. Nothing waits for the answer
// and nothing is said when it does not come: meanwhile the person counts as a participant.

const RETRY_MS = [3_000, 10_000, 30_000, 60_000]

export function AccessProvider({ children }: { children: ReactNode }) {
  const { status, user, restoring, accessToken } = useAuth()
  const [answer, setAnswer] = useState<{ who: string; me: Me } | null>(null)
  const [gaveUp, setGaveUp] = useState<string | null>(null)
  const [asked, setAsked] = useState(0)
  const who = user?.id ?? 'guest'

  useEffect(() => {
    if (restoring) return
    let cancelled = false
    let timer: number | undefined
    const ask = async (attempt: number) => {
      try {
        const token = who === 'guest' ? null : await accessToken()
        // A session that cannot be renewed right now must not be answered as a guest.
        if (who !== 'guest' && !token) throw new Error('no access token')
        const response = await fetch(`${API_URL}/me`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
        if (!response.ok) throw new Error(`GET /me answered ${response.status}`)
        const me = (await response.json()) as Me
        if (!cancelled) setAnswer({ who, me })
      } catch {
        if (cancelled) return
        if (attempt < RETRY_MS.length)
          timer = window.setTimeout(() => void ask(attempt + 1), RETRY_MS[attempt])
        // From the first failure on, a page that waits for the answer can say so.
        setGaveUp(who)
      }
    }
    void ask(0)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [who, restoring, accessToken, asked])

  const refresh = useCallback(() => setAsked((n) => n + 1), [])

  const value = useMemo<Access>(() => {
    // The answer about someone else is no answer.
    const me = answer?.who === who ? answer.me : null
    const permissions = me?.permissions ?? assumed(status === 'off')
    return {
      pending: !me && gaveUp !== who,
      role: me?.role ?? null,
      staff: me?.role === 'researcher' || me?.role === 'admin',
      can: (permission) => permissions.includes(permission),
      refresh,
    }
  }, [answer, gaveUp, who, status, refresh])
  return <AccessContext value={value}>{children}</AccessContext>
}
