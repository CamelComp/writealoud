import { API_URL } from '../../../lib/config'
import type { Auth } from '../../auth/useAuth'
import { ApiError, request } from '../../documents/api'
import { askFor } from '../examples'
import { filterQuery, type StudyFilters } from '../study/filters'

// The study as CSV files (backend/app/api/staff/exports.py).

type Token = Auth['accessToken']

export const TABLES = ['documents', 'recordings', 'measures', 'events'] as const
export type Table = (typeof TABLES)[number]
export type Separator = 'comma' | 'semicolon'

/** Tables with columns that hold what participants wrote or said. */
export const WITH_TEXTS: readonly Table[] = ['documents', 'recordings']

export const countRows = (token: Token, examples: boolean, filters: StudyFilters) =>
  request<Record<Table, number>>(
    token,
    'GET',
    `/staff/exports?${askFor(examples, filterQuery(filters))}`,
  )

/** The whole file, or an error: a download cut midway rejects. Writes to the access log, unless
    it is the invented study. */
export async function downloadTable(
  accessToken: Token,
  examples: boolean,
  filters: StudyFilters,
  table: Table,
  separator: Separator,
  texts: boolean,
): Promise<Blob> {
  const token = await accessToken()
  if (!token) throw new Error('no access token')
  const query = askFor(examples, filterQuery(filters))
  query.set('separator', separator)
  query.set('texts', String(texts))
  const response = await fetch(`${API_URL}/staff/exports/${table}?${query}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!response.ok) throw new ApiError(response.status, null)
  const file = await response.blob()
  if (!(await isWhole(file))) throw new Error('incomplete file')
  return file
}

/** The server ends a file it could not finish with a line that says so. A proxy on the way could
    hide the cut connection, but not that line. */
export async function isWhole(file: Blob): Promise<boolean> {
  const end = await file.slice(-60).text()
  return !/(^|\n)THIS FILE IS INCOMPLETE\r\n$/.test(end)
}

export function saveFile(file: Blob, name: string) {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
