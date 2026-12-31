import { CircleAlert, FileText, LoaderCircle, Pencil, Plus, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useT } from '../../app/i18n'
import { useTimeZone } from '../../app/timeZone'
import { useAuth } from '../auth/useAuth'
import {
  ApiError,
  deleteDocument,
  listDocuments,
  renameDocument,
  type DocumentSummary,
} from './api'

// My documents: the signed-in person's documents, newest change first. Open, rename, delete, or
// start a new one. Only for people with an account.

/** Why the text on the writing screen cannot be left now. */
export type Block = 'recording' | 'unsaved'

type ListState = 'loading' | 'ready' | 'failed'

export function DocumentsScreen({
  openId,
  block,
  onNew,
  onDeleted,
}: {
  /** The document open on the writing screen, if any. */
  openId: string | null
  /** Opening another document waits until this is over. */
  block: Block | null
  onNew: () => void
  onDeleted: (id: string) => void
}) {
  const t = useT()
  const busy = block !== null
  const { accessToken, sessionEnded } = useAuth()
  const [state, setState] = useState<ListState>('loading')
  const [documents, setDocuments] = useState<DocumentSummary[]>([])
  const [attempt, setAttempt] = useState(0)
  const [notice, setNotice] = useState<string | null>(null)

  const fail = useCallback(
    (error: unknown, message: string) => {
      if (error instanceof ApiError && error.status === 401) sessionEnded()
      else setNotice(message)
    },
    [sessionEnded],
  )

  useEffect(() => {
    let cancelled = false
    listDocuments(accessToken).then(
      (list) => {
        if (cancelled) return
        setDocuments(list)
        setState('ready')
      },
      (error: unknown) => {
        if (cancelled) return
        if (error instanceof ApiError && error.status === 401) sessionEnded()
        setState('failed')
      },
    )
    return () => {
      cancelled = true
    }
  }, [accessToken, sessionEnded, attempt])

  const rename = async (id: string, title: string) => {
    try {
      const updated = await renameDocument(accessToken, id, title)
      setDocuments((list) => list.map((d) => (d.id === id ? { ...d, title: updated.title } : d)))
      setNotice(null)
      return true
    } catch (error) {
      fail(error, t.documents.renameFailed)
      return false
    }
  }

  const remove = async (id: string) => {
    try {
      await deleteDocument(accessToken, id)
    } catch (error) {
      // Already gone (another tab): the list catches up.
      if (!(error instanceof ApiError && error.status === 404)) {
        fail(error, t.documents.deleteFailed)
        return
      }
    }
    setDocuments((list) => list.filter((d) => d.id !== id))
    setNotice(t.documents.deletedNotice)
    onDeleted(id)
  }

  return (
    <main id="main" className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 lg:py-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight">{t.documents.title}</h1>
        {block ? (
          <span className="text-sm text-ink-2">{t.documents.blocked[block]}</span>
        ) : (
          <button
            type="button"
            onClick={onNew}
            className="flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-accent-strong"
          >
            <Plus aria-hidden className="size-4" strokeWidth={2.5} />
            {t.documents.new}
          </button>
        )}
      </div>

      <p role="status" className="mt-4 min-h-6 text-sm text-ink-2">
        {notice}
      </p>

      {state === 'loading' && (
        <p className="mt-6 flex items-center gap-2 text-ink-2">
          <LoaderCircle aria-hidden className="size-5 animate-spin motion-reduce:animate-none" />
          {t.documents.loading}
        </p>
      )}

      {state === 'failed' && (
        <div
          role="alert"
          className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-danger-line bg-danger-soft px-4 py-3 text-danger-ink"
        >
          <CircleAlert aria-hidden className="size-5 shrink-0" />
          <p className="flex-1">{t.documents.listFailed}</p>
          <button
            type="button"
            onClick={() => {
              setState('loading')
              setAttempt((n) => n + 1)
            }}
            className="rounded-xl border border-danger-line bg-surface px-4 py-2 text-sm font-semibold text-danger-ink transition-colors duration-150 hover:bg-danger-soft"
          >
            {t.levelPicker.retry}
          </button>
        </div>
      )}

      {state === 'ready' && documents.length === 0 && (
        <div className="mt-6 rounded-2xl border border-line bg-surface px-6 py-10 text-center">
          <FileText aria-hidden className="mx-auto size-8 text-ink-3" strokeWidth={1.5} />
          <p className="mt-3 text-lg font-semibold">{t.documents.emptyTitle}</p>
          <p className="mt-1 text-ink-2">{t.documents.emptyBody}</p>
        </div>
      )}

      {state === 'ready' && documents.length > 0 && (
        <ul className="mt-2 flex flex-col gap-3" aria-label={t.documents.title}>
          {documents.map((document) => (
            <DocumentRow
              key={document.id}
              document={document}
              open={document.id === openId}
              busy={busy}
              onRename={(title) => rename(document.id, title)}
              onDelete={() => remove(document.id)}
            />
          ))}
        </ul>
      )}
    </main>
  )
}

