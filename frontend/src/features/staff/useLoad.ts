import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth, type Auth } from '../auth/useAuth'
import { ApiError } from '../documents/api'
import { useAccess } from './access'
import { useExamples } from './examples'

export interface Loaded<T> {
  /** The latest answer; the previous one while a new one is on its way. */
  data: T | null
  loading: boolean
  failed: boolean
  /** It failed because there is no such thing. */
  missing: boolean
  reload: () => void
}

/** What a refusal means for the whole site: the session ended, or the role changed. */
export function useRefusal() {
  const { sessionEnded } = useAuth()
  const { refresh } = useAccess()
  return useCallback(
    (error: unknown) => {
      if (!(error instanceof ApiError)) return
      if (error.status === 401) sessionEnded()
      if (error.status === 403) refresh()
    },
    [sessionEnded, refresh],
  )
}

/** Loads something from the server, again whenever `key` (what is asked for) changes. `load` is told
    whether to ask for the invented study. */
export function useLoad<T>(
  key: string,
  load: (accessToken: Auth['accessToken'], examples: boolean) => Promise<T>,
): Loaded<T> {
  const { accessToken } = useAuth()
  const examples = useExamples()
  const refused = useRefusal()
  const [answer, setAnswer] = useState<{ data: T; asked: string } | null>(null)
  const [error, setError] = useState<{ asked: string; missing: boolean } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const asked = `${attempt} ${key}`
  const latest = useRef(load)
  useEffect(() => {
    latest.current = load
  })

  useEffect(() => {
    let cancelled = false
    latest.current(accessToken, examples).then(
      (data) => {
        if (!cancelled) setAnswer({ data, asked })
      },
      (reason: unknown) => {
        if (cancelled) return
        refused(reason)
        setError({ asked, missing: reason instanceof ApiError && reason.status === 404 })
      },
    )
    return () => {
      cancelled = true
    }
  }, [asked, accessToken, examples, refused])

  const failed = error?.asked === asked
  return {
    data: answer?.data ?? null,
    loading: !failed && answer?.asked !== asked,
    failed,
    missing: failed && error.missing,
    reload: useCallback(() => setAttempt((n) => n + 1), []),
  }
}
