import type { Auth } from '../../auth/useAuth'
import { request } from '../../documents/api'
import { askFor } from '../examples'

// Study groups. Types mirror backend/app/api/staff/groups.py.

type Token = Auth['accessToken']

export interface Group {
  id: string
  /** Participants see it before they join. */
  name: string
  description: string
  join_code: string
  /** Whether the code works. */
  open: boolean
  /** In it now. */
  members: number
  created_at: string
}

export interface OpenedGroup extends Group {
  stays: {
    participant_code: string
    joined_at: string
    left_at: string | null
    by_team: boolean
  }[]
}

export const listGroups = (token: Token, examples: boolean) =>
  request<{ groups: Group[] }>(token, 'GET', `/staff/groups?${askFor(examples)}`)

export const createGroup = (token: Token, group: { name: string; description: string }) =>
  request<Group>(token, 'POST', '/staff/groups', group)

const at = (id: string) => `/staff/groups/${encodeURIComponent(id)}`

export const openGroup = (token: Token, examples: boolean, id: string) =>
  request<OpenedGroup>(token, 'GET', `${at(id)}?${askFor(examples)}`)

export const changeGroup = (
  token: Token,
  id: string,
  changes: Partial<Pick<Group, 'name' | 'description' | 'open'>>,
) => request<Group>(token, 'PATCH', at(id), changes)

export const newCode = (token: Token, id: string) => request<Group>(token, 'POST', `${at(id)}/code`)

export const addParticipant = (token: Token, id: string, code: string) =>
  request<{ left: string | null }>(token, 'POST', `${at(id)}/participants`, { code })

export const removeParticipant = (token: Token, id: string, code: string) =>
  request<void>(token, 'DELETE', `${at(id)}/participants/${encodeURIComponent(code)}`)
