import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '../auth/useAuth'
import type { Level } from '../dictation/protocol'
import type { Segment } from '../write/useDocumentDraft'
import {
  ApiError,
  createDocument,
  getDocument,
  renameDocument,
  saveContent,
  type SavedDocument,
  type SegmentContent,
} from './api'

// Keeps the writing screen's document saved on the server, for people with an account.
//
// - Opening: loads the document and hands it to the screen (`onLoaded`), once.
// - A new document is created on the server with its first recording (so the dictation can save it,
//   with its metrics) or title. A guest's text is saved as a new document when they sign in.
// - The dictation saves each recording itself when it stops. Every change on screen (a recording,
//   a version, Undo, Clear) is then saved as the whole state with PUT /documents/{id}/content.
//   Saves wait while a recording is running, never overlap, and the newest state always wins.
// - A failed save keeps the text on screen and is retried, a bit later each time; the person can
//   also retry. Nothing on screen is ever replaced by a save.
// - Another tab or device changed the document (409): when the server has nothing this screen
//   lacks (the usual case is this screen's own recording whose `done` was lost), the save goes on;
//   otherwise saving stops and the screen says so, rather than overwrite the other change.

/** `signedOut`: the address names a document, which needs an account to open. */
export type LoadState =
  'new' | 'loading' | 'ready' | 'signedOut' | 'notFound' | 'failed' | 'unavailable'

/** Saving stopped, and the person has to do something about it. */
export type SaveProblem = 'conflict' | 'deleted' | 'limit' | 'unavailable'

/** `off`: a guest, nothing is saved. `idle`: nothing to save yet. `signedOut`: the session ended. */
export type SaveState = 'off' | 'idle' | 'saving' | 'saved' | 'error' | 'signedOut' | SaveProblem

const PROBLEMS: readonly SaveState[] = ['conflict', 'deleted', 'limit', 'unavailable']
export const isProblem = (state: SaveState): state is SaveProblem => PROBLEMS.includes(state)

const RETRY_DELAYS_MS = [2_000, 5_000, 15_000, 30_000]
/** A recording does not wait longer than this for its document to be created. */
const CREATE_WAIT_MS = 4_000

/** What a refusal means for saving; null = worth trying again later. */
function problemOf(error: unknown): SaveProblem | null {
  if (!(error instanceof ApiError)) return null
  if (error.detail === 'revision_conflict') return 'conflict'
  if (error.detail === 'document_limit') return 'limit'
  if (error.detail === 'not_found') return 'deleted'
  return error.status === 404 ? 'unavailable' : null
}

export function toContent(segment: Segment): SegmentContent {
  return {
    id: segment.id,
    // One ASR final per line: re-editing depends on these breaks.
    raw_transcript: segment.finals.length > 0 ? segment.finals.join('\n') : segment.rawTranscript,
    level: segment.level,
    language: segment.language,
    incomplete: segment.incomplete,
    texts: segment.versions,
    ...(segment.madeBy && { made_by: segment.madeBy }),
  }
}

export function fromSaved(document: SavedDocument): Segment[] {
  return document.segments.map((s) => {
    const finals = s.raw_transcript.split('\n').filter((line) => line.trim())
    return {
      id: s.id,
      level: s.level,
      language: s.language,
      rawTranscript: finals.join(' '),
      finals,
      versions: s.texts,
      incomplete: s.incomplete,
    }
  })
}

