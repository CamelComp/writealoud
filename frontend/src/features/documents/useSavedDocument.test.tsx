import { act, renderHook, waitFor } from '@testing-library/react'
import { useState, type ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext, NO_AUTH, type Auth } from '../auth/useAuth'
import { useDocumentDraft } from '../write/useDocumentDraft'
import type { SavedDocument } from './api'
import { fromSaved, useSavedDocument } from './useSavedDocument'

// The hook with the real draft, against a server kept in `server` and answered by `fetch`.

const DOC = '0b6f1f9e-58a4-4c3e-9a51-2a4b8e0e3d11'

const server = {
  calls: [] as string[],
  bodies: [] as { revision: number; segments: { id: string; language?: string }[] }[],
  answers: [] as { status: number; detail: string }[],
  revision: 0,
  segments: [] as { id: string }[],
}

function saved(): SavedDocument {
  return {
    id: DOC,
    title: 'Essay',
    language: 'en',
    level: 2,
    levels: server.segments.length ? [2] : [],
    revision: server.revision,
    created_at: '',
    updated_at: '',
    preview: '',
    segment_count: server.segments.length,
    segments: server.segments.map(({ id }, position) => ({
      id,
      position,
      raw_transcript: 'one\ntwo',
      level: 2,
      language: 'fr',
      incomplete: false,
      texts: { 2: 'One two.' },
      created_at: '',
    })),
  }
}

beforeEach(() => {
  Object.assign(server, { calls: [], bodies: [], answers: [], revision: 0, segments: [] })
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init: RequestInit) => {
      server.calls.push(init.method!)
      const refused = server.answers.shift()
      if (refused?.detail)
        return new Response(JSON.stringify({ detail: refused.detail }), { status: refused.status })
      if (init.method === 'PUT') {
        const body = JSON.parse(init.body as string) as (typeof server.bodies)[number]
        server.bodies.push(body)
        if (body.revision !== server.revision)
          return new Response(JSON.stringify({ detail: 'revision_conflict' }), { status: 409 })
        server.revision += 1
        server.segments = body.segments
      }
      return new Response(JSON.stringify(saved()))
    }),
  )
})

let setAuth: (auth: Partial<Auth>) => void
const sessionEnded = vi.fn()
const SIGNED_IN: Partial<Auth> = { status: 'signedIn', ended: false, restoring: false }

function render(initialId: string | null = null, first: Partial<Auth> = SIGNED_IN) {
  const accessToken = () => Promise.resolve('token')
  function Wrapper({ children }: { children: ReactNode }) {
    const [auth, set] = useState(first)
    setAuth = set
    return (
      <AuthContext value={{ ...NO_AUTH, accessToken, sessionEnded, ...auth }}>
        {children}
      </AuthContext>
    )
  }
  const onCreated = vi.fn()
  const hook = renderHook(
    ({ paused }) => {
      const draft = useDocumentDraft()
      const saving = useSavedDocument({
        initialId,
        segments: draft.segments,
        levels: draft.levels,
        version: draft.version,
        level: 2,
        paused,
        onLoaded: (document) => draft.load(fromSaved(document), document.levels),
        onCreated,
        onSaveAsNew: draft.renewIds,
      })
      return { draft, saving }
    },
    { wrapper: Wrapper, initialProps: { paused: false } },
  )
  const record = (segmentId: string) =>
    act(() =>
      hook.result.current.draft.append({
        segmentId,
        savedRevision: null,
        rawTranscript: 'one two',
        finals: ['one', 'two'],
        aiText: 'One two.',
        level: 2,
        language: 'fr',
        partial: false,
      }),
    )
  const state = () => hook.result.current.saving.saveState
  return { hook, record, state, onCreated }
}

