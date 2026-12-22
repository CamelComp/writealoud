import type { ReactNode } from 'react'
import { vi } from 'vitest'
import { AuthContext, NO_AUTH } from '../features/auth/useAuth'

/** A signed-in person for hooks under test, with the token their requests should carry. */
export function signedIn(token = 'token-1') {
  const sessionEnded = vi.fn()
  const auth = {
    ...NO_AUTH,
    status: 'signedIn' as const,
    user: { id: 'u1', email: 'ana@example.com' },
    accessToken: () => Promise.resolve(token),
    sessionEnded,
  }
  const wrapper = ({ children }: { children: ReactNode }) => (
    <AuthContext value={auth}>{children}</AuthContext>
  )
  return { wrapper, sessionEnded }
}
