import type { Auth } from '../../auth/useAuth'
import { request } from '../../documents/api'
import type { Role } from '../access'
import {
  acceptPracticeLink,
  cancelPracticeInvite,
  changePracticeRole,
  checkPracticeLink,
  isPracticeLink,
  practiceInvite,
  practiceTeam,
} from './practice'

// The team and its invitations. Types mirror backend/app/api/staff/ and invites.py.
// `examples` is for the invented team, which never leaves the browser (practice.ts).

type Token = Auth['accessToken']
/** The roles a member can be changed to on the site. A developer can only be removed. */
export type StaffRole = Exclude<Role, 'participant' | 'developer'>
export const STAFF_ROLES: StaffRole[] = ['researcher', 'admin']
/** The roles an invitation can give. */
export type InviteRole = StaffRole | 'developer'
export const INVITE_ROLES: InviteRole[] = [...STAFF_ROLES, 'developer']

export interface Member {
  id: string
  name: string | null
  role: InviteRole
  you: boolean
  /** Null when not known. */
  last_sign_in: string | null
}

export interface Invite {
  id: string
  name: string
  role: InviteRole
  created_by: string | null
  created_at: string
  expires_at: string
  expired: boolean
}

export interface Team {
  members: Member[]
  invites: Invite[]
}

export const getTeam = async (token: Token, examples: boolean) =>
  examples ? practiceTeam() : request<Team>(token, 'GET', '/staff/team')

export const createInvite = async (
  token: Token,
  examples: boolean,
  invite: { name: string; role: InviteRole; days: number },
): Promise<Invite & { secret: string }> =>
  examples ? practiceInvite(invite) : request(token, 'POST', '/staff/team/invites', invite)

export const cancelInvite = async (token: Token, examples: boolean, id: string) =>
  examples ? cancelPracticeInvite(id) : request<void>(token, 'DELETE', `/staff/team/invites/${id}`)

export const changeRole = async (token: Token, examples: boolean, id: string, role: StaffRole) =>
  examples
    ? changePracticeRole(id, role)
    : request<void>(token, 'PATCH', `/staff/team/${id}`, { role })

export const removeMember = async (token: Token, examples: boolean, id: string) =>
  examples ? changePracticeRole(id, null) : request<void>(token, 'DELETE', `/staff/team/${id}`)

export interface OfferedInvite {
  name: string
  role: InviteRole
  expires_at: string
  /** The person has texts, which would leave the study's data. */
  has_documents: boolean
}

export const checkInvite = async (token: Token, secret: string) =>
  isPracticeLink(secret)
    ? checkPracticeLink(secret)
    : request<OfferedInvite>(token, 'POST', '/invites/check', { secret })

export const acceptInvite = async (token: Token, secret: string): Promise<{ role: Role }> =>
  isPracticeLink(secret)
    ? acceptPracticeLink(secret)
    : request(token, 'POST', '/invites/accept', { secret })
