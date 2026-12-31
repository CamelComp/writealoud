import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  acceptPracticeLink,
  cancelPracticeInvite,
  changePracticeRole,
  checkPracticeLink,
  isPracticeLink,
  practiceInvite,
  practiceTeam,
  restartPractice,
} from './practice'

const names = () => practiceTeam().members.map(({ name }) => name)
const invite = () => practiceInvite({ name: 'Somebody', role: 'admin', days: 7 })

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 30, 12) })
  localStorage.clear()
  restartPractice()
})
afterEach(() => vi.useRealTimers())

describe('the example team', () => {
  it('takes in whoever follows an invitation, once', () => {
    const { secret } = invite()
    expect(isPracticeLink(secret)).toBe(true)
    // The address of an invitation only takes these characters.
    expect(secret).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(checkPracticeLink(secret)).toMatchObject({ name: 'Somebody', role: 'admin' })
    acceptPracticeLink(secret)
    expect(names()).toContain('Somebody')
    expect(practiceTeam().invites.map(({ name }) => name)).not.toContain('Somebody')
    expect(() => acceptPracticeLink(secret)).toThrow('invite_used')
  })

  it('refuses a cancelled, an expired and an unknown invitation', () => {
    const cancelled = invite()
    cancelPracticeInvite(cancelled.id)
    expect(() => checkPracticeLink(cancelled.secret)).toThrow('invite_cancelled')
    expect(() => checkPracticeLink('example-late')).toThrow('invite_expired')
    expect(() => checkPracticeLink('example-nothing')).toThrow('invite_unknown')
  })

  it('changes roles and removes people, but always leaves someone to manage', () => {
    changePracticeRole('first', 'admin')
    expect(practiceTeam().members.find(({ id }) => id === 'first')?.role).toBe('admin')
    // An administrator who leaves takes their open invitations with them.
    changePracticeRole('admin', null)
    expect(names()).not.toContain('Marie Tremblay')
    expect(practiceTeam().invites.map(({ id }) => id)).toEqual(['late'])
    expect(() => changePracticeRole('you', 'admin')).toThrow('role_set_by_hand')
    changePracticeRole('first', 'researcher')
    expect(() => changePracticeRole('you', null)).toThrow('last_admin')
    changePracticeRole('first', 'admin')
    changePracticeRole('you', null)
    expect(names()).not.toContain('Alex Martin')
  })

  it('lasts the day and starts again on the next', () => {
    changePracticeRole('second', null)
    vi.setSystemTime(new Date(2026, 11, 30, 23, 59))
    expect(names()).not.toContain('Sofia Almeida')
    vi.setSystemTime(new Date(2026, 11, 31, 0, 1))
    expect(names()).toContain('Sofia Almeida')
  })
})
