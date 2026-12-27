import { use, type ReactNode } from 'react'
import { goTo } from '../../app/useHashRoute'
import { TestProvidersContext } from '../settings/useTestProviders'
import { useAccess } from './access'
import { useGateT } from './messages/gate'

/** Under the header, only when there is something to say: the team is looking through another
    profile, or a recording goes on behind the research area, which has no link to it. */
export function ViewBar({ recording }: { recording: boolean }) {
  const t = useGateT()
  const { role, staff, own, setView } = useAccess()
  const [services] = use(TestProvidersContext)
  if (!own.role || !role) return null

  const away = role !== own.role
  const hidden = staff && recording
  if (!away && !hidden) return null
  const show = (next: typeof role) => {
    setView(next)
    goTo('home')
  }

  return (
    <div className="border-t border-line bg-accent-soft text-sm">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-1.5 sm:px-6">
        {away && (
          <>
            <p>
              {t.viewing} <strong className="font-semibold">{t.views[role]}</strong>
              {!staff && (services.asr || services.llm) && ` · ${t.testServicesOn}`}
            </p>
            <BarButton onClick={() => own.role && show(own.role)}>
              {t.backTo(t.views[own.role])}
            </BarButton>
          </>
        )}
        {hidden && (
          <>
            <p role="status" className="flex items-center gap-2">
              <span aria-hidden className="size-2 rounded-full bg-record" />
              {t.recording}
            </p>
            <BarButton onClick={() => show('participant')}>{t.openRecording}</BarButton>
          </>
        )}
      </div>
    </div>
  )
}

function BarButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-md py-0.5 font-semibold text-accent-strong underline underline-offset-2"
    >
      {children}
    </button>
  )
}
