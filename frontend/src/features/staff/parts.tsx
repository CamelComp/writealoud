import { CircleAlert, LoaderCircle } from 'lucide-react'
import type { ReactNode } from 'react'
import { useStaffT } from './messages'
import { SECONDARY } from './ui'
import { timeZone } from '../../app/timeZone'
import type { Loaded } from './useLoad'

// Pieces every tab uses.

export function Alert({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-danger-line bg-danger-soft px-4 py-3 text-danger-ink"
    >
      <CircleAlert aria-hidden className="size-5 shrink-0" />
      <p className="flex-1">{children}</p>
      {action}
    </div>
  )
}

/** Shows what was loaded, or that it is loading, or that it failed. While a new answer is on its way
    the old one stays, dimmed, so the page does not jump. */
export function Loading<T>({
  from,
  children,
}: {
  from: Loaded<T>
  children: (data: T) => ReactNode
}) {
  const t = useStaffT().common
  if (from.failed)
    return (
      <Alert
        action={
          <button type="button" onClick={from.reload} className={SECONDARY}>
            {t.retry}
          </button>
        }
      >
        {from.missing ? t.missing : t.failed}
      </Alert>
    )
  if (from.data === null)
    return (
      <p role="status" className="flex items-center gap-2 py-6 text-ink-2">
        <LoaderCircle aria-hidden className="size-5 animate-spin motion-reduce:animate-none" />
        {t.loading}
      </p>
    )
  return (
    <div
      aria-busy={from.loading}
      className={`transition-opacity duration-150 ${from.loading ? 'opacity-60' : ''}`}
    >
      {children(from.data)}
    </div>
  )
}

/** A table that scrolls sideways on its own when the page is narrow. */
export function Table({ label, children }: { label: string; children: ReactNode }) {
  return (
    // Focusable, so it can be scrolled with the keyboard; `relative` keeps its sr-only texts inside.
    <div
      tabIndex={0}
      role="region"
      aria-label={label}
      className="relative overflow-x-auto rounded-xl border border-line bg-surface"
    >
      <table className="w-full text-sm [&_tbody_tr]:border-t [&_tbody_tr]:border-line">
        {children}
      </table>
    </div>
  )
}

export function TimeZoneNote() {
  const t = useStaffT().common
  return <p className="text-sm text-ink-3">{t.timeZone(timeZone())}</p>
}

/** What a tab is for, and what can be done with all of it. */
export function Intro({ action, children }: { action: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <p className="max-w-prose text-ink-2">{children}</p>
      {action}
    </div>
  )
}

/** The parts of a tab, each a link. */
export function SubTabs({
  label,
  tabs,
}: {
  label: string
  tabs: { name: string; href: string; current: boolean }[]
}) {
  return (
    <nav aria-label={label}>
      <ul className="flex flex-wrap gap-1">
        {tabs.map(({ name, href, current }) => (
          <li key={name}>
            <a
              href={href}
              aria-current={current ? 'page' : undefined}
              className={`block rounded-lg px-3 py-1.5 text-sm font-medium no-underline transition-colors duration-150 ${
                current
                  ? 'bg-accent-soft text-accent-strong'
                  : 'text-ink-2 hover:bg-sunken hover:text-ink'
              }`}
            >
              {name}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}
