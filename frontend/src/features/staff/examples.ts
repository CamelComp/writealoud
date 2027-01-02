import { createContext, useContext } from 'react'

// The invented study a developer sees in place of the real one (backend/scripts/seed_demo.py; the
// costs are made in the browser, costs/example.ts).
// Never both at once, and only to read: the server has no way to change it.

/** Whether the open tab shows the invented study. */
export const ExamplesContext = createContext(false)

export function useExamples(): boolean {
  return useContext(ExamplesContext)
}

/** Asks for the invented study instead of the real one. */
export function askFor(examples: boolean, query = new URLSearchParams()): URLSearchParams {
  if (examples) query.set('examples', 'true')
  return query
}

// Examples come first. The real study, once chosen, stays for this browser tab.
const KEY = 'writealoud.realStudy'

export function savedExamples(): boolean {
  try {
    return sessionStorage.getItem(KEY) === null
  } catch {
    return true
  }
}

export function saveExamples(examples: boolean) {
  try {
    if (examples) sessionStorage.removeItem(KEY)
    else sessionStorage.setItem(KEY, '1')
  } catch {
    // Storage is blocked: the choice lasts until the page is left.
  }
}
