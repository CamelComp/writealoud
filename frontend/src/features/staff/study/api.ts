import type { Auth } from '../../auth/useAuth'
import { request } from '../../documents/api'
import type { Level } from '../../dictation/protocol'
import { askFor } from '../examples'
import { filterQuery, type StudyFilters } from './filters'

// Participants, their documents and the trash. Types mirror backend/app/api/staff/study.py.

type Token = Auth['accessToken']

export interface ListQuery<Sort extends string> {
  sort: Sort
  descending: boolean
  page: number
}

export type ParticipantSort = 'code' | 'first' | 'last' | 'documents' | 'recordings' | 'speech'
export type DocumentSort = 'code' | 'created' | 'last' | 'recordings' | 'speech' | 'slowest'

interface Counted {
  recordings: number
  speech_ms: number
  /** Recordings without a known duration, missing from `speech_ms`. */
  untimed: number
  levels: Level[]
}

export interface Participant extends Counted {
  code: string
  /** The study group they are in now. */
  group: string | null
  first_recording_at: string | null
  last_recording_at: string | null
  documents: number
}

export interface DocumentRow extends Counted {
  id: string
  participant_code: string
  title: string
  created_at: string
  last_recording_at: string
  /** The longest the AI took with one of the recordings. */
  slowest_edit_ms: number | null
  has_manual_edit: boolean
}

interface Paged {
  total: number
  page_size: number
}

function list(
  path: string,
  examples: boolean,
  filters: StudyFilters,
  query: ListQuery<string>,
  more = {},
) {
  const params = askFor(examples, filterQuery(filters))
  const all = { ...query, ...more }
  for (const [name, value] of Object.entries(all)) params.set(name, String(value))
  return `/staff/${path}?${params}`
}

export const listParticipants = (
  token: Token,
  examples: boolean,
  filters: StudyFilters,
  query: ListQuery<ParticipantSort>,
  recorded: boolean,
) =>
  request<Paged & { participants: Participant[] }>(
    token,
    'GET',
    list('participants', examples, filters, query, { recorded }),
  )

export const listDocuments = (
  token: Token,
  examples: boolean,
  filters: StudyFilters,
  query: ListQuery<DocumentSort>,
) =>
  request<Paged & { documents: DocumentRow[] }>(
    token,
    'GET',
    list('documents', examples, filters, query),
  )

/** What was said, one of the levels, or the person's own edit. */
export type VersionId = 'said' | '1' | '2' | '3' | 'edited'

export interface Version {
  id: VersionId
  text: string
  /** How many of the document's recordings are in it. */
  recordings: number
}

export interface Recording {
  id: string
  created_at: string
  level: Level
  style: string | null
  language: string
  incomplete: boolean
  asr_model: string | null
  llm_model: string | null
  prompt_version: string | null
  speech_ms: number | null
  asr_latency_ms: number | null
  llm_latency_ms: number | null
  /** What the AI gave when the recording ended. */
  ai_text: string | null
  /** What made the text now at each level; null when not known. */
  versions: { level: Level; model: string | null; prompt_version: string | null }[]
  /** The text now at the same level. */
  current_text: string | null
}

export interface StudyDocument {
  id: string
  participant_code: string
  title: string
  language: string
  level: Level
  created_at: string
  updated_at: string
  versions: Version[]
  /** Each version against what was said. */
  changes: Change[]
  recordings: Recording[]
}

/** Defined in docs/analysis-measures.md. */
export interface Measures {
  words_before: number
  words_after: number
  kept: number
  removed: number
  added: number
  kept_share: number | null
  sentences_after: number
  words_per_sentence: number | null
  hesitations_before: number
  hesitations_removed: number
}

export interface Change extends Measures {
  version: VersionId
  /** How many recordings have this version. */
  recordings: number
}

export interface Run {
  kind: 'same' | 'out' | 'in'
  text: string
}

export const compareVersions = (
  token: Token,
  examples: boolean,
  id: string,
  before: VersionId,
  after: VersionId,
) =>
  request<{ measures: Measures; parts: { recording: number | null; runs: Run[] }[] }>(
    token,
    'GET',
    `/staff/documents/${encodeURIComponent(id)}/comparison?${askFor(examples, new URLSearchParams({ before, after }))}`,
  )

/** Writes to the access log, unless it is an invented one. */
export const openDocument = (token: Token, examples: boolean, id: string) =>
  request<StudyDocument>(
    token,
    'GET',
    `/staff/documents/${encodeURIComponent(id)}?${askFor(examples)}`,
  )

export interface DeletedDocument {
  id: string
  participant_code: string
  title: string
  created_at: string
  deleted_at: string
  erased_at: string
  recordings: number
  speech_ms: number
}

export const listTrash = (token: Token, examples: boolean, page: number) =>
  request<Paged & { documents: DeletedDocument[] }>(
    token,
    'GET',
    `/staff/trash?${askFor(examples, new URLSearchParams({ page: String(page) }))}`,
  )

export const recoverDocument = (token: Token, id: string) =>
  request<void>(token, 'POST', `/staff/trash/${id}/recover`)
