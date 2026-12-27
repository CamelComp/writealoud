import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { signedIn } from '../../test/auth'
import { FakeWebSocket } from '../../test/FakeWebSocket'
import type { PcmChunk } from './audio/pcm-worklet'
import type { ReadyMessage } from './protocol'
import { useDictation, type DictationResult } from './useDictation'

// The microphone needs an AudioWorklet, which jsdom does not have: the test feeds chunks itself.
const mic = vi.hoisted(() => ({
  onChunk: null as ((chunk: PcmChunk) => void) | null,
  stop: null as (() => Promise<void>) | null,
  start: null as unknown as import('vitest').Mock,
}))
vi.mock('./audio/microphone', () => ({
  startMicrophone: (...args: unknown[]) => mic.start(...args),
}))

const READY: ReadyMessage = {
  type: 'ready',
  session_id: 's1',
  segment_position: null,
  asr: 'fake',
  asr_model: 'fake-asr',
  llm: 'fake',
  llm_model: 'fake-llm',
  max_duration_s: 600,
}

function chunk(byte: number, level = 0.1): PcmChunk {
  return { pcm: new Uint8Array([byte, byte]).buffer, level }
}

beforeEach(() => {
  FakeWebSocket.instances = []
  vi.stubGlobal('WebSocket', FakeWebSocket)
  localStorage.clear()
  mic.stop = vi.fn(async () => {})
  mic.start = vi.fn(async (onChunk: (c: PcmChunk) => void) => {
    mic.onChunk = onChunk
    return mic.stop
  })
})

async function startSession(level: 1 | 2 | 3 = 2, onFinish = vi.fn()) {
  const hook = renderHook(() => useDictation(onFinish))
  await act(() => hook.result.current.start(level, { style: 'email', llm: 'fake' }))
  return { hook, onFinish, socket: FakeWebSocket.latest() }
}

