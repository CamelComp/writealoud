import { useEffect, useState } from 'react'
import { useAuth } from '../auth/useAuth'
import { useAccess } from './access'
import { savedView } from './view'

// The home page is the staff area for the team, and the writing screen for everyone else. The role
// takes a moment to arrive, so the browser remembers the last person's home. Someone it does not
// know waits for the answer, so the team never sees the writing screen first; guests and known
// participants never wait. It only chooses what to show.

const KEY = 'writealoud.staffHome'
/** After this long someone unknown gets the writing screen: a slow server must not keep them out. */
export const WAIT_MS = 10_000

interface Known {
  id: string
  staff: boolean
}

function remembered(): Known | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null') as Known | null
  } catch {
    return null
  }
}

function remember(known: Known) {
  try {
    localStorage.setItem(KEY, JSON.stringify(known))
  } catch {
    // Storage is blocked: everyone who signs in waits for the role.
  }
}

/** Whether the home page is the staff area, in the view the person has chosen, or may turn out to
    be: the area itself says so while the role is on its way. */
export function useStaffHome(): boolean {
  const { user, restoring } = useAuth()
  const { pending, staff, own } = useAccess()
  const [waited, setWaited] = useState<string | null>(null)
  const role = own.role
  const id = user?.id

  useEffect(() => {
    // No role = the server did not answer, which says nothing about the person.
    if (id && role) remember({ id, staff: role !== 'participant' })
  }, [id, role])

  useEffect(() => {
    if (!id || !pending) return
    const timer = window.setTimeout(() => setWaited(id), WAIT_MS)
    return () => window.clearTimeout(timer)
  }, [id, pending])

  if (staff) return true
  if (!pending || savedView()?.role === 'participant') return false
  const last = remembered()
  if (restoring) return last?.staff ?? false
  if (!id) return false
  return last?.id === id ? last.staff : waited !== id
}
