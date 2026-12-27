import { createContext, useContext } from 'react'

// The caller's role and permissions, from GET /me (backend/app/domain/roles.py decides them). Only
// to choose what to show: the server checks every request again.

export type Role = 'participant' | 'researcher' | 'admin' | 'developer'

export type Permission =
  | 'choose_providers'
  | 'view_participants'
  | 'export_data'
  | 'manage_groups'
  | 'view_costs'
  | 'manage_team'
  | 'view_access_log'
  | 'recover_documents'
  | 'see_examples'

export interface Me {
  signed_in: boolean
  accounts: boolean
  role: Role | null
  permissions: Permission[]
  /** The profiles below theirs, whose view of the site they may take. */
  views?: { role: Role; permissions: Permission[] }[]
}

/** `role`, `staff` and `can` are those of the profile the person is looking through, which is their
    own unless they chose another in the profile panel. */
export interface Access {
  /** The answer is still on its way, or could not be had: the person counts as a participant. */
  pending: boolean
  role: Role | null
  /** On the research team. */
  staff: boolean
  can: (permission: Permission) => boolean
  /** The person's own, whatever the view. */
  own: { role: Role | null; can: (permission: Permission) => boolean }
  /** The other profiles they may look through; none for participants. */
  views: Role[]
  setView: (role: Role) => void
  /** Asks again, after the role may have changed. */
  refresh: () => void
}

/** Until the server answers. On a site without sign-in anyone may choose the test services. */
export function assumed(signInOff: boolean): Permission[] {
  return signInOff ? ['choose_providers'] : []
}

export const AccessContext = createContext<Access>({
  pending: false,
  role: null,
  staff: false,
  can: () => false,
  own: { role: null, can: () => false },
  views: [],
  setView: () => {},
  refresh: () => {},
})

export function useAccess(): Access {
  return useContext(AccessContext)
}