describe('useDictation', () => {
  it('opens the socket and sends start first', async () => {
    const { hook, socket } = await startSession(3)
    expect(socket.url).toBe('ws://localhost:8000/ws/dictation')
    expect(socket.binaryType).toBe('arraybuffer')
    expect(hook.result.current.status).toBe('connecting')

    await act(async () => socket.open())
    expect(socket.sent).toEqual([
      {
        type: 'start',
        protocol: 1,
        token: null,
        document_id: null,
        segment_id: expect.any(String) as string,
        language: 'auto',
        fallback_language: 'en',
        level: 3,
        style: 'email',
        asr: null,
        llm: 'fake',
        audio: { encoding: 'pcm_s16le', sample_rate: 16000, channels: 1 },
      },
    ])
  })

  it('buffers audio captured before ready, then streams it in order', async () => {
    const { hook, socket } = await startSession()
    await act(async () => socket.open())
    act(() => mic.onChunk?.(chunk(1)))
    act(() => mic.onChunk?.(chunk(2, 0.4)))
    expect(socket.audio()).toHaveLength(0)
    expect(hook.result.current.level).toBe(0.4)

    act(() => socket.receive(READY))
    expect(hook.result.current.status).toBe('recording')
    expect(hook.result.current.asrModel).toBe('fake-asr')
    expect(hook.result.current.llmModel).toBe('fake-llm')
    act(() => mic.onChunk?.(chunk(3)))
    expect(socket.audio().map((b) => new Uint8Array(b)[0])).toEqual([1, 2, 3])
  })

  it('replaces partials, appends finals and keeps the newest edit', async () => {
    const { hook, socket } = await startSession()
    await act(async () => socket.open())
    act(() => socket.receive(READY))
    act(() => socket.receive({ type: 'transcript.partial', text: 'so I' }))
    act(() => socket.receive({ type: 'transcript.partial', text: 'so I think' }))
    expect(hook.result.current.partial).toBe('so I think')

    act(() =>
      socket.receive({
        type: 'transcript.final',
        index: 0,
        text: 'so I think',
        language: 'en',
        start_ms: 0,
        end_ms: 900,
      }),
    )
    expect(hook.result.current.finals).toEqual(['so I think'])
    expect(hook.result.current.partial).toBe('')

    const edit = {
      type: 'edit' as const,
      through_index: 0,
      is_final: false,
      model: 'fake',
      prompt_version: 'en/level-2.fake',
      latency_ms: 3,
    }
    act(() => socket.receive({ ...edit, revision: 2, text: 'So I think.' }))
    // A late answer to an older request does not replace a newer one.
    act(() => socket.receive({ ...edit, revision: 1, text: 'stale' }))
    expect(hook.result.current.edit?.text).toBe('So I think.')
  })

  it('stops: releases the microphone, sends stop and hands over the result on done', async () => {
    const { hook, socket, onFinish } = await startSession(1)
    await act(async () => socket.open())
    act(() => socket.receive(READY))
    act(() =>
      socket.receive({
        type: 'transcript.final',
        index: 0,
        text: 'first line',
        language: 'en',
        start_ms: 0,
        end_ms: 1,
      }),
    )
    act(() =>
      socket.receive({
        type: 'transcript.final',
        index: 1,
        text: 'second line',
        language: 'en',
        start_ms: 1,
        end_ms: 2,
      }),
    )
    act(() =>
      socket.receive({
        type: 'edit',
        revision: 1,
        text: 'First line. Second line.',
        through_index: 1,
        is_final: true,
        model: 'fake',
        prompt_version: 'v',
        latency_ms: 1,
      }),
    )

    act(() => hook.result.current.stop())
    expect(mic.stop).toHaveBeenCalledOnce()
    expect(socket.messages('stop')).toHaveLength(1)
    expect(hook.result.current.status).toBe('finishing')

    // A scratch session answers with empty texts: what streamed in is used instead.
    act(() =>
      socket.receive({
        type: 'done',
        cancelled: false,
        segment_position: null,
        raw_transcript: '',
        ai_text: '',
        speech_duration_ms: 2000,
      }),
    )
    expect(onFinish).toHaveBeenCalledExactlyOnceWith({
      segmentId: socket.messages('start')[0].segment_id as string,
      savedRevision: null,
      rawTranscript: 'first line second line',
      finals: ['first line', 'second line'],
      aiText: 'First line. Second line.',
      level: 1,
      language: 'en',
      partial: false,
    } satisfies DictationResult)
    expect(hook.result.current.status).toBe('idle')

    // The server closes after done: that is not a lost connection.
    act(() => socket.close())
    expect(hook.result.current.error).toBeNull()
    expect(onFinish).toHaveBeenCalledOnce()
  })

  it('takes the AI text and the revision from done, and keeps the finals as they came', async () => {
    const { socket, onFinish } = await startSession()
    await act(async () => socket.open())
    act(() => socket.receive(READY))
    act(() =>
      socket.receive({
        type: 'transcript.final',
        index: 0,
        text: 'a',
        language: 'en',
        start_ms: 0,
        end_ms: 1,
      }),
    )
    act(() =>
      socket.receive({
        type: 'done',
        cancelled: false,
        segment_position: 0,
        raw_transcript: 'raw from server',
        ai_text: 'AI from server.',
        speech_duration_ms: 1,
        document_revision: 4,
      }),
    )
    expect(onFinish).toHaveBeenCalledWith(
      expect.objectContaining({
        rawTranscript: 'a',
        finals: ['a'],
        aiText: 'AI from server.',
        savedRevision: 4,
      }),
    )
  })

  it('follows the detected language, and starts the next recording from it', async () => {
    const { hook, socket, onFinish } = await startSession()
    await act(async () => socket.open())
    act(() => socket.receive(READY))
    const final = (index: number, text: string, language: 'en' | 'fr') =>
      act(() =>
        socket.receive({
          type: 'transcript.final',
          index,
          text,
          language,
          start_ms: 0,
          end_ms: 1,
        }),
      )
    final(0, 'ok', 'en')
    expect(hook.result.current.language).toBe('en')
    final(1, 'je voudrais parler', 'fr')
    expect(hook.result.current.language).toBe('fr')
    act(() => socket.close())
    expect(onFinish).toHaveBeenCalledWith(expect.objectContaining({ language: 'fr' }))

    await act(() => hook.result.current.start(2))
    await act(async () => FakeWebSocket.latest().open())
    expect(FakeWebSocket.latest().messages('start')[0]).toMatchObject({
      language: 'auto',
      fallback_language: 'fr',
    })
  })

  it('reports nothing for a cancelled or silent session', async () => {
    const { hook, socket, onFinish } = await startSession()
    await act(async () => socket.open())
    act(() => socket.receive(READY))
    act(() => hook.result.current.cancel())
    expect(socket.messages('cancel')).toHaveLength(1)
    act(() =>
      socket.receive({
        type: 'done',
        cancelled: true,
        segment_position: null,
        raw_transcript: '',
        ai_text: '',
        speech_duration_ms: 0,
      }),
    )
    expect(onFinish).not.toHaveBeenCalled()
    expect(hook.result.current.status).toBe('idle')
  })

  it('keeps what was said when the connection drops', async () => {
    const { hook, socket, onFinish } = await startSession()
    await act(async () => socket.open())
    act(() => socket.receive(READY))
    act(() =>
      socket.receive({
        type: 'transcript.final',
        index: 0,
        text: 'kept',
        language: 'en',
        start_ms: 0,
        end_ms: 1,
      }),
    )
    act(() => socket.receive({ type: 'transcript.partial', text: 'half a' }))
    act(() => socket.close())

    expect(onFinish).toHaveBeenCalledExactlyOnceWith({
      segmentId: socket.messages('start')[0].segment_id as string,
      savedRevision: null,
      rawTranscript: 'kept half a',
      finals: ['kept', 'half a'],
      aiText: '',
      level: 2,
      language: 'en',
      partial: true,
    })
    expect(hook.result.current.error).toBe('connection_lost')
    expect(hook.result.current.status).toBe('idle')
    expect(mic.stop).toHaveBeenCalled()
  })

  it('shows server errors and frees the microphone on a fatal one', async () => {
    const { hook, socket } = await startSession()
    await act(async () => socket.open())
    act(() => socket.receive(READY))
    act(() =>
      socket.receive({ type: 'error', code: 'llm_unavailable', message: 'x', fatal: false }),
    )
    expect(hook.result.current.error).toBe('llm_unavailable')
    expect(mic.stop).not.toHaveBeenCalled()

    act(() => socket.receive({ type: 'error', code: 'unauthorized', message: 'x', fatal: true }))
    expect(hook.result.current.error).toBe('unauthorized')
    expect(mic.stop).toHaveBeenCalledOnce()
  })

  it.each([
    ['NotAllowedError', 'mic_blocked'],
    ['NotFoundError', 'mic_missing'],
    ['AbortError', 'mic_failed'],
  ])('turns a microphone %s into %s', async (name, code) => {
    mic.start.mockRejectedValueOnce(new DOMException('no', name))
    const { hook, socket } = await startSession()
    expect(hook.result.current.error).toBe(code)
    expect(hook.result.current.status).toBe('idle')
    expect(socket.readyState).toBe(FakeWebSocket.CLOSED)
  })

  it('sends the document once it has been created, and leaves save_failed to the screen', async () => {
    const { wrapper } = signedIn()
    const hook = renderHook(() => useDictation(), { wrapper })
    let created: (id: string) => void = () => {}
    const document = new Promise<string>((resolve) => (created = resolve))
    await act(() => hook.result.current.start(2, {}, { document, segmentId: 'seg' }))
    const socket = FakeWebSocket.latest()
    await act(async () => socket.open())
    expect(hook.result.current.status).toBe('connecting')
    expect(socket.sent).toEqual([])
    await act(async () => created('doc'))
    expect(socket.messages('start')[0]).toMatchObject({
      token: 'token-1',
      document_id: 'doc',
      segment_id: 'seg',
    })

    act(() => socket.receive(READY))
    act(() => socket.receive({ type: 'error', code: 'save_failed', message: 'x', fatal: false }))
    expect(hook.result.current.error).toBeNull()
  })

  it('tells the screen when the document is gone', async () => {
    const onGone = vi.fn()
    const hook = renderHook(() => useDictation(vi.fn(), onGone))
    await act(() => hook.result.current.start(2))
    const socket = FakeWebSocket.latest()
    await act(async () => socket.open())
    act(() => socket.receive({ type: 'error', code: 'forbidden', message: 'x', fatal: true }))
    act(() => socket.close())
    expect(onGone).toHaveBeenCalledOnce()
    expect(hook.result.current.error).toBeNull()
  })

  it('opens one session at a time', async () => {
    const { hook } = await startSession()
    await act(() => hook.result.current.start(2))
    expect(FakeWebSocket.instances).toHaveLength(1)
  })

  it('drops the connection and the microphone when the screen goes away', async () => {
    const { hook, socket } = await startSession()
    await act(async () => socket.open())
    hook.unmount()
    expect(socket.readyState).toBe(FakeWebSocket.CLOSED)
    expect(mic.stop).toHaveBeenCalled()
  })
})
