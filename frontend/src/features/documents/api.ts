import { API_URL } from '../../lib/config'
import type { Auth } from '../auth/useAuth'
import type { Language, Level } from '../dictation/protocol'

// REST calls for documents (backend/app/api/documents.py) and the .docx export. Types mirror the
// backend's Pydantic models. Only for people with an account, except the export.

export interface DocumentSummary {
  id: string
  title: string
  language: string
  level: Level
  levels: Level[]
  revision: number
  created_at: string
  updated_at: string
  preview: string
  segment_count: number
}

export interface SavedSegment {
  id: string
  position: number
  /** One ASR final per line. */
  raw_transcript: string
  level: Level
  language: Language
  incomplete: boolean
  /** Edited text per level; JSON object keys are strings ("1", "2", "3"). */
  texts: Partial<Record<Level, string>>
  created_at: string
}

export interface SavedDocument extends DocumentSummary {
  segments: SavedSegment[]
}

export interface SegmentContent {
  id: string
  raw_transcript: string
  level: Level
  language: Language
  incomplete: boolean
  texts: Partial<Record<Level, string>>
  /** What made the versions generated on this screen, for the research. */
  made_by?: Partial<Record<Level, { model: string; prompt_version: string }>>
}

export interface Content {
  revision: number
  level: Level
  levels: Level[]
  segments: SegmentContent[]
}

type Token = Auth['accessToken']

/** A non-2xx answer: `status` and the backend's `detail` code. */
export class ApiError extends Error {
  status: number
  detail: string | null
  constructor(status: number, detail: string | null) {
    super(`${status} ${detail ?? ''}`.trim())
    this.status = status
    this.detail = detail
  }
}

export async function request<T>(
  accessToken: Token,
  method: string,
  path: string,
  body?: unknown,
): Promise<T> {
  const token = await accessToken()
  // The session could not be renewed right now (Supabase unreachable): not the end of it.
  if (!token) throw new Error('no access token')
  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
      Authorization: `Bearer ${token}`,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!response.ok) {
    let detail: string | null = null
    try {
      const parsed = (await response.json()) as { detail?: unknown }
      if (typeof parsed.detail === 'string') detail = parsed.detail
    } catch {
      // Not JSON (a proxy error page): the status is enough.
    }
    throw new ApiError(response.status, detail)
  }
  return (response.status === 204 ? undefined : await response.json()) as T
}

export const listDocuments = (accessToken: Token) =>
  request<DocumentSummary[]>(accessToken, 'GET', '/documents')

/** `language` is only a start: the server follows what the recordings are in. */
export const createDocument = (accessToken: Token, title = '') =>
  request<SavedDocument>(accessToken, 'POST', '/documents', { title, language: 'en' })

export const getDocument = (accessToken: Token, id: string) =>
  request<SavedDocument>(accessToken, 'GET', `/documents/${encodeURIComponent(id)}`)

export const renameDocument = (accessToken: Token, id: string, title: string) =>
  request<DocumentSummary>(accessToken, 'PATCH', `/documents/${encodeURIComponent(id)}`, { title })

export const deleteDocument = (accessToken: Token, id: string) =>
  request<void>(accessToken, 'DELETE', `/documents/${encodeURIComponent(id)}`)

export const saveContent = (accessToken: Token, id: string, content: Content) =>
  request<{ revision: number; updated_at: string }>(
    accessToken,
    'PUT',
    `/documents/${encodeURIComponent(id)}/content`,
    content,
  )

/** The text as a Word file, made by the server (guests too). */
export async function exportDocx(accessToken: Token, text: string, title: string): Promise<Blob> {
  const token = await accessToken().catch(() => null)
  const response = await fetch(`${API_URL}/export/docx`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify({ text, title }),
  })
  if (!response.ok) throw new ApiError(response.status, null)
  return await response.blob()
}
