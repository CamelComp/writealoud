import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext, NO_AUTH, type Auth } from '../auth/useAuth'
import { AccessProvider } from './AccessProvider'
import { useAccess, type Me } from './access'

const ADMIN: Me = {
  signed_in: true,
  accounts: true,
  role: 'admin',
  permissions: ['choose_providers', 'manage_team'],
}
const PARTICIPANT: Me = { ...ADMIN, role: 'participant', permissions: [] }

const fetchMock = vi.fn<typeof fetch>()
const answers = (me: Me) => fetchMock.mockImplementation(async () => Response.json(me))

let auth: Auth
const as = (name: string): Auth => ({
  ...NO_AUTH,
  status: 'signedIn',
  user: { id: name, email: `${name}@example.com` },
  accessToken: () => Promise.resolve(`token-${name}`),
})
const access = () =>
  renderHook(() => useAccess(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <AuthContext value={auth}>
        <AccessProvider>{children}</AccessProvider>
      </AuthContext>
    ),
  })

describe('AccessProvider', () => {
  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })

  it('treats the person as a participant until the answer comes', async () => {
    auth = as('alba')
    answers(ADMIN)
    const { result } = access()
    expect(result.current).toMatchObject({ pending: true, staff: false, role: null })
    expect(result.current.can('choose_providers')).toBe(false)
    await waitFor(() => expect(result.current.staff).toBe(true))
    expect(result.current.can('manage_team')).toBe(true)
    expect(result.current.can('view_costs')).toBe(false)
    const [, init] = fetchMock.mock.calls[0]
    expect(init?.headers).toEqual({ Authorization: 'Bearer token-alba' })
  })

  it('counts a developer as the team, and a role it does not know yet too', async () => {
    for (const role of ['developer', 'made-up'] as Me['role'][]) {
      auth = as(String(role))
      answers({ ...ADMIN, role })
      const { result } = access()
      await waitFor(() => expect(result.current.role).toBe(role))
      expect(result.current.staff).toBe(true)
    }
  })

  it('stays a participant when the server fails, and tries again', async () => {
    vi.useFakeTimers()
    auth = as('alba')
    fetchMock.mockRejectedValueOnce(new TypeError('offline'))
    const { result } = access()
    await act(() => vi.advanceTimersByTimeAsync(0))
    expect(result.current).toMatchObject({ pending: false, staff: false })
    answers(ADMIN)
    await act(() => vi.advanceTimersByTimeAsync(3_000))
    expect(result.current.staff).toBe(true)
    vi.useRealTimers()
  })

  it("never uses one person's answer for another", async () => {
    auth = as('alba')
    answers(ADMIN)
    const { result, rerender } = access()
    await waitFor(() => expect(result.current.staff).toBe(true))
    answers(PARTICIPANT)
    auth = as('ana')
    rerender()
    expect(result.current.staff).toBe(false)
    await waitFor(() => expect(result.current.role).toBe('participant'))
  })

  it('without sign-in anyone may choose the services, even if the server does not answer', async () => {
    auth = NO_AUTH
    fetchMock.mockRejectedValue(new TypeError('offline'))
    const { result } = access()
    expect(result.current.can('choose_providers')).toBe(true)
    await waitFor(() => expect(result.current.pending).toBe(false))
    expect(result.current.can('choose_providers')).toBe(true)
    expect(result.current.staff).toBe(false)
  })
})
