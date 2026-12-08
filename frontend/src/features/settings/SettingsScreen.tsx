import { API_URL } from '../../lib/config'
import { useBackendHealth, type HealthState } from '../../lib/useBackendHealth'
import { useProviders, type Providers } from '../dictation/useProviders'
import type { ProviderChoice } from './useTestProviders'

export function SettingsScreen({
  choice,
  onChange,
}: {
  choice: ProviderChoice
  onChange: (patch: Partial<ProviderChoice>) => void
}) {
  const health = useBackendHealth()
  const asrProviders = useProviders('asr')
  const llmProviders = useProviders('llm')

  return (
    <main id="main" className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-bold tracking-tight">Settings</h1>

      <section aria-labelledby="test-services" className="mt-8">
        <h2 id="test-services" className="text-lg font-semibold">
          Test services
        </h2>
        <p className="mt-1 max-w-prose text-ink-2">
          For development and the research team only. Participants always use the default services,
          so everyone in a study gets the same ones.
        </p>

        <div className="mt-5 grid gap-5 rounded-xl border border-line bg-surface p-5 sm:grid-cols-2">
          <ProviderSelect
            label="Speech recognition"
            providers={asrProviders}
            value={choice.asr ?? asrProviders?.default ?? null}
            onChange={(asr) => onChange({ asr })}
          />
          <ProviderSelect
            label="Text editing"
            providers={llmProviders}
            value={choice.llm ?? llmProviders?.default ?? null}
            onChange={(llm) => onChange({ llm })}
          />
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <HealthBadge health={health} />
            <span className="text-sm text-ink-3">API: {API_URL}</span>
            {(choice.asr || choice.llm) && (
              <button
                type="button"
                onClick={() => onChange({ asr: null, llm: null })}
                className="ml-auto rounded-lg px-3 py-1.5 text-sm font-medium text-accent-strong hover:bg-accent-soft"
              >
                Use defaults
              </button>
            )}
          </div>
        </div>
      </section>
    </main>
  )
}

function ProviderSelect({
  label,
  providers,
  value,
  onChange,
}: {
  label: string
  providers: Providers | null
  value: string | null
  onChange: (id: string) => void
}) {
  return (
    <label className="flex flex-col gap-2 text-sm font-medium text-ink">
      {label}
      <select
        value={value ?? ''}
        onChange={(event) => onChange(event.target.value)}
        disabled={!providers || providers.providers.length === 0}
        className="rounded-lg border border-line-strong bg-surface px-3 py-2 text-base font-normal text-ink disabled:cursor-not-allowed disabled:text-ink-3"
      >
        {!providers && <option value="">Server unreachable</option>}
        {providers?.providers.map((provider) => (
          <option key={provider.id} value={provider.id} disabled={!provider.enabled}>
            {provider.label}
            {provider.id === providers.default ? ' (default)' : ''}
            {provider.enabled ? '' : ` (${provider.reason ?? 'unavailable'})`}
          </option>
        ))}
      </select>
    </label>
  )
}

function HealthBadge({ health }: { health: HealthState }) {
  const tone = {
    checking: 'text-ink-2 [--dot:var(--color-ink-3)]',
    ok: 'text-ink-2 [--dot:oklch(0.62_0.15_150)]',
    error: 'text-danger-ink [--dot:var(--color-record)]',
  }[health.status]
  const label =
    health.status === 'checking'
      ? 'Checking the server…'
      : health.status === 'ok'
        ? `Server online (v${health.version})`
        : `Server unreachable (${health.message})`
  return (
    <span role="status" className={`inline-flex items-center gap-2 text-sm ${tone}`}>
      <span aria-hidden className="size-2 rounded-full bg-(--dot)" />
      {label}
    </span>
  )
}
