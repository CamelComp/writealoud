import { CircleAlert, LoaderCircle } from 'lucide-react'
import { useT } from '../../app/i18n'
import type { LoadState, SaveProblem } from './useSavedDocument'

// What the writing screen shows when its document cannot be opened or saved.

const BUTTON =
  'rounded-xl border border-danger-line bg-surface px-4 py-2 text-sm font-semibold text-danger-ink transition-colors duration-150 hover:bg-danger-soft'

const PRIMARY =
  'rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white no-underline transition-colors duration-150 hover:bg-accent-strong'

/** In place of the panes: opening, or why the document in the address cannot be shown. */
export function DocumentUnavailable({
  state,
  onRetry,
  onNew,
}: {
  state: Exclude<LoadState, 'new' | 'ready'>
  onRetry: () => void
  onNew: () => void
}) {
  const t = useT()
  if (state === 'loading')
    return (
      <p role="status" className="mx-auto mt-16 flex items-center gap-2 px-4 text-ink-2">
        <LoaderCircle aria-hidden className="size-5 animate-spin motion-reduce:animate-none" />
        {t.documents.opening}
      </p>
    )
  const message = {
    signedOut: t.documents.signInToOpen,
    notFound: t.documents.notFound,
    failed: t.documents.loadFailed,
    unavailable: t.documents.listFailed,
  }[state]
  return (
    <div className="mx-auto mt-16 flex w-full max-w-lg flex-col items-start gap-4 px-4">
      <p
        role="alert"
        className="flex w-full items-start gap-2 rounded-xl border border-danger-line bg-danger-soft px-4 py-3 text-danger-ink"
      >
        <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
        <span>{message}</span>
      </p>
      <div className="flex flex-wrap gap-2">
        {state === 'signedOut' && (
          <a href="#/sign-in" className={PRIMARY}>
            {t.profile.signIn}
          </a>
        )}
        {(state === 'failed' || state === 'unavailable') && (
          <button type="button" onClick={onRetry} className={PRIMARY}>
            {t.levelPicker.retry}
          </button>
        )}
        {state === 'notFound' && (
          <a href="#/documents" className={PRIMARY}>
            {t.documents.backToList}
          </a>
        )}
        <button
          type="button"
          onClick={onNew}
          className="rounded-xl border border-line-strong bg-surface px-4 py-2 text-sm font-semibold"
        >
          {t.documents.new}
        </button>
      </div>
    </div>
  )
}

/** Above the panes: saving stopped. The text on screen stays. */
export function DocumentProblem({
  problem,
  onSaveAsNew,
  onRetry,
}: {
  problem: SaveProblem
  onSaveAsNew: () => void
  onRetry: () => void
}) {
  const t = useT()
  const [action, run] = {
    conflict: [t.documents.reload, () => window.location.reload()] as const,
    deleted: [t.documents.saveAsNew, onSaveAsNew] as const,
    limit: [t.documents.retryNow, onRetry] as const,
    unavailable: [t.documents.retryNow, onRetry] as const,
  }[problem]
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-danger-line bg-danger-soft px-4 py-3 text-danger-ink"
    >
      <CircleAlert aria-hidden className="size-5 shrink-0" />
      <p className="flex-1">{t.documents[problem]}</p>
      <button type="button" onClick={run} className={BUTTON}>
        {action}
      </button>
    </div>
  )
}
