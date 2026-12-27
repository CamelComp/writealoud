import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { DictationResult } from '../dictation/useDictation'
import { isComplete, joinText, useDocumentDraft, type Segment } from './useDocumentDraft'

let made = 0
function result(overrides: Partial<DictationResult> = {}): DictationResult {
  made += 1
  return {
    segmentId: `segment-${made}`,
    savedRevision: null,
    rawTranscript: 'so I think uh the point',
    finals: ['so I think uh', 'the point'],
    aiText: 'So I think the point.',
    level: 2,
    language: 'en',
    partial: false,
    ...overrides,
  }
}

describe('useDocumentDraft', () => {
  it('starts empty', () => {
    const { result: draft } = renderHook(() => useDocumentDraft())
    expect(draft.current.segments).toEqual([])
    expect(draft.current.levels).toEqual([])
    expect(draft.current.lastChange).toBeNull()
  })

  it('appends one segment per recording, keeping the finals as they came', () => {
    const { result: draft } = renderHook(() => useDocumentDraft())
    act(() => draft.current.append(result({ segmentId: 'a' })))
    act(() =>
      draft.current.append(
        result({ segmentId: 'b', rawTranscript: 'second', finals: ['second'], aiText: 'Second.' }),
      ),
    )

    expect(draft.current.segments).toHaveLength(2)
    expect(draft.current.segments[0]).toMatchObject({
      id: 'a',
      level: 2,
      finals: ['so I think uh', 'the point'],
      versions: { 2: 'So I think the point.' },
      incomplete: false,
    })
    expect(draft.current.segments[1].id).toBe('b')
    expect(draft.current.levels).toEqual([2])
    expect(draft.current.lastChange).toBe('recording')
  })

  it('falls back to the transcript when the recording has no AI text', () => {
    const { result: draft } = renderHook(() => useDocumentDraft())
    act(() => draft.current.append(result({ aiText: '', partial: true })))
    expect(draft.current.segments[0].versions[2]).toBe('so I think uh the point')
    expect(draft.current.segments[0].incomplete).toBe(true)
  })

  it('adds a level once, and only when there is text', () => {
    const { result: draft } = renderHook(() => useDocumentDraft())
    act(() => draft.current.addLevel(3))
    expect(draft.current.levels).toEqual([])

    act(() => draft.current.append(result()))
    act(() => draft.current.addLevel(3))
    act(() => draft.current.addLevel(3))
    act(() => draft.current.addLevel(2))
    expect(draft.current.levels).toEqual([2, 3])
  })

  it('writes a generated version into the undo history too', () => {
    const { result: draft } = renderHook(() => useDocumentDraft())
    act(() => draft.current.append(result({ segmentId: 'a' })))
    act(() => draft.current.append(result({ finals: ['b'], rawTranscript: 'b', aiText: 'B.' })))
    act(() => draft.current.addLevel(1))
    act(() => draft.current.setVersion('a', 1, 'Level one.'))

    expect(draft.current.segments[0].versions).toEqual({
      1: 'Level one.',
      2: 'So I think the point.',
    })
    // Undoing the second recording keeps the version generated for the first.
    act(() => draft.current.undo())
    expect(draft.current.segments).toHaveLength(1)
    expect(draft.current.segments[0].versions[1]).toBe('Level one.')
  })

  it('clears and undoes the clear', () => {
    const { result: draft } = renderHook(() => useDocumentDraft())
    act(() => draft.current.clear())
    expect(draft.current.lastChange).toBeNull()

    act(() => draft.current.append(result()))
    act(() => draft.current.clear())
    expect(draft.current.segments).toEqual([])
    expect(draft.current.levels).toEqual([])
    expect(draft.current.lastChange).toBe('clear')

    act(() => draft.current.undo())
    expect(draft.current.segments).toHaveLength(1)
    expect(draft.current.levels).toEqual([2])
    expect(draft.current.lastChange).toBe('recording')

    act(() => draft.current.undo())
    expect(draft.current.segments).toEqual([])
    act(() => draft.current.undo())
    expect(draft.current.segments).toEqual([])
  })

  it('counts every change, but not opening a saved document', () => {
    const { result: draft } = renderHook(() => useDocumentDraft())
    act(() => draft.current.append(result()))
    act(() => draft.current.undo())
    expect(draft.current.version).toBe(2)

    act(() => draft.current.append(result()))
    act(() => draft.current.load([segment('saved', { 1: 'Saved.' })], [1]))
    expect(draft.current.segments.map((s) => s.id)).toEqual(['saved'])
    expect(draft.current.levels).toEqual([1])
    expect(draft.current.lastChange).toBeNull()
    expect(draft.current.version).toBe(0)
  })

  it('gives every recording a new id, the same one in the undo history', () => {
    const { result: draft } = renderHook(() => useDocumentDraft())
    act(() => draft.current.append(result({ segmentId: 'a' })))
    act(() => draft.current.append(result({ segmentId: 'b' })))
    act(() => draft.current.renewIds())
    const [first, second] = draft.current.segments.map((s) => s.id)
    expect(new Set(['a', 'b', first, second]).size).toBe(4)
    act(() => draft.current.undo())
    expect(draft.current.segments.map((s) => s.id)).toEqual([first])
  })
})

function segment(id: string, versions: Segment['versions']): Segment {
  return {
    id,
    level: 2,
    language: 'en',
    rawTranscript: '',
    finals: [],
    versions,
    incomplete: false,
  }
}

describe('joinText', () => {
  it('joins segments as paragraphs and skips empty ones', () => {
    const segments = [
      segment('1', { 2: 'One.' }),
      segment('2', { 2: '  ' }),
      segment('3', { 2: 'Three.' }),
    ]
    expect(joinText(segments, (s) => s.versions[2] ?? '')).toBe('One.\n\nThree.')
  })
})

describe('isComplete', () => {
  it('is true only when every segment has the level', () => {
    const segments = [segment('1', { 2: 'a', 1: '' }), segment('2', { 2: 'b' })]
    expect(isComplete(segments, 2)).toBe(true)
    expect(isComplete(segments, 1)).toBe(false)
    expect(isComplete([], 3)).toBe(true)
  })
})
