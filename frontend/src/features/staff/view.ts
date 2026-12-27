import type { Role } from './access'

// The profile a member of the team is looking through, kept in this tab: it survives a reload, and a
// new tab or a new sign-in starts from their own. It only changes what the site shows.

const KEY = 'writealoud.view'

export interface ChosenView {
  /** Whose choice it is. */
  who: string
  role: Role
}

export function savedView(): ChosenView | null {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as ChosenView | null
  } catch {
    return null
  }
}

export function saveView(view: ChosenView | null) {
  try {
    if (view) sessionStorage.setItem(KEY, JSON.stringify(view))
    else sessionStorage.removeItem(KEY)
  } catch {
    // Storage is blocked: the view lasts until the page is left.
  }
}