function DocumentRow({
  document,
  open,
  busy,
  onRename,
  onDelete,
}: {
  document: DocumentSummary
  open: boolean
  busy: boolean
  onRename: (title: string) => Promise<boolean>
  onDelete: () => Promise<void>
}) {
  const zone = useTimeZone()
  const t = useT()
  const [mode, setMode] = useState<'view' | 'rename' | 'confirmDelete'>('view')
  const [title, setTitle] = useState(document.title)
  const input = useRef<HTMLInputElement>(null)
  const renameButton = useRef<HTMLButtonElement>(null)
  const deleteButton = useRef<HTMLButtonElement>(null)
  const cancelDelete = useRef<HTMLButtonElement>(null)
  const headingId = useId()
  const name = document.title || t.documents.untitled
  // The open document can be deleted only from a quiet screen.
  const locked = busy && open

  useEffect(() => {
    if (mode === 'rename') input.current?.select()
    if (mode === 'confirmDelete') cancelDelete.current?.focus()
  }, [mode])

  const back = (focus: React.RefObject<HTMLButtonElement | null>) => {
    setMode('view')
    window.setTimeout(() => focus.current?.focus())
  }

  return (
    <li
      aria-labelledby={headingId}
      className="rounded-2xl border border-line bg-surface p-4 shadow-(--shadow-pane) sm:px-5"
    >
      {mode === 'rename' ? (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            void onRename(title).then((ok) => ok && back(renameButton))
          }}
          className="flex flex-wrap items-end gap-2"
        >
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <label htmlFor={`${headingId}-title`} className="text-sm font-medium text-ink-2">
              {t.documents.titleLabel}
            </label>
            <input
              id={`${headingId}-title`}
              ref={input}
              value={title}
              maxLength={200}
              placeholder={t.documents.untitled}
              onChange={(event) => setTitle(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  setTitle(document.title)
                  back(renameButton)
                }
              }}
              className="w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-ink"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-accent-strong"
          >
            {t.documents.saveTitle}
          </button>
          <button
            type="button"
            onClick={() => {
              setTitle(document.title)
              back(renameButton)
            }}
            className="rounded-xl px-4 py-2 text-sm font-medium text-ink-2 transition-colors duration-150 hover:bg-sunken hover:text-ink"
          >
            {t.dock.cancel}
          </button>
        </form>
      ) : (
        <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
          <div className="min-w-0 flex-1">
            <h2 id={headingId} className="text-lg font-semibold">
              {busy && !open ? (
                <span className={document.title ? '' : 'text-ink-2'}>{name}</span>
              ) : (
                <a
                  href={`#/write/${document.id}`}
                  className={`rounded no-underline hover:underline ${document.title ? 'text-ink' : 'text-ink-2'}`}
                >
                  {name}
                </a>
              )}
              {open && (
                <span className="ml-2 rounded-md bg-accent-soft px-1.5 py-0.5 align-middle text-xs font-semibold text-accent-strong">
                  {t.documents.openNow}
                </span>
              )}
            </h2>
            <p className="mt-0.5 text-sm text-ink-2">
              {t.documents.meta(formatDate(document.updated_at, zone), document.segment_count)}
            </p>
            {document.preview && <p className="mt-2 line-clamp-2 text-ink-2">{document.preview}</p>}
          </div>
          <div className="flex items-center gap-1">
            <IconButton
              ref={renameButton}
              Icon={Pencil}
              label={t.documents.rename(name)}
              onClick={() => setMode('rename')}
            />
            <IconButton
              ref={deleteButton}
              Icon={Trash2}
              label={t.documents.delete(name)}
              onClick={() => setMode('confirmDelete')}
              disabled={locked}
            />
          </div>
        </div>
      )}

      {mode === 'confirmDelete' && (
        <div
          role="alertdialog"
          aria-labelledby={`${headingId}-confirm`}
          className="mt-3 rounded-xl border border-danger-line bg-danger-soft p-3"
          onKeyDown={(event) => event.key === 'Escape' && back(deleteButton)}
        >
          <p id={`${headingId}-confirm`} className="font-medium text-danger-ink">
            {t.documents.deleteConfirm(name)}
          </p>
          <div className="mt-3 flex justify-end gap-2">
            <button
              ref={cancelDelete}
              type="button"
              onClick={() => back(deleteButton)}
              className="rounded-lg px-3 py-1.5 text-sm font-medium text-ink-2 transition-colors duration-150 hover:bg-surface hover:text-ink"
            >
              {t.dock.cancel}
            </button>
            <button
              type="button"
              onClick={() => void onDelete()}
              className="rounded-lg border border-danger-line bg-surface px-3 py-1.5 text-sm font-semibold text-danger-ink transition-colors duration-150 hover:border-danger-ink"
            >
              {t.documents.deleteYes}
            </button>
          </div>
        </div>
      )}
    </li>
  )
}

function IconButton({
  Icon,
  label,
  onClick,
  disabled = false,
  ref,
}: {
  Icon: typeof Pencil
  label: string
  onClick: () => void
  disabled?: boolean
  ref?: React.Ref<HTMLButtonElement>
}) {
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="grid size-10 place-items-center rounded-lg text-ink-2 transition-colors duration-150 hover:bg-sunken hover:text-ink disabled:cursor-not-allowed disabled:text-ink-3 disabled:hover:bg-transparent"
    >
      <Icon aria-hidden className="size-4.5" />
    </button>
  )
}

function formatDate(iso: string, timeZone: string): string {
  return new Date(iso).toLocaleString(document.documentElement.lang || undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone,
  })
}
