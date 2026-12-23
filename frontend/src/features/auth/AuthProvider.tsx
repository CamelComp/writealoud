import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { goTo } from '../../app/useHashRoute'
import { authClient, linkFailed, siteUrl } from './client'
import { toProblem } from './problems'
import { AuthContext, NO_AUTH, type Auth, type AuthResult, type AuthUser } from './useAuth'

// Signing in is optional: the app opens at once for a guest, and never waits for Supabase.

type Client = NonNullable<typeof authClient>

export function AuthProvider({ children }: { children: ReactNode }) {
  if (!authClient) return <AuthContext value={NO_AUTH}>{children}</AuthContext>
  return <SupabaseAuth client={authClient}>{children}</SupabaseAuth>
}

function SupabaseAuth({ client, children }: { client: Client; children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [restoring, setRestoring] = useState(true)
  const [ended, setEnded] = useState(false)
  const [workspace, setWorkspace] = useState(0)
  /** Whose text may be on screen: kept when a session ends on its own. */
  const owner = useRef<string | null>(null)
  const signingOut = useRef(false)

  useEffect(() => {
    if (linkFailed) goTo('sign-in')
    const { data } = client.onAuthStateChange((event, session) => {
      // The link in a "forgot password" e-mail signs the person in to choose a new one.
      if (event === 'PASSWORD_RECOVERY') goTo('new-password')
      setRestoring(false)
      if (session) {
        const { id, email = '' } = session.user
        if (owner.current && owner.current !== id) setWorkspace((n) => n + 1)
        owner.current = id
        setEnded(false)
        // Token renewals repeat the same person: keep the object, so nothing renders again.
        setUser((u) => (u?.id === id && u.email === email ? u : { id, email }))
      } else {
        if (event === 'SIGNED_OUT' && owner.current && !signingOut.current) setEnded(true)
        setUser(null)
      }
    })
    return () => data.subscription.unsubscribe()
  }, [client])

  const actions = useMemo(() => {
    const result = (error: Parameters<typeof toProblem>[0] | null): AuthResult => ({
      problem: error ? toProblem(error) : null,
    })
    return {
      accessToken: async () => (await client.getSession()).data.session?.access_token ?? null,
      sessionEnded: () => void client.signOut({ scope: 'local' }),
      signIn: async (email, password) =>
        result((await client.signInWithPassword({ email, password })).error),
      signUp: async (email, password) => {
        const { data, error } = await client.signUp({
          email,
          password,
          options: { emailRedirectTo: siteUrl() },
        })
        if (error) return result(error)
        // No session yet = the address has to be confirmed first.
        return { problem: null, confirmEmail: !data.session }
      },
      signOut: async () => {
        signingOut.current = true
        try {
          await client.signOut({ scope: 'local' })
        } finally {
          signingOut.current = false
          owner.current = null
          setEnded(false)
          setWorkspace((n) => n + 1)
        }
      },
      requestPasswordReset: async (email) =>
        result((await client.resetPasswordForEmail(email, { redirectTo: siteUrl() })).error),
      setNewPassword: async (password) => result((await client.updateUser({ password })).error),
    } satisfies Partial<Auth>
  }, [client])

  const value = useMemo<Auth>(
    () => ({
      ...actions,
      status: user ? 'signedIn' : 'guest',
      user,
      restoring,
      ended,
      workspace,
    }),
    [actions, user, restoring, ended, workspace],
  )
  return <AuthContext value={value}>{children}</AuthContext>
}
