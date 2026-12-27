import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext, NO_AUTH, type Auth } from '../auth/useAuth'
import { AccessContext, type Access } from './access'
import { useStaffHome, WAIT_MS } from './useStaffHome'
import { saveView } from './view'

const person = (id: string): Partial<Auth> => ({ status: 'signedIn', user: { id, email: 'a@b.c' } })
const RESTORING: Partial<Auth> = { status: 'guest', restoring: true }
const WAITING: Partial<Access> = { pending: true }
const FAILED: Partial<Access> = { pending: false }
const TEAM: Partial<Access> = { role: 'researcher', staff: true }
const PARTICIPANT: Partial<Access> = { role: 'participant' }

function render(auth: Partial<Auth>, access: Partial<Access>) {
  const own = { role: access.role ?? null, can: () => false }
  const wrapper = ({ children }: { children: ReactNode }) => (
    <AuthContext value={{ ...NO_AUTH, ...auth }}>
      <AccessContext
        value={{
          pending: false,
          role: null,
          staff: false,
          can: () => false,
          own,
          views: [],
          setView: () => {},
          refresh: () => {},
          ...access,
        }}
      >
        {children}
      </AccessContext>
    </AuthContext>
  )
  return renderHook(() => useStaffHome(), { wrapper })
}
const home = (...args: Parameters<typeof render>) => render(...args).result.current

describe('useStaffHome', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })

  it('is the staff area for the team only', () => {
    expect(home(person('u1'), TEAM)).toBe(true)
    expect(home(person('u2'), PARTICIPANT)).toBe(false)
    expect(home({ status: 'guest' }, FAILED)).toBe(false)
  })

  it('makes someone unknown wait for the answer, but not a guest', () => {
    expect(home(person('u1'), WAITING)).toBe(true)
    expect(home(RESTORING, WAITING)).toBe(false)
    expect(home({ status: 'guest' }, WAITING)).toBe(false)
  })

  it('stops waiting for a slow server', () => {
    vi.useFakeTimers()
    const { result } = render(person('u1'), WAITING)
    expect(result.current).toBe(true)
    act(() => vi.advanceTimersByTime(WAIT_MS))
    expect(result.current).toBe(false)
    vi.useRealTimers()
  })

  it('knows the last person before the server answers', () => {
    home(person('u1'), TEAM)
    expect(home(RESTORING, WAITING)).toBe(true)
    expect(home(person('u1'), WAITING)).toBe(true)
    home(person('u2'), PARTICIPANT)
    expect(home(RESTORING, WAITING)).toBe(false)
    expect(home(person('u2'), WAITING)).toBe(false)
  })

  it('does not wait for it in the view of a user', () => {
    home(person('u1'), TEAM)
    saveView({ who: 'u1', role: 'participant' })
    expect(home(RESTORING, WAITING)).toBe(false)
    saveView({ who: 'u1', role: 'researcher' })
    expect(home(RESTORING, WAITING)).toBe(true)
  })

  it('forgets who left the team, but not when the server fails', () => {
    home(person('u1'), TEAM)
    expect(home(person('u1'), FAILED)).toBe(false)
    expect(home(person('u1'), WAITING)).toBe(true)
    home(person('u1'), PARTICIPANT)
    expect(home(person('u1'), WAITING)).toBe(false)
  })
})
