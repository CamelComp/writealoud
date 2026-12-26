// The secret of an invitation being followed. It arrives after the # of the link, is taken out of
// the address at once, and waits in this tab (sessionStorage) while the person signs in, creates an
// account or confirms their e-mail. Closing the tab forgets it.

const KEY = 'writealoud.invite'
const LINK = /^#\/?invite\/([A-Za-z0-9_-]+)$/

let inMemory: string | null = null

export function pendingInvite(): string | null {
  const found = LINK.exec(window.location.hash)
  if (found) {
    keep(found[1])
    window.history.replaceState(null, '', '#/invite')
  }
  try {
    return sessionStorage.getItem(KEY) ?? inMemory
  } catch {
    return inMemory
  }
}

export function forgetInvite() {
  keep(null)
}

function keep(secret: string | null) {
  inMemory = secret
  try {
    if (secret) sessionStorage.setItem(KEY, secret)
    else sessionStorage.removeItem(KEY)
  } catch {
    // Storage is blocked: it lasts until the page is left.
  }
}
