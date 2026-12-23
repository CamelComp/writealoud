import { Check, CircleAlert, LoaderCircle } from 'lucide-react'
import { useState } from 'react'
import { useT } from '../../app/i18n'
import type { SaveState } from './useSavedDocument'

// The open document's title (editable in place) and whether it is saved. Only with an account.

export function DocumentBar({
  title,
  onRename,
  saveState,
  onRetry,
}: {
  title: string
  onRename: (title: string) => Promise<boolean>
  saveState: SaveState
  onRetry: () => void
}) {
  const t = useT()
  const [draft, setDraft] = useState(title)
  const [renameFailed, setRenameFailed] = useState(false)
  // The title changed from outside (the document loaded): show it.
  const [shown, setShown] = useState(title)
  if (shown !== title) {
    setShown(title)
    setDraft(title)
  }

  const commit = async () => {
    if (draft.trim() === title) {
      setDraft(title)
      return
    }
    const ok = await onRename(draft)
    setRenameFailed(!ok)
    if (!ok) setDraft(title)
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <div className="min-w-0 flex-1">
        <label htmlFor="document-title" className="sr-only">
          {t.documents.titleLabel}
        </label>
        <input
          id="document-title"
          value={draft}
          maxLength={200}
          placeholder={t.documents.untitled}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={() => void commit()}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur()
            if (event.key === 'Escape') {
              setDraft(title)
              event.currentTarget.blur()
            }
          }}
          className="w-full max-w-xl truncate rounded-lg border border-transparent bg-transparent px-2 py-1 -ml-2 text-lg font-semibold text-ink placeholder:text-ink-3 hover:border-line focus:border-line-strong focus:bg-surface"
        />
      </div>
      <p role="status" className="flex items-center gap-1.5 text-sm text-ink-2">
        {renameFailed && <span className="text-danger-ink">{t.documents.renameFailed}</span>}
        <SaveStatus state={saveState} onRetry={onRetry} />
      </p>
    </div>
  )
}

function SaveStatus({ state, onRetry }: { state: SaveState; onRetry: () => void }) {
  const t = useT()
  switch (state) {
    case 'saving':
      return (
        <>
          <LoaderCircle aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />
          {t.documents.saving}
        </>
      )
    case 'saved':
      return (
        <>
          <Check aria-hidden className="size-4" />
          {t.documents.saved}
        </>
      )
    case 'error':
      return (
        <>
          <CircleAlert aria-hidden className="size-4 text-danger-ink" />
          <span className="text-danger-ink">{t.documents.notSaved}</span>
          <button
            type="button"
            onClick={onRetry}
            className="rounded px-1 font-semibold text-accent-strong underline underline-offset-2 hover:text-accent"
          >
            {t.documents.retryNow}
          </button>
        </>
      )
    case 'signedOut':
      return (
        <>
          <CircleAlert aria-hidden className="size-4 text-danger-ink" />
          <span className="text-danger-ink">{t.documents.sessionEnded}</span>
          <a
            href="#/sign-in"
            className="rounded px-1 font-semibold text-accent-strong underline underline-offset-2 hover:text-accent"
          >
            {t.profile.signIn}
          </a>
        </>
      )
    default:
      // idle (nothing to save yet), the problems (shown as alerts), off.
      return null
  }
}
