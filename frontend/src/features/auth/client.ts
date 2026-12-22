import { AuthClient } from '@supabase/auth-js'
import { SUPABASE } from '../../lib/config'

// Supabase Auth, from the browser: it keeps the session in localStorage and renews it. Only the
// auth client is used, not the whole supabase-js: the data goes through our backend.

/** The page was opened from an e-mail link that has expired or was already used. */
export const linkFailed = new URLSearchParams(window.location.hash.replace(/^#\/?/, '')).has(
  'error_code',
)

/** null = this build has no sign-in (no Supabase settings). */
export const authClient = SUPABASE
  ? new AuthClient({
      url: `${SUPABASE.url}/auth/v1`,
      headers: { apikey: SUPABASE.key },
      storageKey: 'writealoud.auth',
      autoRefreshToken: true,
      persistSession: true,
      // The links in the e-mails come back to the site with the session in the address.
      detectSessionInUrl: true,
    })
  : null

/** Where the links in the e-mails lead. Must be in the project's allowed redirect URLs. */
export function siteUrl(): string {
  return window.location.origin + window.location.pathname
}
