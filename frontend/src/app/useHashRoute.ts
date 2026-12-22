import { useEffect, useState } from 'react'

// A few screens and no URLs worth sharing yet, so a hash is enough. React Router replaces this when
// documents get their own routes (architecture.md §3).

export const ROUTES = [
  'write',
  'settings',
  'sign-in',
  'sign-up',
  'forgot-password',
  'new-password',
] as const
export type Route = (typeof ROUTES)[number]

function readRoute(): Route {
  const hash = window.location.hash.replace(/^#\/?/, '')
  return (ROUTES as readonly string[]).includes(hash) ? (hash as Route) : 'write'
}

export function goTo(route: Route) {
  window.location.hash = `#/${route}`
}

export function useHashRoute(): Route {
  const [route, setRoute] = useState<Route>(readRoute)
  useEffect(() => {
    const onChange = () => setRoute(readRoute())
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return route
}
