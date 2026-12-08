import { useCallback, useEffect, useRef, useState } from 'react'
import { WS_URL } from '../../lib/config'
import { startMicrophone, type StopMicrophone } from './audio/microphone'
import type { ClientMessage, EditMessage, ErrorCode, Level, ServerMessage } from './protocol'
import { PROTOCOL_VERSION } from './protocol'

/** Provider ids from `GET /asr/providers` and `GET /llm/providers`; null = the server's default. */
export interface StartOptions {
  style?: string | null
  asr?: string | null
  llm?: string | null
}

/** What one recording produced, handed to the screen when the session ends. */
export interface DictationResult {
  rawTranscript: string
  aiText: string
  level: Level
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
  /** Latest edited text of this session (replaced, never patched). */
  edit: EditMessage | null
  /** Microphone volume, 0 to 1. */
  level: number
  /** ASR model the server is using for this session, from `ready`. */
  asrModel: string | null
  /** LLM model editing the text in this session, from `ready`. */
  llmModel: string | null
  error: string | null
}

const INITIAL: DictationState = {
  status: 'idle',
  finals: [],
  partial: '',
  edit: null,
  level: 0,
  asrModel: null,
  llmModel: null,
  error: null,
}

const ERROR_TEXT: Record<ErrorCode, string> = {
  bad_message: 'Something went wrong talking to the server. Please try again.',
  unsupported_protocol: 'This page is out of date. Reload it and try again.',
  unsupported_audio: 'Your microphone audio could not be processed.',
  unauthorized: 'Your session has expired. Sign in again.',
  forbidden: 'This document is not available.',
  limit_exceeded: 'You reached the maximum recording length. Your text so far is saved.',
  asr_unavailable: 'Speech recognition is not responding. Please try again in a moment.',
  llm_unavailable: 'Editing is lagging behind; your words are still being transcribed.',
  internal: 'Something went wrong on our side. Please try again.',
}

function microphoneErrorText(error: unknown): string {
  if (error instanceof DOMException && error.name === 'NotAllowedError')
    return 'Microphone access was blocked. Allow it in your browser settings to dictate.'
  if (error instanceof DOMException && error.name === 'NotFoundError')
    return 'No microphone was found.'
  return 'The microphone could not be started.'
}

/** One dictation session per recording, over the WebSocket of docs/dictation-protocol.md. */
export function useDictation(onFinish?: (result: DictationResult) => void) {
  const [state, setState] = useState<DictationState>(INITIAL)
  const finishRef = useRef(onFinish)
  useEffect(() => {
    finishRef.current = onFinish
  })
  /** This session's text, kept outside React state so socket callbacks always see the latest. */
  const session = useRef({ finals: [] as string[], partial: '', edit: '' })
  const sessionLevel = useRef<Level>(2)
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
          setState((s) => ({ ...s, finals: [...s.finals, message.text], partial: '' }))
          break
        case 'edit':
          session.current.edit = message.text
          setState((s) =>
            s.edit && message.revision <= s.edit.revision ? s : { ...s, edit: message },
          )
          break
        case 'error':
          setState((s) => ({ ...s, error: ERROR_TEXT[message.code] }))
          if (message.fatal || message.code === 'limit_exceeded') releaseMicrophone()
          break
        case 'done':
          done.current = true
          if (!message.cancelled) {
            // A scratch session reports empty texts in `done` (protocol §5.6): use what streamed in.
            const raw = message.raw_transcript || session.current.finals.join(' ')
            const ai = message.ai_text || session.current.edit
            if (raw || ai)
              finishRef.current?.({
                rawTranscript: raw,
                aiText: ai,
                level: sessionLevel.current,
                partial: false,
              })
          }
          releaseMicrophone()
          setState((s) => ({ ...s, status: 'idle', partial: '' }))
          break
      }
    },
    [releaseMicrophone],
  )

  const start = useCallback(
    async (level: Level, { style = null, asr = null, llm = null }: StartOptions = {}) => {
      if (socket.current) return
      pending.current = []
      ready.current = false
      done.current = false
      sessionLevel.current = level
      session.current = { finals: [], partial: '', edit: '' }
      setState({ ...INITIAL, status: 'connecting' })

      const ws = new WebSocket(`${WS_URL}/ws/dictation`)
      ws.binaryType = 'arraybuffer'
      socket.current = ws
      ws.onopen = () =>
        send({
          type: 'start',
          protocol: PROTOCOL_VERSION,
          token: null,
          document_id: null,
          language: 'en',
          level,
          style,
          asr,
          llm,
          audio: { encoding: 'pcm_s16le', sample_rate: 16000, channels: 1 },
        })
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
            rawTranscript: raw,
            aiText: edit,
            level: sessionLevel.current,
            partial: true,
          })
        setState((s) => ({
          ...s,
          status: 'idle',
          partial: '',
          error: lost && !s.error ? 'The connection was lost. Your text so far is shown.' : s.error,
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
        setState((s) => ({ ...s, status: 'idle', error: microphoneErrorText(error) }))
      }
    },
    [handleMessage, releaseMicrophone, send],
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
