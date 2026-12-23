import { renderHook } from '@testing-library/react'
import { createElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext, NO_AUTH, type Auth } from '../auth/useAuth'

const DOC = '0b6f1f9e-58a4-4c3e-9a51-2a4b8e0e3d11'
const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.useFakeTimers()
  vi.resetModules()
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockReset().mockResolvedValue(new Response('{}'))
})
afterEach(() => vi.useRealTimers())

async function tracker(auth: Partial<Auth>, documentId: string | null = null) {
  // Fresh module state, on the same React context.
  vi.doMock('../auth/useAuth', () => ({ useAuth: () => ({ ...NO_AUTH, ...auth }) }))
  const { useTrack, flush } = await import('./track')
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(AuthContext.Provider, { value: NO_AUTH }, children)
  return { track: renderHook(() => useTrack(documentId), { wrapper }).result.current, flush }
}

const signedIn = (token = 'ana'): Partial<Auth> => ({
  status: 'signedIn',
  accessToken: () => Promise.resolve(token),
})
const sent = (call = 0) => JSON.parse(fetchMock.mock.calls[call][1]?.body as string) as object

describe('usage events', () => {
  it('go out together, a little later, each with its age', async () => {
    const { track } = await tracker(signedIn(), DOC)
    track('level_viewed', { level: 2 })
    await vi.advanceTimersByTimeAsync(2_000)
    track('clear', {})
    expect(fetchMock).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(3_000)
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(sent()).toEqual({
      events: [
        { type: 'level_viewed', payload: { level: 2 }, document_id: DOC, age_ms: 5_000 },
        { type: 'clear', payload: {}, document_id: DOC, age_ms: 3_000 },
      ],
    })
  })

  it('are not recorded for a guest', async () => {
    const { track } = await tracker({ status: 'guest' })
    track('clear', {})
    await vi.advanceTimersByTimeAsync(10_000)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('go out when the page closes', async () => {
    const { track } = await tracker(signedIn())
    track('clear', {})
    await vi.advanceTimersByTimeAsync(0)
    window.dispatchEvent(new Event('pagehide'))
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(fetchMock.mock.calls[0][1]?.keepalive).toBe(true)
  })

  it('stop when the server keeps none, and a failure is ignored', async () => {
    fetchMock.mockRejectedValueOnce(new Error('offline'))
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 404 }))
    const { track } = await tracker(signedIn())
    for (let i = 0; i < 3; i++) {
      track('clear', {})
      await vi.advanceTimersByTimeAsync(6_000)
    }
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
