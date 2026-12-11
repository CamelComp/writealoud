import { useCallback, useState } from 'react'
import type { Level } from '../dictation/protocol'
import type { DictationResult } from '../dictation/useDictation'

// The document while there is no documents API yet (task 36): kept in memory, one segment per
// recording. Earlier segments never change when a new recording is added (task 29).
//
// Versions: the document can be read at more than one level. `levels` lists the levels the person
// has (the one they recorded at, plus each one they generated); every segment should have a text
// at each of them. A segment missing one is filled by POST /edit (see useVersionFill), which is how
// a new version is made and how a new recording reaches the versions it wasn't recorded in.

export interface Segment {
  id: number
  rawTranscript: string
  /** The transcript as the ASR closed it, one entry per final: what re-editing sends. */
  finals: string[]
  /** Edited text per level. */
  versions: Partial<Record<Level, string>>
  /** The connection dropped mid-recording; the AI text may lag behind the transcript. */
  incomplete: boolean
}

export type Change = 'recording' | 'clear'

interface Snapshot {
  segments: Segment[]
  levels: Level[]
}

interface Draft extends Snapshot {
  /** Earlier states, newest last, for Undo. */
  history: (Snapshot & { change: Change })[]
  nextId: number
}

/** Writes one segment's text at one level, wherever that segment is (undo history included). */
function withVersion(segments: Segment[], id: number, level: Level, text: string): Segment[] {
  return segments.map((s) =>
    s.id === id ? { ...s, versions: { ...s.versions, [level]: text } } : s,
  )
}

export function useDocumentDraft() {
  const [draft, setDraft] = useState<Draft>({ segments: [], levels: [], history: [], nextId: 1 })

  const append = useCallback(
    (result: DictationResult) =>
      setDraft((d) => ({
        segments: [
          ...d.segments,
          {
            id: d.nextId,
            rawTranscript: result.rawTranscript,
            finals: result.finals,
            versions: { [result.level]: result.aiText || result.rawTranscript },
            incomplete: result.partial,
          },
        ],
        levels: d.levels.includes(result.level) ? d.levels : [...d.levels, result.level],
        history: [...d.history, { segments: d.segments, levels: d.levels, change: 'recording' }],
        nextId: d.nextId + 1,
      })),
    [],
  )

  /** Asks for a new version: the missing texts are then filled in by useVersionFill. */
  const addLevel = useCallback(
    (level: Level) =>
      setDraft((d) =>
        d.levels.includes(level) || d.segments.length === 0
          ? d
          : { ...d, levels: [...d.levels, level] },
      ),
    [],
  )

  const setVersion = useCallback(
    (id: number, level: Level, text: string) =>
      setDraft((d) => ({
        ...d,
        segments: withVersion(d.segments, id, level, text),
        // Undo goes back to a recording, not to before a version was generated.
        history: d.history.map((h) => ({
          ...h,
          segments: withVersion(h.segments, id, level, text),
        })),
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
              levels: [],
              history: [...d.history, { segments: d.segments, levels: d.levels, change: 'clear' }],
            },
      ),
    [],
  )

  const undo = useCallback(
    () =>
      setDraft((d) => {
        const last = d.history.at(-1)
        return last
          ? { ...d, segments: last.segments, levels: last.levels, history: d.history.slice(0, -1) }
          : d
      }),
    [],
  )

  return {
    segments: draft.segments,
    levels: draft.levels,
    append,
    addLevel,
    setVersion,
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

/** Whether every segment has a text at this level. */
export function isComplete(segments: Segment[], level: Level): boolean {
  return segments.every((s) => s.versions[level] !== undefined)
}
