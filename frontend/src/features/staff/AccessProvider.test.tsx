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
    sessionStorage.clear()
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

  it('shows the site as a profile below, and keeps who the person is', async () => {
    auth = as('alba')
    answers({
      ...ADMIN,
      views: [
        { role: 'researcher', permissions: ['choose_providers'] },
        { role: 'participant', permissions: [] },
      ],
    })
    const { result, unmount } = access()
    await waitFor(() => expect(result.current.views).toEqual(['researcher', 'participant']))
    act(() => result.current.setView('researcher'))
    expect(result.current).toMatchObject({ role: 'researcher', staff: true })
    expect(result.current.can('manage_team')).toBe(false)
    expect(result.current.own.role).toBe('admin')
    expect(result.current.own.can('manage_team')).toBe(true)

    act(() => result.current.setView('participant'))
    expect(result.current).toMatchObject({ role: 'participant', staff: false })
    unmount()

    // Kept after a reload, not after signing out and in again.
    const again = access()
    await waitFor(() => expect(again.result.current.own.role).toBe('admin'))
    expect(again.result.current.role).toBe('participant')
    auth = { ...NO_AUTH, status: 'guest' }
    again.rerender()
    auth = as('alba')
    again.rerender()
    await waitFor(() => expect(again.result.current.role).toBe('admin'))
  })

  it('never shows a profile the server did not offer', async () => {
    auth = as('ana')
    sessionStorage.setItem('writealoud.view', '{"who":"ana","role":"admin"}')
    answers({ ...PARTICIPANT, views: [] })
    const { result } = access()
    await waitFor(() => expect(result.current.role).toBe('participant'))
    expect(result.current.staff).toBe(false)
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
