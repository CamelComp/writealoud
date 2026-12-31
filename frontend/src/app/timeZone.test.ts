import { afterEach, describe, expect, it, vi } from 'vitest'
import { addDays, isDay, setTimeZone, startOf, timeZone, today } from './timeZone'

afterEach(() => {
  setTimeZone('America/Toronto')
  vi.useRealTimers()
})

describe('the time zone', () => {
  it('is that of Canada until another is chosen, which is kept', () => {
    expect(timeZone()).toBe('America/Toronto')
    setTimeZone('America/Sao_Paulo')
    expect(timeZone()).toBe('America/Sao_Paulo')
    expect(localStorage.getItem('writealoud.timeZone')).toBe('America/Sao_Paulo')
  })

  it('says when a day starts, also around a change of clocks', () => {
    // The clocks go back on November 1 and forward on March 8, both at 2 in the morning.
    expect(startOf('2026-11-01').toISOString()).toBe('2026-11-01T04:00:00.000Z')
    expect(startOf('2026-11-02').toISOString()).toBe('2026-11-02T05:00:00.000Z')
    expect(startOf('2026-03-08').toISOString()).toBe('2026-03-08T05:00:00.000Z')
    expect(startOf('2026-03-09').toISOString()).toBe('2026-03-09T04:00:00.000Z')
    setTimeZone('America/Sao_Paulo')
    expect(startOf('2026-11-01').toISOString()).toBe('2026-11-01T03:00:00.000Z')
  })

  it('knows what day it is there', () => {
    vi.useFakeTimers({ now: new Date('2026-12-31T04:30:00Z') })
    expect(today()).toBe('2026-12-30')
    setTimeZone('America/Sao_Paulo')
    expect(today()).toBe('2026-12-31')
  })

  it('counts days', () => {
    expect(addDays('2026-02-27', 2)).toBe('2026-03-01')
    expect(addDays('2026-11-01', -1)).toBe('2026-10-31')
    expect(isDay('2026-11-01')).toBe(true)
    expect(isDay('2026-13-99')).toBe(false)
  })
})
