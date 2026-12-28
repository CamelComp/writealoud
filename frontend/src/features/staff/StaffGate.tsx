import { CircleAlert, LoaderCircle } from 'lucide-react'
import { Component, lazy, Suspense, type ReactNode } from 'react'
import { useAccess } from './access'
import { useGateT } from './messages/gate'

// The door of the staff area. Its code is a separate file, fetched only by people on the team.
// Whatever goes wrong in there stays in there: the writing screen, mounted behind, goes on.

const StaffArea = lazy(() => import('./StaffArea'))
const OwnAccess = lazy(() => import('./OwnAccess'))
const InviteScreen = lazy(() => import('./InviteScreen'))

export function StaffGate({ path }: { path: string }) {
  const t = useGateT()
  const { staff, pending } = useAccess()

  if (staff)
    return (
      <Contain fallback={<Failed />}>
        <Suspense fallback={<Loading />}>
          <StaffArea path={path} />
        </Suspense>
      </Contain>
    )
  if (pending) return <Loading />
  return (
    <main id="main" className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-bold tracking-tight">{t.notAvailable}</h1>
      <p className="mt-2 text-ink-2">{t.notAvailableBody}</p>
      <p className="mt-6">
        <a href="#/write" className="font-semibold text-accent-strong underline underline-offset-2">
          {t.backToWrite}
        </a>
      </p>
    </main>
  )
}

/** What the person may do, for the profile panel. */
export function OwnAccessGate() {
  const t = useGateT()
  return (
    <Contain fallback={<p role="alert">{t.failed}</p>}>
      <Suspense fallback={<p role="status">{t.loading}</p>}>
        <OwnAccess />
      </Suspense>
    </Contain>
  )
}

/** An invitation to the team, for whoever has the link. */
export function InviteGate() {
  return (
    <Contain fallback={<Failed />}>
      <Suspense fallback={<Loading />}>
        <InviteScreen />
      </Suspense>
    </Contain>
  )
}

function Loading() {
  const t = useGateT()
  return (
    <main id="main" className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <p role="status" className="flex items-center gap-2 text-ink-2">
        <LoaderCircle aria-hidden className="size-5 animate-spin motion-reduce:animate-none" />
        {t.loading}
      </p>
    </main>
  )
}

function Failed() {
  const t = useGateT()
  return (
    <main id="main" className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <div
        role="alert"
        className="flex items-start gap-2 rounded-xl border border-danger-line bg-danger-soft px-4 py-3 text-danger-ink"
      >
        <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
        <p>{t.failed}</p>
      </div>
    </main>
  )
}

class Contain extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}
