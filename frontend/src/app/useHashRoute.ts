import { useEffect, useState } from 'react'

// Three screens and no URLs worth sharing yet, so a hash is enough. React Router replaces this when
// documents get their own routes (architecture.md §3).

export const ROUTES = ['write', 'settings', 'help'] as const
export type Route = (typeof ROUTES)[number]

function readRoute(): Route {
  const hash = window.location.hash.replace(/^#\/?/, '')
  return (ROUTES as readonly string[]).includes(hash) ? (hash as Route) : 'write'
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
