import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { signedIn } from '../../test/auth'
import { FakeWebSocket } from '../../test/FakeWebSocket'
import { useDictation } from '../dictation/useDictation'
import { useVersionFill } from '../write/useVersionFill'

vi.mock('../dictation/audio/microphone', () => ({ startMicrophone: async () => async () => {} }))

describe('requests of a signed-in person', () => {
  it('dictation sends the token, and a refused one ends the session', async () => {
    vi.stubGlobal('WebSocket', FakeWebSocket)
    const { wrapper, sessionEnded } = signedIn()
    const hook = renderHook(() => useDictation(), { wrapper })
    await act(() => hook.result.current.start(2))
    const socket = FakeWebSocket.latest()
    await act(async () => socket.open())
    expect(socket.sent[0]).toMatchObject({ type: 'start', token: 'token-1' })

    act(() => socket.receive({ type: 'error', code: 'unauthorized', message: '', fatal: true }))
    expect(sessionEnded).toHaveBeenCalledOnce()
    expect(hook.result.current.error).toBe('unauthorized')
  })

  it('POST /edit sends the token, and a refused one ends the session', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response('{}', { status: 401 }))
    vi.stubGlobal('fetch', fetchMock)
    const { wrapper, sessionEnded } = signedIn()
    const segments = [
      {
        id: 's1',
        level: 2 as const,
        language: 'en' as const,
        rawTranscript: 'hi',
        finals: ['hi'],
        versions: {},
        incomplete: false,
      },
    ]
    const levels = [1 as const]
    const onText = vi.fn()
    const hook = renderHook(() => useVersionFill({ segments, levels, llm: null, onText }), {
      wrapper,
    })
    await waitFor(() => expect(hook.result.current.failed).toBe(true))
    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({ Authorization: 'Bearer token-1' })
    expect(sessionEnded).toHaveBeenCalledOnce()
  })
})
