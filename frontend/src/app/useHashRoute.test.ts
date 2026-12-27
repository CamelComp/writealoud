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

  it('opens the home page by default and for unknown hashes', () => {
    const { result } = renderHook(() => useHashRoute())
    expect(result.current).toEqual({ route: 'home', documentId: null })
    act(() => goTo('#/nowhere'))
    expect(result.current).toEqual({ route: 'home', documentId: null })
  })

  it('follows hash changes, with or without the slash', () => {
    const { result } = renderHook(() => useHashRoute())
    act(() => goTo('#documents'))
    expect(result.current).toEqual({ route: 'documents', documentId: null })
    act(() => goTo('#/write'))
    expect(result.current).toEqual({ route: 'write', documentId: null })
    act(() => goTo('#/documents'))
    expect(result.current).toEqual({ route: 'documents', documentId: null })
  })

  it('reads the document from #/write/<id>', () => {
    const id = '0b6f1f9e-58a4-4c3e-9a51-2a4b8e0e3d11'
    const { result } = renderHook(() => useHashRoute())
    act(() => goTo(`#/write/${id.toUpperCase()}`))
    expect(result.current).toEqual({ route: 'write', documentId: id })
    act(() => goTo('#/write/not-an-id'))
    expect(result.current).toEqual({ route: 'write', documentId: null })
  })

  it('hands the rest of a staff address to the staff area', () => {
    const { result } = renderHook(() => useHashRoute())
    act(() => goTo('#/staff'))
    expect(result.current).toEqual({ route: 'staff', documentId: null, staffPath: '' })
    act(() => goTo('#/staff/documents/abc?from=2026-12-01'))
    expect(result.current.staffPath).toBe('documents/abc?from=2026-12-01')
    act(() => goTo('#/staff?from=2026-12-01'))
    expect(result.current.staffPath).toBe('?from=2026-12-01')
    act(() => goTo('#/staffroom'))
    expect(result.current).toEqual({ route: 'home', documentId: null })
  })
})
