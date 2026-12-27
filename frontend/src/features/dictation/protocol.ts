// Messages of the dictation WebSocket protocol, version 1.
// Mirrors docs/dictation-protocol.md: change that document first.

export const PROTOCOL_VERSION = 1

export type Level = 1 | 2 | 3

/** The languages a person can dictate in. Nothing to do with the site's language (app/i18n). */
export const LANGUAGES = ['en', 'fr', 'pt'] as const
export type Language = (typeof LANGUAGES)[number]

export interface StartMessage {
  type: 'start'
  protocol: typeof PROTOCOL_VERSION
  token: string | null
  document_id: string | null
  /** Id for the segment this recording creates (a UUID); null = the server picks one. */
  segment_id: string | null
  /** `auto`: the server detects it. */
  language: Language | 'auto'
  /** With `auto`, the language to edit in until one is detected. */
  fallback_language: Language
  level: Level
  style: string | null
  /** ASR provider id from `GET /asr/providers`; null = the server's default. */
  asr: string | null
  /** LLM provider id from `GET /llm/providers`; null = the server's default. */
  llm: string | null
  audio: { encoding: 'pcm_s16le'; sample_rate: 16000; channels: 1 }
}

export type ClientMessage = StartMessage | { type: 'stop' } | { type: 'cancel' }

export interface ReadyMessage {
  type: 'ready'
  session_id: string
  segment_position: number | null
  asr: string
  asr_model: string
  llm: string
  llm_model: string
  max_duration_s: number
}

export interface TranscriptPartialMessage {
  type: 'transcript.partial'
  text: string
}

export interface TranscriptFinalMessage {
  type: 'transcript.final'
  index: number
  text: string
  /** The recording's language so far: it can change from one final to the next. */
  language: Language
  start_ms: number | null
  end_ms: number | null
}

export interface EditMessage {
  type: 'edit'
  revision: number
  text: string
  through_index: number
  is_final: boolean
  model: string
  prompt_version: string
  latency_ms: number
}

export type ErrorCode =
  | 'bad_message'
  | 'unsupported_protocol'
  | 'unsupported_audio'
  | 'unauthorized'
  | 'forbidden'
  | 'save_failed'
  | 'limit_exceeded'
  | 'asr_unavailable'
  | 'llm_unavailable'
  | 'internal'

export interface ErrorMessage {
  type: 'error'
  code: ErrorCode
  message: string
  fatal: boolean
}

export interface DoneMessage {
  type: 'done'
  cancelled: boolean
  segment_position: number | null
  raw_transcript: string
  ai_text: string
  speech_duration_ms: number
  /** The segment written to the document; null when nothing was persisted. */
  segment_id?: string | null
  /** The document's revision after the write; null when nothing was persisted. */
  document_revision?: number | null
}

export type ServerMessage =
  | ReadyMessage
  | TranscriptPartialMessage
  | TranscriptFinalMessage
  | EditMessage
  | ErrorMessage
  | DoneMessage
