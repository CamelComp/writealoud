import type { Invite, Member, Team } from './api'

// Members and open invitations as one list, searched, filtered and sorted in the browser: a team
// is a few people, and all of it is already here.

export type Status = 'active' | 'invited' | 'expired'
export type Person = {
  id: string
  name: string
  role: Member['role']
  status: Status
  lastSignIn: string | null
} & ({ member: Member; invite?: undefined } | { invite: Invite; member?: undefined })

export type Column = 'name' | 'role' | 'status' | 'lastSignIn'
export interface Order {
  by: Column
  descending: boolean
}
export interface Filters {
  text: string
  role: '' | Member['role']
  status: '' | Status
}

export const STATUSES: Status[] = ['active', 'invited', 'expired']

export const people = ({ members, invites }: Team, noName: string): Person[] => [
  ...members.map((member) => ({
    id: member.id,
    name: member.name ?? noName,
    role: member.role,
    status: 'active' as const,
    lastSignIn: member.last_sign_in,
    member,
  })),
  ...invites.map((invite) => ({
    id: invite.id,
    name: invite.name,
    role: invite.role,
    status: invite.expired ? ('expired' as const) : ('invited' as const),
    lastSignIn: null,
    invite,
  })),
]

/** Without accents or capitals, so "andre" finds "André". */
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export const matching = (all: Person[], { text, role, status }: Filters) =>
  all.filter(
    (one) =>
      plain(one.name).includes(plain(text.trim())) &&
      (!role || one.role === role) &&
      (!status || one.status === status),
  )

/** `roleName` is the role as the page calls it. Whoever never signed in stays at the end. */
export function sorted(
  all: Person[],
  { by, descending }: Order,
  roleName: (role: Member['role']) => string,
  locale: string,
): Person[] {
  const words = new Intl.Collator(locale, { sensitivity: 'base', numeric: true })
  const way = descending ? -1 : 1
  const compare = (a: Person, b: Person) => {
    if (by === 'role') return way * words.compare(roleName(a.role), roleName(b.role))
    if (by === 'status') return way * (STATUSES.indexOf(a.status) - STATUSES.indexOf(b.status))
    if (by === 'name') return way * words.compare(a.name, b.name)
    if (!a.lastSignIn || !b.lastSignIn) return Number(!a.lastSignIn) - Number(!b.lastSignIn)
    return way * (Date.parse(a.lastSignIn) - Date.parse(b.lastSignIn))
  }
  return [...all].sort((a, b) => compare(a, b) || words.compare(a.name, b.name))
}
