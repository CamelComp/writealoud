import { useCallback, useEffect, useRef, useState } from 'react'
import { API_URL } from '../../lib/config'
import { useAuth } from '../auth/useAuth'
import type { Level } from '../dictation/protocol'
import type { Segment } from './useDocumentDraft'

// Fills every missing (segment, level) text of the draft with POST /edit: a version the person
// just asked for, or a new recording reaching the other versions. Each recording is edited on its
// own, from its transcript, as the dictation session edits it. A failure stops the retries until
// the person asks again (`retry`).

export function useVersionFill({
  segments,
  levels,
  llm,
  onText,
}: {
  segments: Segment[]
  levels: Level[]
  /** LLM provider id chosen on the test screen; null = the server's default. */
  llm: string | null
  onText: (id: number, level: Level, text: string) => void
}) {
  const { accessToken, sessionEnded } = useAuth()
  const inFlight = useRef(new Set<string>())
  const failedKeys = useRef(new Set<string>())
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    for (const level of levels) {
      for (const segment of segments) {
        const key = `${segment.id}:${level}`
        if (segment.versions[level] !== undefined) continue
        if (inFlight.current.has(key) || failedKeys.current.has(key)) continue
        inFlight.current.add(key)
        void requestEdit(segment, level, llm, accessToken)
          .then((text) => onText(segment.id, level, text))
          .catch((error: unknown) => {
            // Trying again then works as a guest, until they sign in again.
            if (error instanceof Unauthorized) sessionEnded()
            failedKeys.current.add(key)
            setFailed(true)
          })
          .finally(() => inFlight.current.delete(key))
      }
    }
  }, [segments, levels, llm, onText, attempt, accessToken, sessionEnded])

  const retry = useCallback(() => {
    failedKeys.current.clear()
    setFailed(false)
    setAttempt((n) => n + 1)
  }, [])

  return { failed, retry }
}

class Unauthorized extends Error {}

async function requestEdit(
  segment: Segment,
  level: Level,
  llm: string | null,
  accessToken: () => Promise<string | null>,
): Promise<string> {
  const text = segment.finals.length > 0 ? segment.finals.join('\n') : segment.rawTranscript
  if (!text.trim()) return ''
  const token = await accessToken().catch(() => null)
  const response = await fetch(`${API_URL}/edit`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify({ text, level, language: 'en', llm }),
  })
  if (response.status === 401) throw new Unauthorized()
  if (!response.ok) throw new Error(`POST /edit answered ${response.status}`)
  const body = (await response.json()) as { text: string }
  return body.text
}
