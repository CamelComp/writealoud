import { DictationPanel } from './features/dictation/DictationPanel'
import { API_URL } from './lib/config'
import { useBackendHealth, type HealthState } from './lib/useBackendHealth'

function HealthBadge({ health }: { health: HealthState }) {
  const styles = {
    checking: 'bg-amber-100 text-amber-800 ring-amber-300',
    ok: 'bg-emerald-100 text-emerald-800 ring-emerald-300',
    error: 'bg-rose-100 text-rose-800 ring-rose-300',
  }[health.status]

  const dot = {
    checking: 'bg-amber-500 animate-pulse',
    ok: 'bg-emerald-500',
    error: 'bg-rose-500',
  }[health.status]

  const label =
    health.status === 'checking'
      ? 'Checking backend…'
      : health.status === 'ok'
        ? `Backend online (v${health.version})`
        : `Backend unreachable (${health.message})`

  return (
    <span
      role="status"
      className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-medium ring-1 ${styles}`}
    >
      <span className={`h-2 w-2 rounded-full ${dot}`} />
      {label}
    </span>
  )
}

export default function App() {
  const health = useBackendHealth()

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-slate-50 px-6 py-12 text-slate-900">
      <h1 className="text-5xl font-bold tracking-tight">WriteAloud</h1>
      <p className="max-w-md text-center text-slate-600">
        Speak your ideas in English. We transcribe them live and help you polish the text — without
        changing what you mean.
      </p>
      <HealthBadge health={health} />
      <DictationPanel />
      <p className="text-xs text-slate-400">API: {API_URL}</p>
    </main>
  )
}
