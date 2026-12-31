import { ApiError } from '../../documents/api'
import type { Invite, InviteRole, Member, OfferedInvite, StaffRole, Team } from './api'

// The invented team a developer sees in place of the real one, to try the screens with. It lives in
// this browser alone (localStorage, so an invitation opened in another tab finds it) and never
// reaches the server. Each day starts again from the same team. It keeps the server's rules
// (backend/app/domain/team.py).

const KEY = 'writealoud.practiceTeam'
const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR
/** Not something the server makes, so an example link never asks it. */
const LINK = 'example-'

type State = 'open' | 'used' | 'cancelled'
interface Kept {
  /** The day it belongs to, in this browser's time zone. */
  day: string
  members: Member[]
  invites: (Omit<Invite, 'expired'> & { state: State; by: string })[]
}

const YOU = { id: 'you', name: 'Alex Martin' }
const ADMIN = { id: 'admin', name: 'Marie Tremblay' }
const FIRST = { id: 'first', name: 'Daniel Okafor' }
const SECOND = { id: 'second', name: 'Sofia Almeida' }

const today = () => new Date().toDateString()

function fresh(): Kept {
  const now = Date.now()
  const ago = (time: number) => new Date(now - time).toISOString()
  const invite = (id: string, name: string, role: InviteRole, by: Person, days: number) => ({
    id,
    name,
    role,
    by: by.id,
    created_by: by.name,
    created_at: ago(days * DAY),
    expires_at: new Date(now + (7 - days) * DAY).toISOString(),
    state: 'open' as const,
  })
  return {
    day: today(),
    members: [
      { ...YOU, role: 'developer', you: true, last_sign_in: ago(2 * HOUR) },
      { ...ADMIN, role: 'admin', you: false, last_sign_in: ago(26 * HOUR) },
      { ...FIRST, role: 'researcher', you: false, last_sign_in: ago(6 * DAY) },
      { ...SECOND, role: 'researcher', you: false, last_sign_in: ago(41 * DAY) },
    ],
    invites: [
      invite('waiting', 'Research assistant 3', 'researcher', ADMIN, 1),
      invite('late', 'Visiting professor', 'admin', YOU, 9),
    ],
  }
}

type Person = { id: string; name: string }

let inMemory: Kept | null = null

function read(): Kept {
  let kept = inMemory
  try {
    kept = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Kept | null
  } catch {
    // Storage is blocked: it lasts until the page is left.
  }
  if (kept?.day === today()) return kept
  return keep(fresh())
}

function keep(next: Kept): Kept {
  inMemory = next
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // Storage is blocked.
  }
  return next
}

const isExpired = ({ expires_at }: { expires_at: string }) => Date.parse(expires_at) <= Date.now()

/** Puts the first team back. */
export function restartPractice() {
  keep(fresh())
}

export function practiceTeam(): Team {
  const { members, invites } = read()
  return {
    members,
    invites: invites
      .filter(({ state }) => state === 'open')
      .map((invite) => ({ ...invite, expired: isExpired(invite) })),
  }
}

export function practiceInvite(asked: { name: string; role: InviteRole; days: number }) {
  const now = read()
  const { name, role, days } = asked
  const invite = {
    id: crypto.randomUUID(),
    name,
    role,
    by: YOU.id,
    created_by: YOU.name,
    created_at: new Date().toISOString(),
    expires_at: new Date(Date.now() + days * DAY).toISOString(),
    state: 'open' as const,
  }
  keep({ ...now, invites: [invite, ...now.invites] })
  return { ...invite, expired: false, secret: LINK + invite.id }
}

const withState = (invites: Kept['invites'], id: string, state: State) =>
  invites.map((invite) => (invite.id === id ? { ...invite, state } : invite))

export function cancelPracticeInvite(id: string) {
  const now = read()
  const invite = now.invites.find((one) => one.id === id)
  if (!invite) throw new ApiError(404, 'invite_unknown')
  if (invite.state === 'used') throw new ApiError(409, 'invite_used')
  if (invite.state === 'cancelled') return
  keep({ ...now, invites: withState(now.invites, id, 'cancelled') })
}

/** Another role, or null to leave the team. */
export function changePracticeRole(id: string, role: StaffRole | null) {
  const now = read()
  const member = now.members.find((one) => one.id === id)
  if (!member) throw new ApiError(404, 'member_unknown')
  // The person trying it is a developer, who may remove another but not change their role.
  if (member.role === 'developer' && role) throw new ApiError(409, 'role_set_by_hand')
  if (member.role === role) return
  const manages = (one: Member) => one.role !== 'researcher'
  if (manages(member) && role !== 'admin' && now.members.filter(manages).length === 1)
    throw new ApiError(409, 'last_admin')
  const members = role
    ? now.members.map((one) => (one.id === id ? { ...one, role } : one))
    : now.members.filter((one) => one.id !== id)
  // Whoever no longer manages the team takes their open invitations with them.
  const invites = now.invites.map((one) =>
    manages(member) && one.by === id && one.state === 'open'
      ? { ...one, state: 'cancelled' as const }
      : one,
  )
  keep({ ...now, members, invites })
}

export const isPracticeLink = (secret: string) => secret.startsWith(LINK)

function follow(secret: string) {
  const now = read()
  const invite = now.invites.find(({ id }) => LINK + id === secret)
  if (!invite) throw new ApiError(404, 'invite_unknown')
  if (invite.state !== 'open') throw new ApiError(409, `invite_${invite.state}`)
  if (isExpired(invite)) throw new ApiError(409, 'invite_expired')
  return { now, invite }
}

export function checkPracticeLink(secret: string): OfferedInvite {
  const { name, role, expires_at } = follow(secret).invite
  return { name, role, expires_at, has_documents: false }
}

/** The invited person joins the invented team. The developer following the link changes nothing of
    their own. */
export function acceptPracticeLink(secret: string): { role: InviteRole } {
  const { now, invite } = follow(secret)
  const { id, name, role } = invite
  const last_sign_in = new Date().toISOString()
  keep({
    ...now,
    members: [...now.members, { id, name, role, you: false, last_sign_in }],
    invites: withState(now.invites, id, 'used'),
  })
  return { role }
}
