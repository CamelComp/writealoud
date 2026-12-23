import { useEffect, useState } from 'react'

// No URLs worth sharing outside the app, so a hash is enough:
//   #/write          the writing screen, as it is
//   #/write/<uuid>   a saved document
//   #/documents      my documents
// and one per other screen. React Router can replace this if the routes grow (architecture.md §3).

export const ROUTES = [
  'write',
  'documents',
  'settings',
  'sign-in',
  'sign-up',
  'forgot-password',
  'new-password',
] as const
export type Route = (typeof ROUTES)[number]

export interface Location {
  route: Route
  /** The saved document in `#/write/<id>`. */
  documentId: string | null
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function readLocation(): Location {
  const [name = '', id = ''] = window.location.hash.replace(/^#\/?/, '').split('/')
  const route = (ROUTES as readonly string[]).includes(name) ? (name as Route) : 'write'
  return { route, documentId: route === 'write' && UUID.test(id) ? id.toLowerCase() : null }
}

export function goTo(route: Route) {
  window.location.hash = `#/${route}`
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
        now.route === next.route && now.documentId === next.documentId ? now : next,
      )
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return location
}
