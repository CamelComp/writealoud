import { useCallback } from 'react'
import { API_URL } from '../../lib/config'
import { useAuth, type Auth } from '../auth/useAuth'
import type { Level } from '../dictation/protocol'
import type { ReadAloud } from '../listen/useReadAloud'

// Usage events the browser sends, for people with an account (docs/usage-events.md; the server
// checks each one against the catalog in backend/app/domain/events.py). Never put anything the
// person wrote or said in one: only levels, numbers and the fixed values listed here.
//
// They go out in the background, a few at a time. A failure is ignored: they never get in the way.

interface Events {
  level_chosen: { level: Level }
  level_viewed: { level: Level }
  undo: { change: 'recording' | 'clear' }
  clear: Record<string, never>
  text_copied: { level: Level }
  text_downloaded: { level: Level; format: 'txt' | 'docx' }
  read_aloud: { action: 'play' | 'pause' | 'resume' | 'stop'; level: Level; rate: number }
}

export type Track = <T extends keyof Events>(type: T, payload: Events[T]) => void

interface Waiting {
  type: string
  payload: object
  documentId: string | null
  at: number
  /** The token of whoever did it, once known: signing out or in changes nothing that waits. */
  token: string | null
}

const DELAY_MS = 5_000
const MAX_BATCH = 50

let waiting: Waiting[] = []
let timer: number | undefined
/** This server keeps no events. */
let off = false

function add(event: Omit<Waiting, 'at' | 'token'>, accessToken: Auth['accessToken']) {
  if (off) return
  const item: Waiting = { ...event, at: Date.now(), token: null }
  waiting.push(item)
  accessToken().then(
    (token) => {
      item.token = token
    },
    () => {},
  )
  if (waiting.length >= MAX_BATCH) flush()
  else timer ??= window.setTimeout(flush, DELAY_MS)
}

export function flush() {
  window.clearTimeout(timer)
  timer = undefined
  const batch = waiting
  waiting = []
  for (const token of new Set(batch.map((item) => item.token))) {
    if (!token) continue
    const items = batch.filter((item) => item.token === token)
    const events = items.map(({ type, payload, documentId, at }) => ({
      type,
      payload,
      document_id: documentId,
      age_ms: Math.max(0, Date.now() - at),
    }))
    void fetch(`${API_URL}/events`, {
      method: 'POST',
      // The last ones still go out when the page is closing.
      keepalive: true,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ events }),
    }).then(
      (response) => {
        if (response.status === 404) off = true
      },
      () => {},
    )
  }
}

window.addEventListener('pagehide', flush)

/** Records what the person does in a document; for a guest, nothing. */
export function useTrack(documentId: string | null): Track {
  const { status, accessToken } = useAuth()
  const signedIn = status === 'signedIn'
  return useCallback(
    (type, payload) => {
      if (signedIn) add({ type, payload, documentId }, accessToken)
    },
    [signedIn, accessToken, documentId],
  )
}

/** The reading controls, recording their use. */
export function trackReading(listen: ReadAloud, level: Level, track: Track): ReadAloud {
  const tracked = (action: Events['read_aloud']['action']) => () => {
    track('read_aloud', { action, level, rate: listen.rate })
    listen[action]()
  }
  return {
    ...listen,
    play: tracked('play'),
    pause: tracked('pause'),
    resume: tracked('resume'),
    stop: tracked('stop'),
  }
}