export function useSavedDocument({
  initialId,
  segments,
  levels,
  version,
  level,
  paused,
  onLoaded,
  onCreated,
  onSaveAsNew,
}: {
  /** The document to open (read once); null = a new one, created on the server when needed. */
  initialId: string | null
  segments: Segment[]
  levels: Level[]
  /** The draft's change counter (useDocumentDraft). */
  version: number
  /** The level on screen, saved with the document. */
  level: Level
  /** A recording is running: saves wait until it ends. */
  paused: boolean
  onLoaded: (document: SavedDocument) => void
  /** The new document got its id (the address can now point at it). */
  onCreated: (id: string) => void
  /** The text becomes a new document: its recordings need new ids. */
  onSaveAsNew: () => void
}) {
  const { status, restoring, ended, accessToken, sessionEnded } = useAuth()
  const enabled = status === 'signedIn'

  const [openId] = useState(initialId)
  const [documentId, setDocumentId] = useState<string | null>(openId)
  const [loadState, setLoadState] = useState<LoadState>(openId ? 'loading' : 'new')
  const [title, setTitle] = useState('')
  const [saveState, setSaveState] = useState<SaveState>('idle')
  const [kick, setKick] = useState(0)

  const idRef = useRef(openId)
  const creating = useRef<Promise<string> | null>(null)
  const revision = useRef(0)
  const savedVersion = useRef(0)
  /** `savedVersion` for rendering (the ref is what the saving effect reads). */
  const [savedShown, setSavedShown] = useState(0)
  const inFlight = useRef(false)
  const failures = useRef(0)
  const retryAt = useRef(0)
  const latest = useRef({ segments, levels, version, level, paused })
  const callbacks = useRef({ onLoaded, onCreated })
  useEffect(() => {
    latest.current = { segments, levels, version, level, paused }
    callbacks.current = { onLoaded, onCreated }
  })
  /** A document created after this screen was left must not become the next screen's. */
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  // --- opening --------------------------------------------------------------------------------

  const [loadAttempt, setLoadAttempt] = useState(0)
  const loaded = useRef(false)
  useEffect(() => {
    // Once: signing in again after the session ended must not replace the text on screen.
    if (!enabled || !openId || loaded.current) return
    let cancelled = false
    getDocument(accessToken, openId).then(
      (document) => {
        if (cancelled) return
        loaded.current = true
        revision.current = document.revision
        savedVersion.current = 0
        setSavedShown(0)
        setTitle(document.title)
        callbacks.current.onLoaded(document)
        setLoadState('ready')
        setSaveState('saved')
      },
      (error: unknown) => {
        if (cancelled) return
        if (error instanceof ApiError && error.status === 401) return sessionEnded()
        const problem = problemOf(error)
        setLoadState(
          problem === 'deleted' ? 'notFound' : problem === 'unavailable' ? 'unavailable' : 'failed',
        )
      },
    )
    return () => {
      cancelled = true
    }
  }, [enabled, openId, accessToken, sessionEnded, loadAttempt])

  // --- creating -------------------------------------------------------------------------------

  /** The document's id, creating it on the server first if needed. */
  const ensureDocument = useCallback(
    async (withTitle = ''): Promise<string> => {
      if (idRef.current) return idRef.current
      creating.current ??= createDocument(accessToken, withTitle).then(
        (created) => {
          idRef.current = created.id
          revision.current = created.revision
          setDocumentId(created.id)
          setLoadState('ready')
          if (mounted.current) callbacks.current.onCreated(created.id)
          return created.id
        },
        (error: unknown) => {
          creating.current = null
          if (error instanceof ApiError && error.status === 401) sessionEnded()
          throw error
        },
      )
      return creating.current
    },
    [accessToken, sessionEnded],
  )

  // --- saving ---------------------------------------------------------------------------------

  const blocked = isProblem(saveState)
  // An empty screen that never was a document has nothing to save.
  const unsaved = version !== savedShown && (segments.length > 0 || documentId !== null)
  const ready = loadState === 'new' || loadState === 'ready'

  useEffect(() => {
    if (!enabled || !ready || paused || blocked || inFlight.current) return
    if (!unsaved || version === savedVersion.current) return
    const wait = retryAt.current - Date.now()
    if (wait > 0) {
      const timer = window.setTimeout(() => setKick((k) => k + 1), wait)
      return () => window.clearTimeout(timer)
    }

    inFlight.current = true
    setSaveState('saving')
    const sent = latest.current

    const save = async (id: string, base: number) =>
      saveContent(accessToken, id, {
        revision: base,
        level: sent.level,
        levels: sent.levels,
        segments: sent.segments.map(toContent),
      })

    void (async () => {
      try {
        const id = await ensureDocument()
        let result
        try {
          result = await save(id, revision.current)
        } catch (error) {
          if (!(error instanceof ApiError && error.detail === 'revision_conflict')) throw error
          // Saving over the other change is safe only if it added nothing this screen lacks.
          const server = await getDocument(accessToken, id)
          const mine = new Set(sent.segments.map((s) => s.id))
          const covered =
            server.segments.every((s) => mine.has(s.id)) &&
            server.levels.every((l) => sent.levels.includes(l))
          if (!covered) {
            // Outdated by a newer recording of this same screen: the next save has it.
            if (latest.current.version !== sent.version || latest.current.paused) return
            throw error
          }
          result = await save(id, server.revision)
        }
        revision.current = result.revision
        savedVersion.current = sent.version
        setSavedShown(sent.version)
        failures.current = 0
        retryAt.current = 0
        setSaveState(latest.current.version === sent.version ? 'saved' : 'saving')
      } catch (error) {
        const problem = problemOf(error)
        if (problem) return setSaveState(problem)
        setSaveState('error')
        if (error instanceof ApiError && error.status === 401) {
          // The text stays, and is saved once they sign in again.
          retryAt.current = 0
          return sessionEnded()
        }
        retryAt.current =
          Date.now() + RETRY_DELAYS_MS[Math.min(failures.current, RETRY_DELAYS_MS.length - 1)]
        failures.current += 1
      } finally {
        inFlight.current = false
        setKick((k) => k + 1)
      }
    })()
  }, [
    enabled,
    ready,
    paused,
    blocked,
    unsaved,
    version,
    kick,
    accessToken,
    ensureDocument,
    sessionEnded,
  ])

  /** Where the recording about to start is saved; null = the screen saves it afterwards. */
  const documentForRecording = useCallback(
    (): Promise<string | null> | null =>
      enabled && ready && !blocked
        ? Promise.race([
            ensureDocument().catch(() => null),
            new Promise<null>((resolve) => window.setTimeout(resolve, CREATE_WAIT_MS, null)),
          ])
        : null,
    [enabled, ready, blocked, ensureDocument],
  )

  /** The dictation saved a recording and moved the document to `newRevision`. */
  const recordingSaved = useCallback((newRevision: number) => {
    // Only if nothing else happened in between; otherwise the next save sorts it out (409).
    if (newRevision === revision.current + 1) revision.current = newRevision
  }, [])

  /** The dictation found that the document no longer exists. */
  const documentGone = useCallback(() => setSaveState('deleted'), [])

  /** Try again now, after a failed save. */
  const retry = useCallback(() => {
    setSaveState('idle')
    retryAt.current = 0
    failures.current = 0
    setKick((k) => k + 1)
  }, [])

  /** The document was deleted elsewhere: keep what is on screen as a new document. */
  const saveAsNew = useCallback(() => {
    idRef.current = null
    creating.current = null
    revision.current = 0
    savedVersion.current = -1
    setSavedShown(-1)
    setDocumentId(null)
    setSaveState('idle')
    onSaveAsNew()
  }, [onSaveAsNew])

  const rename = useCallback(
    async (next: string): Promise<boolean> => {
      const trimmed = next.trim()
      if (trimmed === title) return true
      try {
        if (idRef.current) await renameDocument(accessToken, idRef.current, trimmed)
        else await ensureDocument(trimmed)
        setTitle(trimmed)
        return true
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) sessionEnded()
        return false
      }
    },
    [title, accessToken, ensureDocument, sessionEnded],
  )

  // Leaving with something not saved yet: the browser asks first.
  const pending = unsaved || (enabled && saveState === 'saving')
  const askFirst = enabled && (pending || paused)
  useEffect(() => {
    if (!askFirst) return
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [askFirst])

  const shownSave: SaveState = enabled ? saveState : ended ? 'signedOut' : 'off'
  const shownLoad: LoadState =
    loadState === 'loading' && !enabled && !restoring ? 'signedOut' : loadState

  return {
    loadState: shownLoad,
    retryLoad: () => {
      setLoadState('loading')
      setLoadAttempt((n) => n + 1)
    },
    title,
    rename,
    saveState: shownSave,
    /** The text on screen is not on the server (always so for a guest). */
    unsaved: pending,
    documentForRecording,
    documentGone,
    recordingSaved,
    retry,
    saveAsNew,
  }
}

export type SavedDocumentState = ReturnType<typeof useSavedDocument>
