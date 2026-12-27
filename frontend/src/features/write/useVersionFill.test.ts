import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Level } from '../dictation/protocol'
import type { Segment } from './useDocumentDraft'
import { useVersionFill } from './useVersionFill'

const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockReset()
})

function answer(text: string, status = 200) {
  return new Response(JSON.stringify({ text }), { status })
}

function segment(id: string, finals: string[], versions: Segment['versions']): Segment {
  return {
    id,
    level: 2,
    language: 'fr',
    rawTranscript: finals.join(' '),
    finals,
    versions,
    incomplete: false,
  }
}

function render(segments: Segment[], levels: Level[], llm: string | null = null) {
  const onText = vi.fn()
  const hook = renderHook((props) => useVersionFill({ ...props, onText }), {
    initialProps: { segments, levels, llm },
  })
  return { hook, onText }
}

function body(call: number) {
  return JSON.parse(fetchMock.mock.calls[call][1]?.body as string) as Record<string, unknown>
}

describe('useVersionFill', () => {
  it('asks POST /edit for each missing text, with the finals on separate lines', async () => {
    fetchMock.mockResolvedValue(answer('Edited.'))
    const segments = [segment('1', ['so I think', 'no sorry I mean'], { 2: 'x' })]
    const { onText } = render(segments, [2, 3], 'fake')

    await waitFor(() => expect(onText).toHaveBeenCalledWith('1', 3, 'Edited.'))
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:8000/edit')
    expect(fetchMock.mock.calls[0][1]?.method).toBe('POST')
    expect(body(0)).toEqual({
      text: 'so I think\nno sorry I mean',
      level: 3,
      language: 'fr', // the recording's
      llm: 'fake',
    })
  })

  it('uses the transcript when there are no finals, and skips empty recordings', async () => {
    fetchMock.mockResolvedValue(answer('From raw.'))
    const raw: Segment = { ...segment('1', [], {}), rawTranscript: 'raw text' }
    const empty: Segment = { ...segment('2', [], {}), rawTranscript: '  ' }
    const { onText } = render([raw, empty], [1])

    await waitFor(() => expect(onText).toHaveBeenCalledTimes(2))
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(body(0).text).toBe('raw text')
    expect(onText).toHaveBeenCalledWith('2', 1, '')
  })

  it('does nothing when every version is there', () => {
    render([segment('1', ['a'], { 1: 'A.', 2: 'A.' })], [1, 2])
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('does not ask twice while a request is in flight', async () => {
    let resolve: (r: Response) => void = () => {}
    fetchMock.mockReturnValue(new Promise((r) => (resolve = r)))
    const segments = [segment('1', ['a'], { 2: 'A.' })]
    const { hook, onText } = render(segments, [2, 1])
    hook.rerender({ segments: [...segments], levels: [2, 1], llm: null })
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce())

    await act(async () => resolve(answer('A1.')))
    expect(onText).toHaveBeenCalledWith('1', 1, 'A1.')
  })

  it('stops after a failure until the person retries', async () => {
    fetchMock.mockResolvedValueOnce(answer('', 503))
    const segments = [segment('1', ['a'], { 2: 'A.' })]
    const { hook, onText } = render(segments, [2, 3])

    await waitFor(() => expect(hook.result.current.failed).toBe(true))
    hook.rerender({ segments: [...segments], levels: [2, 3], llm: null })
    expect(fetchMock).toHaveBeenCalledOnce()

    fetchMock.mockResolvedValueOnce(answer('A3.'))
    act(() => hook.result.current.retry())
    expect(hook.result.current.failed).toBe(false)
    await waitFor(() => expect(onText).toHaveBeenCalledWith('1', 3, 'A3.'))
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('treats a network error as a failure too', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    const { hook, onText } = render([segment('1', ['a'], {})], [1])
    await waitFor(() => expect(hook.result.current.failed).toBe(true))
    expect(onText).not.toHaveBeenCalled()
  })
})
