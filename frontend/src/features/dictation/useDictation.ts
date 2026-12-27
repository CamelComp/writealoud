import { useCallback, useEffect, useRef, useState } from 'react'
import type { DictationError } from '../../app/i18n'
import { WS_URL } from '../../lib/config'
import { randomId } from '../../lib/randomId'
import { useAuth } from '../auth/useAuth'
import { startMicrophone, type StopMicrophone } from './audio/microphone'
import { readLastLanguage, saveLastLanguage } from './lastLanguage'
import type { ClientMessage, EditMessage, Language, Level, ServerMessage } from './protocol'
import { PROTOCOL_VERSION } from './protocol'

/** Provider ids from `GET /asr/providers` and `GET /llm/providers`; null = the server's default. */
export interface StartOptions {
  style?: string | null
  asr?: string | null
  llm?: string | null
}

/** Where a recording goes. */
export interface DictationTarget {
  /** The saved document, which may still be being created; null = the server saves nothing. */
  document: Promise<string | null> | null
  /** The id its segment gets, chosen here so a later save of it cannot duplicate it. */
  segmentId: string
}

/** What one recording produced, handed to the screen when the session ends. */
export interface DictationResult {
  segmentId: string
  /** The document's revision after the server saved this recording; null if it did not. */
  savedRevision: number | null
  rawTranscript: string
  /** The transcript as the ASR closed it, one entry per final: what re-editing sends (POST /edit). */
  finals: string[]
  aiText: string
  level: Level
  /** The language spoken, as the server detected it. */
  language: Language
  /** The connection dropped before `done`: this is the text received so far. */
  partial: boolean
}

export type DictationStatus = 'idle' | 'connecting' | 'recording' | 'finishing'

export interface DictationState {
  status: DictationStatus
  /** Finalized stretches of the raw transcript, in order. */
  finals: string[]
  /** What the ASR thinks is being said right now; replaced on every update. */
  partial: string
  /** The language detected so far; null = none yet. */
  language: Language | null
  /** Latest edited text of this session (replaced, never patched). */
  edit: EditMessage | null
  /** Microphone volume, 0 to 1. */
  level: number
  /** ASR model the server is using for this session, from `ready`. */
  asrModel: string | null
  /** LLM model editing the text in this session, from `ready`. */
  llmModel: string | null
  /** Shown in the current language by the screen (app/i18n, `errors`). */
  error: DictationError | null
}

const INITIAL: DictationState = {
  status: 'idle',
  finals: [],
  partial: '',
  language: null,
  edit: null,
  level: 0,
  asrModel: null,
  llmModel: null,
  error: null,
}

function microphoneError(error: unknown): DictationError {
  if (error instanceof DOMException && error.name === 'NotAllowedError') return 'mic_blocked'
  if (error instanceof DOMException && error.name === 'NotFoundError') return 'mic_missing'
  return 'mic_failed'
}

