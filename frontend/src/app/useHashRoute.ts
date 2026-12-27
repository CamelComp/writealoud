import { useEffect, useState } from 'react'

// No URLs worth sharing outside the app, so a hash is enough:
//   #/               home: the staff area for the team, the writing screen for everyone else
//   #/write          the writing screen, as it is
//   #/write/<uuid>   a saved document
//   #/documents      my documents
//   #/staff/...      the research team's area; what follows is its own (features/staff/address.ts)
//   #/invite/<secret>  an invitation to the team (features/staff/pendingInvite.ts)
// and one per other screen. React Router can replace this if the routes grow (architecture.md §3).

export const ROUTES = [
  'home',
  'write',
  'documents',
  'sign-in',
  'sign-up',
  'forgot-password',
  'new-password',
  'staff',
  'invite',
] as const
export type Route = (typeof ROUTES)[number]

export interface Location {
  route: Route
  /** The saved document in `#/write/<id>`. */
  documentId: string | null
  /** The rest of a `#/staff/...` address; absent elsewhere. */
  staffPath?: string
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function readLocation(): Location {
  const hash = window.location.hash.replace(/^#\/?/, '')
  const staff = /^staff(?:$|\/|(?=\?))(.*)$/.exec(hash)
  if (staff) return { route: 'staff', documentId: null, staffPath: staff[1] }
  const [name = '', id = ''] = hash.split('/')
  const route = (ROUTES as readonly string[]).includes(name) ? (name as Route) : 'home'
  return { route, documentId: route === 'write' && UUID.test(id) ? id.toLowerCase() : null }
}

export function goTo(route: Route) {
  window.location.hash = route === 'home' ? '#/' : `#/${route}`
}

/** Makes the address name the document on the writing screen, without a new history entry. */
export function showDocumentInAddress(id: string | null) {
  window.location.replace(id ? `#/write/${id}` : '#/write')
}

export function useHashRoute(): Location {
  const [location, setLocation] = useState(readLocation)
  useEffect(() => {
    const onChange = () => {
      const next = readLocation()
      setLocation((now) =>
        now.route === next.route &&
        now.documentId === next.documentId &&
        now.staffPath === next.staffPath
          ? now
          : next,
      )
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return location
}
