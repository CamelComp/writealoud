import { useCallback, useState } from 'react'
import { randomId } from '../../lib/randomId'
import type { Language, Level } from '../dictation/protocol'
import type { DictationResult } from '../dictation/useDictation'

// The document on screen: one segment per recording. Earlier segments never change when a new
// recording is added. With an account, useSavedDocument saves it after every change (`version`
// grows on each one) and loads it back with `load`; for a guest it lives only in the page.
//
// Versions: the document can be read at more than one level. `levels` lists the levels the person
// has (the one they recorded at, plus each one they generated); every segment should have a text
// at each of them. A segment missing one is filled by POST /edit (see useVersionFill), which is how
// a new version is made and how a new recording reaches the versions it wasn't recorded in.

/** As POST /edit answers it. */
export interface MadeBy {
  model: string
  prompt_version: string
}

export interface Segment {
  /** A UUID chosen when the recording started; the server keeps the same id. */
  id: string
  /** The level it was recorded at. */
  level: Level
  /** The language spoken: every version is written in it. */
  language: Language
  rawTranscript: string
  /** The transcript as the ASR closed it, one entry per final: what re-editing sends. */
  finals: string[]
  /** Edited text per level. */
  versions: Partial<Record<Level, string>>
  /** What made each version generated on this screen, saved with it. */
  madeBy?: Partial<Record<Level, MadeBy>>
  /** The connection dropped mid-recording; the AI text may lag behind the transcript. */
  incomplete: boolean
}

export type Change = 'recording' | 'clear'

interface Snapshot {
  segments: Segment[]
  levels: Level[]
}

interface Draft extends Snapshot {
  /** Earlier states, newest last, for Undo. Kept in the page only: a reload starts without. */
  history: (Snapshot & { change: Change })[]
  /** Grows on every change, so a saver can tell what it has already saved. */
  version: number
}

/** Writes one segment's text at one level, wherever that segment is (undo history included). */
function withVersion(
  segments: Segment[],
  id: string,
  level: Level,
  text: string,
  madeBy?: MadeBy,
): Segment[] {
  return segments.map((s) =>
    s.id === id
      ? {
          ...s,
          versions: { ...s.versions, [level]: text },
          ...(madeBy && { madeBy: { ...s.madeBy, [level]: madeBy } }),
        }
      : s,
  )
}

export function useDocumentDraft() {
  const [draft, setDraft] = useState<Draft>({ segments: [], levels: [], history: [], version: 0 })

  /** A saved document opened: its state, with no undo history. Not a change to save. */
  const load = useCallback(
    (segments: Segment[], levels: Level[]) =>
      setDraft({ segments, levels, history: [], version: 0 }),
    [],
  )

  /** New ids for every recording: the text becomes a new document (the server knows the old ids). */
  const renewIds = useCallback(
    () =>
      setDraft((d) => {
        const ids = new Map<string, string>()
        const renew = (segments: Segment[]) =>
          segments.map((s) => {
            if (!ids.has(s.id)) ids.set(s.id, randomId())
            return { ...s, id: ids.get(s.id)! }
          })
        return {
          ...d,
          segments: renew(d.segments),
          history: d.history.map((h) => ({ ...h, segments: renew(h.segments) })),
          version: d.version + 1,
        }
      }),
    [],
  )

  const append = useCallback(
    (result: DictationResult) =>
      setDraft((d) => ({
        segments: [
          ...d.segments,
          {
            id: result.segmentId,
            level: result.level,
            language: result.language,
            rawTranscript: result.rawTranscript,
            finals: result.finals,
            versions: { [result.level]: result.aiText || result.rawTranscript },
            incomplete: result.partial,
          },
        ],
        levels: d.levels.includes(result.level) ? d.levels : [...d.levels, result.level],
        history: [...d.history, { segments: d.segments, levels: d.levels, change: 'recording' }],
        version: d.version + 1,
      })),
    [],
  )

  /** Asks for a new version: the missing texts are then filled in by useVersionFill. */
  const addLevel = useCallback(
    (level: Level) =>
      setDraft((d) =>
        d.levels.includes(level) || d.segments.length === 0
          ? d
          : { ...d, levels: [...d.levels, level], version: d.version + 1 },
      ),
    [],
  )

  const setVersion = useCallback(
    (id: string, level: Level, text: string, madeBy?: MadeBy) =>
      setDraft((d) => ({
        ...d,
        version: d.version + 1,
        segments: withVersion(d.segments, id, level, text, madeBy),
        // Undo goes back to a recording, not to before a version was generated.
        history: d.history.map((h) => ({
          ...h,
          segments: withVersion(h.segments, id, level, text, madeBy),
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
              version: d.version + 1,
            },
      ),
    [],
  )

  const undo = useCallback(
    () =>
      setDraft((d) => {
        const last = d.history.at(-1)
        return last
          ? {
              segments: last.segments,
              levels: last.levels,
              history: d.history.slice(0, -1),
              version: d.version + 1,
            }
          : d
      }),
    [],
  )

  return {
    segments: draft.segments,
    levels: draft.levels,
    version: draft.version,
    load,
    renewIds,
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