describe('useSavedDocument', () => {
  it('creates the document with the first text and saves every change after it', async () => {
    const { hook, record, state, onCreated } = render()
    expect(state()).toBe('idle')
    expect(server.calls).toEqual([])
    record('a')
    expect(hook.result.current.saving.unsaved).toBe(true)
    await waitFor(() => expect(state()).toBe('saved'))
    expect(server.calls).toEqual(['POST', 'PUT'])
    expect(onCreated).toHaveBeenCalledExactlyOnceWith(DOC)
    expect(hook.result.current.saving.unsaved).toBe(false)

    act(() => hook.result.current.draft.undo())
    await waitFor(() => expect(server.segments).toEqual([]))
  })

  it("saves nothing for a guest, and the guest's text when they sign in", async () => {
    const { hook, record, state } = render(null, { status: 'guest' })
    record('a')
    expect(state()).toBe('off')
    expect(hook.result.current.saving.unsaved).toBe(true)
    expect(server.calls).toEqual([])
    act(() => setAuth(SIGNED_IN))
    await waitFor(() => expect(state()).toBe('saved'))
    expect(server.segments.map((s) => s.id)).toEqual(['a'])
  })

  it('opens the document after a reload, and keeps saving to that same document', async () => {
    server.segments = [{ id: 'a' }]
    server.revision = 3
    const { hook, record, state } = render(DOC, { status: 'guest', restoring: true })
    expect(hook.result.current.saving.loadState).toBe('loading')
    act(() => setAuth(SIGNED_IN))
    await waitFor(() => expect(state()).toBe('saved'))
    expect(hook.result.current.draft.segments[0].finals).toEqual(['one', 'two'])
    record('b')
    await waitFor(() => expect(server.segments).toHaveLength(2))
    expect(server.calls).toEqual(['GET', 'PUT'])
  })

  it('asks a guest to sign in to open a document', () => {
    const { hook } = render(DOC, { status: 'guest', restoring: false })
    expect(hook.result.current.saving.loadState).toBe('signedOut')
  })

  it('keeps the text when the session ends, and saves it after signing in again', async () => {
    server.segments = [{ id: 'a' }]
    const { hook, record, state } = render(DOC)
    await waitFor(() => expect(state()).toBe('saved'))
    act(() => setAuth({ status: 'guest', ended: true }))
    record('b')
    expect(state()).toBe('signedOut')
    act(() => setAuth(SIGNED_IN))
    await waitFor(() => expect(server.segments).toHaveLength(2))
    expect(hook.result.current.draft.segments).toHaveLength(2)
    expect(server.calls).toEqual(['GET', 'PUT'])
  })

  it('waits while recording', async () => {
    const { hook, record, state } = render()
    hook.rerender({ paused: true })
    record('a')
    expect(server.calls).toEqual([])
    hook.rerender({ paused: false })
    await waitFor(() => expect(state()).toBe('saved'))
  })

  it('saves over a change it already has, and stops at one it does not', async () => {
    const { record, state } = render()
    record('a')
    await waitFor(() => expect(state()).toBe('saved'))
    server.revision += 1 // this screen's own recording, whose answer was lost
    record('b')
    await waitFor(() => expect(server.segments).toHaveLength(2))

    await waitFor(() => expect(state()).toBe('saved'))
    server.revision += 1
    server.segments = [...server.segments, { id: 'from-another-tab' }]
    record('c')
    await waitFor(() => expect(state()).toBe('conflict'))
    expect(server.segments.map((s) => s.id)).toEqual(['a', 'b', 'from-another-tab'])
  })

  it('saves a document deleted elsewhere as a new one, with new ids', async () => {
    const { hook, record, state } = render()
    record('a')
    await waitFor(() => expect(state()).toBe('saved'))
    server.answers = [{ status: 404, detail: 'not_found' }]
    record('b')
    await waitFor(() => expect(state()).toBe('deleted'))
    server.revision = 0
    act(() => hook.result.current.saving.saveAsNew())
    await waitFor(() => expect(state()).toBe('saved'))
    expect(server.calls).toEqual(['POST', 'PUT', 'PUT', 'POST', 'PUT'])
    expect(server.segments).toHaveLength(2)
    expect(server.segments.map((s) => s.id)).not.toContain('a')
  })

  it.each([
    [404, 'documents_off', 'unavailable'],
    [409, 'document_limit', 'limit'],
  ])('stops on %s %s until the person tries again', async (status, detail, expected) => {
    const { hook, record, state } = render()
    server.answers = [{ status, detail }]
    record('a')
    await waitFor(() => expect(state()).toBe(expected))
    expect(server.calls).toEqual(['POST'])
    act(() => hook.result.current.saving.retry())
    await waitFor(() => expect(state()).toBe('saved'))
  })

  it('tries again by itself when the database is down', async () => {
    const { record, state } = render()
    server.answers = [{ status: 503, detail: 'database_unavailable' }]
    record('a')
    await waitFor(() => expect(state()).toBe('error'))
    await waitFor(() => expect(state()).toBe('saved'), { timeout: 4_000 })
  })

  it('records without a document when it cannot be created', async () => {
    const { hook } = render()
    server.answers = [{ status: 503, detail: 'database_unavailable' }]
    let target: string | null | undefined
    await act(async () => {
      target = await hook.result.current.saving.documentForRecording()
    })
    expect(target).toBeNull()
  })
})
