import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from './AuthProvider'
import { useAuth } from './useAuth'

type Listener = (event: string, session: { user: { id: string; email: string } } | null) => void

const supabase = vi.hoisted(() => ({
  listener: null as Listener | null,
  signOut: null as unknown as import('vitest').Mock,
}))
vi.mock('./client', () => ({
  linkFailed: false,
  siteUrl: () => 'http://site/',
  authClient: {
    onAuthStateChange: (listener: Listener) => {
      supabase.listener = listener
      return { data: { subscription: { unsubscribe: () => {} } } }
    },
    signOut: (...args: unknown[]) => supabase.signOut(...args),
    getSession: async () => ({ data: { session: { access_token: 'token-1' } } }),
  },
}))

const session = (id: string) => ({ user: { id, email: `${id}@example.com` } })
const emit: Listener = (event, value) => act(() => supabase.listener?.(event, value))

beforeEach(() => {
  window.location.hash = ''
  supabase.signOut = vi.fn(async () => supabase.listener?.('SIGNED_OUT', null))
})

function render() {
  return renderHook(() => useAuth(), { wrapper: AuthProvider }).result
}

describe('AuthProvider', () => {
  it('starts as a guest, without waiting for Supabase', () => {
    const auth = render()
    expect(auth.current).toMatchObject({ status: 'guest', user: null, ended: false })
    expect(auth.current.restoring).toBe(true)
    emit('INITIAL_SESSION', null)
    expect(auth.current).toMatchObject({ status: 'guest', restoring: false })
  })

  it("keeps a guest's text when they sign in", async () => {
    const auth = render()
    emit('SIGNED_IN', session('ana'))
    expect(auth.current).toMatchObject({ status: 'signedIn', workspace: 0 })
    expect(auth.current.user?.email).toBe('ana@example.com')
    expect(await auth.current.accessToken()).toBe('token-1')
  })

  it('clears the workspace on signing out, on this device only', async () => {
    const auth = render()
    emit('SIGNED_IN', session('ana'))
    await act(() => auth.current.signOut())
    expect(supabase.signOut).toHaveBeenCalledWith({ scope: 'local' })
    expect(auth.current).toMatchObject({ status: 'guest', ended: false, workspace: 1 })
  })

  it('keeps the text when the session ends on its own, for the same person only', () => {
    const auth = render()
    emit('SIGNED_IN', session('ana'))
    act(() => auth.current.sessionEnded())
    expect(auth.current).toMatchObject({ status: 'guest', ended: true, workspace: 0 })

    emit('SIGNED_IN', session('ana'))
    expect(auth.current).toMatchObject({ ended: false, workspace: 0 })

    emit('SIGNED_OUT', null)
    emit('SIGNED_IN', session('ben'))
    expect(auth.current).toMatchObject({ ended: false, workspace: 1 })
  })

  it('opens the new password screen from the e-mail link', () => {
    render()
    emit('PASSWORD_RECOVERY', session('ana'))
    expect(window.location.hash).toBe('#/new-password')
  })
})
