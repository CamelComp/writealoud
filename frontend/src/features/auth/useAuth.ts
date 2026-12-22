import { createContext, useContext } from 'react'

export type AuthUser = { id: string; email: string }

export type AuthProblem =
  | 'missing'
  | 'invalid_credentials'
  | 'email_not_confirmed'
  | 'email_taken'
  | 'email_invalid'
  | 'weak_password'
  | 'same_password'
  | 'email_not_allowed'
  | 'too_many_attempts'
  | 'signup_disabled'
  | 'session_missing'
  | 'network'
  | 'unknown'

export type AuthResult = { problem: AuthProblem } | { problem: null; confirmEmail?: boolean }

export interface Auth {
  /** off = the site has no sign-in; guest = using it without an account. */
  status: 'off' | 'guest' | 'signedIn'
  user: AuthUser | null
  /** Still finding out whether this browser is signed in; `guest` until then. */
  restoring: boolean
  /** The session ended on its own (expired or revoked), not by signing out. */
  ended: boolean
  /** Changes when the text on screen must not be carried over: signing out, or another person. */
  workspace: number
  /** A token that is still valid, renewed if needed; null for guests. */
  accessToken: () => Promise<string | null>
  /** The server refused the token. */
  sessionEnded: () => void
  signIn: (email: string, password: string) => Promise<AuthResult>
  signUp: (email: string, password: string) => Promise<AuthResult>
  signOut: () => Promise<void>
  requestPasswordReset: (email: string) => Promise<AuthResult>
  setNewPassword: (password: string) => Promise<AuthResult>
}

const unavailable = () => Promise.resolve<AuthResult>({ problem: 'unknown' })

export const NO_AUTH: Auth = {
  status: 'off',
  user: null,
  restoring: false,
  ended: false,
  workspace: 0,
  accessToken: () => Promise.resolve(null),
  sessionEnded: () => {},
  signIn: unavailable,
  signUp: unavailable,
  signOut: () => Promise.resolve(),
  requestPasswordReset: unavailable,
  setNewPassword: unavailable,
}

export const AuthContext = createContext<Auth>(NO_AUTH)

export function useAuth(): Auth {
  return useContext(AuthContext)
}
