import { use } from 'react'
import { useT } from '../../app/i18n'
import { API_URL } from '../../lib/config'
import { useBackendHealth, type HealthState } from '../../lib/useBackendHealth'
import { useProviders, type Providers } from '../dictation/useProviders'
import { TestProvidersContext } from './useTestProviders'

/** Which speech recognition and editing services this browser uses, and whether the server answers.
    In the research area for the team, and in the profile panel on a site without accounts. */
export function TestServices() {
  const t = useT()
  const [choice, onChange] = use(TestProvidersContext)
  const health = useBackendHealth()
  const asrProviders = useProviders('asr')
  const llmProviders = useProviders('llm')

  return (
    <section aria-labelledby="test-services" className="@container max-w-3xl">
      <h2 id="test-services" className="text-lg font-semibold">
        {t.settings.testServices}
      </h2>
      <p className="mt-1 max-w-prose text-ink-2">{t.settings.testServicesIntro}</p>

      <div className="mt-5 grid gap-5 rounded-xl border border-line bg-surface p-5 @md:grid-cols-2">
        <ProviderSelect
          label={t.settings.asr}
          providers={asrProviders}
          value={choice.asr ?? asrProviders?.default ?? null}
          onChange={(asr) => onChange({ asr })}
        />
        <ProviderSelect
          label={t.settings.llm}
          providers={llmProviders}
          value={choice.llm ?? llmProviders?.default ?? null}
          onChange={(llm) => onChange({ llm })}
        />
        <div className="flex flex-wrap items-center gap-3 @md:col-span-2">
          <HealthBadge health={health} />
          <span className="text-sm text-ink-3">API: {API_URL}</span>
          {(choice.asr || choice.llm) && (
            <button
              type="button"
              onClick={() => onChange({ asr: null, llm: null })}
              className="ml-auto rounded-lg px-3 py-1.5 text-sm font-medium text-accent-strong hover:bg-accent-soft"
            >
              {t.settings.useDefaults}
            </button>
          )}
        </div>
      </div>
    </section>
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
  const t = useT()
  return (
    <label className="flex flex-col gap-2 text-sm font-medium text-ink">
      {label}
      <select
        value={value ?? ''}
        onChange={(event) => onChange(event.target.value)}
        disabled={!providers || providers.providers.length === 0}
        className="rounded-lg border border-line-strong bg-surface px-3 py-2 text-base font-normal text-ink disabled:cursor-not-allowed disabled:text-ink-3"
      >
        {!providers && <option value="">{t.settings.serverUnreachable}</option>}
        {providers?.providers.map((provider) => (
          <option key={provider.id} value={provider.id} disabled={!provider.enabled}>
            {provider.label}
            {provider.id === providers.default ? ` ${t.settings.isDefault}` : ''}
            {provider.enabled ? '' : ` (${provider.reason ?? t.settings.unavailable})`}
          </option>
        ))}
      </select>
    </label>
  )
}

function HealthBadge({ health }: { health: HealthState }) {
  const t = useT()
  const tone = {
    checking: 'text-ink-2 [--dot:var(--color-ink-3)]',
    ok: 'text-ink-2 [--dot:oklch(0.62_0.15_150)]',
    error: 'text-danger-ink [--dot:var(--color-record)]',
  }[health.status]
  const label =
    health.status === 'checking'
      ? t.settings.checking
      : health.status === 'ok'
        ? t.settings.online(health.version)
        : t.settings.offline(health.message)
  return (
    <span role="status" className={`inline-flex items-center gap-2 text-sm ${tone}`}>
      <span aria-hidden className="size-2 rounded-full bg-(--dot)" />
      {label}
    </span>
  )
}
