import { useEffect } from 'react'
import { useAuth } from '../auth/useAuth'
import { useAccess } from './access'
import { savedView } from './view'

// The home page is the staff area for the team, and the writing screen for everyone else. The role
// takes a moment to arrive, so the browser remembers who was on the team: they wait for their home
// instead of seeing the writing screen first, and nobody else waits. It only chooses what to show.

const KEY = 'writealoud.staffHome'

function remembered(): string | null {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

function remember(id: string | null) {
  try {
    if (id) localStorage.setItem(KEY, id)
    else localStorage.removeItem(KEY)
  } catch {
    // Storage is blocked: the writing screen shows until the role arrives.
  }
}

/** Whether the home page is the staff area, in the view the person has chosen. */
export function useStaffHome(): boolean {
  const { user, restoring } = useAuth()
  const { pending, staff, own } = useAccess()
  const role = own.role
  const id = user?.id

  useEffect(() => {
    // No role = the server did not answer, which says nothing about the person.
    if (!id || !role) return
    if (role !== 'participant') remember(id)
    else if (remembered() === id) remember(null)
  }, [id, role])

  if (staff) return true
  if (!pending || savedView()?.role === 'participant') return false
  const last = remembered()
  return last !== null && (restoring || last === id)
}
