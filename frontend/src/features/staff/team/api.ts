import type { Auth } from '../../auth/useAuth'
import { request } from '../../documents/api'
import type { Role } from '../access'

// The team, its invitations and the access log. Types mirror backend/app/api/staff/ and invites.py.

type Token = Auth['accessToken']
/** The roles given on the site. A developer's is given and changed only on the command line. */
export type StaffRole = Exclude<Role, 'participant' | 'developer'>

export interface Member {
  id: string
  name: string | null
  role: StaffRole | 'developer'
  you: boolean
}

export interface Invite {
  id: string
  name: string
  role: StaffRole
  created_by: string | null
  created_at: string
  expires_at: string
  expired: boolean
}

export interface Team {
  members: Member[]
  invites: Invite[]
}

export const getTeam = (token: Token) => request<Team>(token, 'GET', '/staff/team')

export const createInvite = (
  token: Token,
  invite: { name: string; role: StaffRole; days: number },
) => request<Invite & { secret: string }>(token, 'POST', '/staff/team/invites', invite)

export const cancelInvite = (token: Token, id: string) =>
  request<void>(token, 'DELETE', `/staff/team/invites/${id}`)

export const changeRole = (token: Token, id: string, role: StaffRole) =>
  request<void>(token, 'PATCH', `/staff/team/${id}`, { role })

export const removeMember = (token: Token, id: string) =>
  request<void>(token, 'DELETE', `/staff/team/${id}`)

export const ACTIONS = [
  'invite_created',
  'invite_cancelled',
  'invite_accepted',
  'role_changed',
  'document_opened',
  'document_recovered',
  'data_exported',
  'participant_added',
  'participant_removed',
] as const
export type Action = (typeof ACTIONS)[number]

export interface LogEntry {
  id: number
  created_at: string
  actor_name: string | null
  /** Made with the script, not on the site. */
  by_hand: boolean
  action: Action
  participant_code: string | null
  document_id: string | null
  subject_name: string | null
  details: Record<string, string | number | boolean | null>
}

export const getAccessLog = (token: Token, action: string, before: number | null) => {
  const query = new URLSearchParams()
  if (action) query.set('action', action)
  if (before) query.set('before', String(before))
  return request<{ entries: LogEntry[]; next_before: number | null }>(
    token,
    'GET',
    `/staff/access-log?${query}`,
  )
}

export interface OfferedInvite {
  name: string
  role: StaffRole
  expires_at: string
  /** The person has texts, which would leave the study's data. */
  has_documents: boolean
}

export const checkInvite = (token: Token, secret: string) =>
  request<OfferedInvite>(token, 'POST', '/invites/check', { secret })

export const acceptInvite = (token: Token, secret: string) =>
  request<{ role: Role }>(token, 'POST', '/invites/accept', { secret })