/** One dictation session per recording, over the WebSocket of docs/dictation-protocol.md. */
export function useDictation(
  onFinish?: (result: DictationResult) => void,
  /** The document no longer exists (deleted in another tab): nothing was recorded. */
  onDocumentGone?: () => void,
) {
  const { accessToken, sessionEnded } = useAuth()
  const [state, setState] = useState<DictationState>(INITIAL)
  const finishRef = useRef(onFinish)
  const goneRef = useRef(onDocumentGone)
  useEffect(() => {
    finishRef.current = onFinish
    goneRef.current = onDocumentGone
  })
  /** This session's text, kept outside React state so socket callbacks always see the latest. */
  const session = useRef({
    finals: [] as string[],
    partial: '',
    edit: '',
    language: 'en' as Language,
  })
  const sessionLevel = useRef<Level>(2)
  const segmentId = useRef('')
  const socket = useRef<WebSocket | null>(null)
  const stopMic = useRef<StopMicrophone | null>(null)
  /** Audio captured before `ready`, sent as soon as the server is ready. */
  const pending = useRef<ArrayBuffer[]>([])
  const ready = useRef(false)
  const done = useRef(false)

  const releaseMicrophone = useCallback(() => {
    const stop = stopMic.current
    stopMic.current = null
    void stop?.()
    setState((s) => ({ ...s, level: 0 }))
  }, [])

  const send = useCallback((message: ClientMessage) => {
    if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify(message))
  }, [])

  const handleMessage = useCallback(
    (message: ServerMessage) => {
      switch (message.type) {
        case 'ready': {
          ready.current = true
          for (const chunk of pending.current) socket.current?.send(chunk)
          pending.current = []
          setState((s) => ({
            ...s,
            asrModel: message.asr_model,
            llmModel: message.llm_model,
            status: s.status === 'connecting' ? 'recording' : s.status,
          }))
          break
        }
        case 'transcript.partial':
          session.current.partial = message.text
          setState((s) => ({ ...s, partial: message.text }))
          break
        case 'transcript.final':
          session.current.finals.push(message.text)
          session.current.partial = ''
          session.current.language = message.language
          saveLastLanguage(message.language)
          setState((s) => ({
            ...s,
            finals: [...s.finals, message.text],
            partial: '',
            language: message.language,
          }))
          break
        case 'edit':
          session.current.edit = message.text
          setState((s) =>
            s.edit && message.revision <= s.edit.revision ? s : { ...s, edit: message },
          )
          break
        case 'error':
          // The screen saves the recording itself, and says so if it cannot.
          if (message.code === 'save_failed') break
          // The text stays, and the next recording works as a guest until they sign in again.
          if (message.code === 'unauthorized') sessionEnded()
          if (message.code === 'forbidden' && goneRef.current) {
            done.current = true // refused at start: nothing was said, nothing was lost
            goneRef.current()
          } else setState((s) => ({ ...s, error: message.code }))
          if (message.fatal || message.code === 'limit_exceeded') releaseMicrophone()
          break
        case 'done':
          done.current = true
          if (!message.cancelled) {
            // A scratch session reports empty texts in `done` (protocol §5.6): use what streamed in.
            const raw = session.current.finals.join(' ')
            const ai = message.ai_text || session.current.edit
            if (raw || ai)
              finishRef.current?.({
                segmentId: segmentId.current,
                savedRevision: message.document_revision ?? null,
                rawTranscript: raw,
                finals: session.current.finals,
                aiText: ai,
                level: sessionLevel.current,
                language: session.current.language,
                partial: false,
              })
          }
          releaseMicrophone()
          setState((s) => ({ ...s, status: 'idle', partial: '' }))
          break
      }
    },
    [releaseMicrophone, sessionEnded],
  )

  const start = useCallback(
    async (
      level: Level,
      { style = null, asr = null, llm = null }: StartOptions = {},
      target: DictationTarget = { document: null, segmentId: randomId() },
    ) => {
      if (socket.current) return
      segmentId.current = target.segmentId
      pending.current = []
      ready.current = false
      done.current = false
      sessionLevel.current = level
      const lastLanguage = readLastLanguage()
      session.current = { finals: [], partial: '', edit: '', language: lastLanguage }
      setState({ ...INITIAL, status: 'connecting' })

      const ws = new WebSocket(`${WS_URL}/ws/dictation`)
      ws.binaryType = 'arraybuffer'
      socket.current = ws
      ws.onopen = async () => {
        const [token, documentId] = await Promise.all([
          accessToken().catch(() => null),
          target.document,
        ])
        send({
          type: 'start',
          protocol: PROTOCOL_VERSION,
          token,
          document_id: token ? documentId : null,
          segment_id: target.segmentId,
          language: 'auto',
          fallback_language: lastLanguage,
          level,
          style,
          asr,
          llm,
          audio: { encoding: 'pcm_s16le', sample_rate: 16000, channels: 1 },
        })
      }
      ws.onmessage = (event: MessageEvent<string>) =>
        handleMessage(JSON.parse(event.data) as ServerMessage)
      ws.onclose = () => {
        socket.current = null
        releaseMicrophone()
        const lost = !done.current
        // Nothing said is lost: keep what arrived before the connection dropped.
        const { finals, partial, edit } = session.current
        const raw = [...finals, partial].filter(Boolean).join(' ')
        if (lost && raw)
          finishRef.current?.({
            segmentId: segmentId.current,
            savedRevision: null,
            rawTranscript: raw,
            finals: [...finals, partial].filter(Boolean),
            aiText: edit,
            level: sessionLevel.current,
            language: session.current.language,
            partial: true,
          })
        setState((s) => ({
          ...s,
          status: 'idle',
          partial: '',
          error: lost && !s.error ? 'connection_lost' : s.error,
        }))
      }

      try {
        stopMic.current = await startMicrophone(({ pcm, level: volume }) => {
          if (ready.current && ws.readyState === WebSocket.OPEN) ws.send(pcm)
          else pending.current.push(pcm)
          setState((s) => (s.level === volume ? s : { ...s, level: volume }))
        })
        // The connection may have closed while the browser asked for permission.
        if (socket.current !== ws) releaseMicrophone()
      } catch (error) {
        done.current = true
        ws.close()
        setState((s) => ({ ...s, status: 'idle', error: microphoneError(error) }))
      }
    },
    [accessToken, handleMessage, releaseMicrophone, send],
  )

  const stop = useCallback(() => {
    releaseMicrophone()
    send({ type: 'stop' })
    setState((s) => (s.status === 'idle' ? s : { ...s, status: 'finishing' }))
  }, [releaseMicrophone, send])

  const cancel = useCallback(() => {
    releaseMicrophone()
    send({ type: 'cancel' })
  }, [releaseMicrophone, send])

  // Leaving the page mid-dictation: drop the connection and free the microphone.
  useEffect(
    () => () => {
      done.current = true
      socket.current?.close()
      void stopMic.current?.()
    },
    [],
  )

  return { ...state, start, stop, cancel }
}
