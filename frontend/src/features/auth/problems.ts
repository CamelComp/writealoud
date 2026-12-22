import type { AuthProblem } from './useAuth'

const BY_CODE: Record<string, AuthProblem> = {
  invalid_credentials: 'invalid_credentials',
  email_not_confirmed: 'email_not_confirmed',
  user_already_exists: 'email_taken',
  email_exists: 'email_taken',
  email_address_invalid: 'email_invalid',
  validation_failed: 'email_invalid',
  weak_password: 'weak_password',
  same_password: 'same_password',
  // The built-in e-mail service only writes to the project's own team.
  email_address_not_authorized: 'email_not_allowed',
  over_email_send_rate_limit: 'too_many_attempts',
  over_request_rate_limit: 'too_many_attempts',
  signup_disabled: 'signup_disabled',
  email_provider_disabled: 'signup_disabled',
  session_not_found: 'session_missing',
  session_expired: 'session_missing',
}

/** Turns a Supabase Auth error into one the screen has a text for. */
export function toProblem(error: { name: string; code?: string; status?: number }): AuthProblem {
  if (error.name === 'AuthRetryableFetchError') return 'network'
  if (error.name === 'AuthSessionMissingError') return 'session_missing'
  const known = error.code ? BY_CODE[error.code] : undefined
  if (known) return known
  return error.status === 429 ? 'too_many_attempts' : 'unknown'
}
