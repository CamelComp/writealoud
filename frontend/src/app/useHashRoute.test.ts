import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { useHashRoute } from './useHashRoute'

function goTo(hash: string) {
  window.location.hash = hash
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}

describe('useHashRoute', () => {
  afterEach(() => {
    window.location.hash = ''
  })

  it('opens Write by default and for unknown hashes', () => {
    const { result } = renderHook(() => useHashRoute())
    expect(result.current).toBe('write')
    act(() => goTo('#/nowhere'))
    expect(result.current).toBe('write')
  })

  it('follows hash changes, with or without the slash', () => {
    const { result } = renderHook(() => useHashRoute())
    act(() => goTo('#settings'))
    expect(result.current).toBe('settings')
    act(() => goTo('#/write'))
    expect(result.current).toBe('write')
    act(() => goTo('#/settings'))
    expect(result.current).toBe('settings')
  })
})
