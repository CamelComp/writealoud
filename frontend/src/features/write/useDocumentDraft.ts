import { useCallback, useState } from 'react'
import type { Level } from '../dictation/protocol'
import type { DictationResult } from '../dictation/useDictation'

// The document while there is no documents API yet (task 36): kept in memory, one segment per
// recording. Earlier segments never change when a new recording is added (task 29).

export interface Segment {
  id: number
  rawTranscript: string
  aiText: string
  level: Level
  /** The connection dropped mid-recording; the AI text may lag behind the transcript. */
  incomplete: boolean
}

export type Change = 'recording' | 'clear'

interface Draft {
  segments: Segment[]
  /** Earlier versions of `segments`, newest last, for Undo. */
  history: { segments: Segment[]; change: Change }[]
  nextId: number
}

export function useDocumentDraft() {
  const [draft, setDraft] = useState<Draft>({ segments: [], history: [], nextId: 1 })

  const append = useCallback(
    (result: DictationResult) =>
      setDraft((d) => ({
        segments: [
          ...d.segments,
          {
            id: d.nextId,
            rawTranscript: result.rawTranscript,
            aiText: result.aiText || result.rawTranscript,
            level: result.level,
            incomplete: result.partial,
          },
        ],
        history: [...d.history, { segments: d.segments, change: 'recording' }],
        nextId: d.nextId + 1,
      })),
    [],
  )

  const clear = useCallback(
    () =>
      setDraft((d) =>
        d.segments.length === 0
          ? d
          : {
              ...d,
              segments: [],
              history: [...d.history, { segments: d.segments, change: 'clear' }],
            },
      ),
    [],
  )

  const undo = useCallback(
    () =>
      setDraft((d) => {
        const last = d.history.at(-1)
        return last ? { ...d, segments: last.segments, history: d.history.slice(0, -1) } : d
      }),
    [],
  )

  return {
    segments: draft.segments,
    append,
    clear,
    undo,
    lastChange: draft.history.at(-1)?.change ?? null,
  }
}

export function joinText(segments: Segment[], pick: (s: Segment) => string): string {
  return segments
    .map(pick)
    .filter((text) => text.trim())
    .join('\n\n')
}
