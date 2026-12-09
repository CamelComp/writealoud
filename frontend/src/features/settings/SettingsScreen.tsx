import { LOCALE_NAMES, LOCALES, useT, type Locale } from '../../app/i18n'
import type { Look } from '../../app/look'
import { API_URL } from '../../lib/config'
import { useBackendHealth, type HealthState } from '../../lib/useBackendHealth'
import { useProviders, type Providers } from '../dictation/useProviders'
import type { ProviderChoice } from './useTestProviders'

export function SettingsScreen({
  choice,
  onChange,
  look,
  onLookChange,
  locale,
  onLocaleChange,
}: {
  choice: ProviderChoice
  onChange: (patch: Partial<ProviderChoice>) => void
  look: Look
  onLookChange: (look: Look) => void
  locale: Locale
  onLocaleChange: (locale: Locale) => void
}) {
  const t = useT()
  const health = useBackendHealth()
  const asrProviders = useProviders('asr')
  const llmProviders = useProviders('llm')

  return (
    <main id="main" className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-bold tracking-tight">{t.settings.title}</h1>

      <section aria-labelledby="language" className="mt-8">
        <h2 id="language" className="text-lg font-semibold">
          {t.settings.language}
        </h2>
        <p className="mt-1 max-w-prose text-ink-2">{t.settings.savedHere}</p>
        <label className="mt-4 flex max-w-xs flex-col gap-2 text-sm font-medium text-ink">
          {t.settings.languageLabel}
          <select
            value={locale}
            onChange={(event) => onLocaleChange(event.target.value as Locale)}
            className="rounded-lg border border-line-strong bg-surface px-3 py-2 text-base font-normal text-ink"
          >
            {LOCALES.map((option) => (
              // Each language in its own name and language, so anyone can find theirs.
              <option key={option} value={option} lang={option}>
                {LOCALE_NAMES[option]}
              </option>
            ))}
          </select>
        </label>
      </section>

      <section aria-labelledby="appearance" className="mt-10">
        <h2 id="appearance" className="text-lg font-semibold">
          {t.settings.appearance}
        </h2>
        <p className="mt-1 max-w-prose text-ink-2">{t.settings.savedHere}</p>
        <fieldset className="mt-4 grid gap-3 sm:grid-cols-2">
          <legend className="sr-only">{t.settings.appearance}</legend>
          {LOOKS.map((option) => (
            <label
              key={option}
              className="flex cursor-pointer gap-4 rounded-xl border border-line bg-surface p-4 transition-colors duration-150 hover:border-line-strong has-checked:border-accent has-checked:bg-accent-soft has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
            >
              <input
                type="radio"
                name="look"
                value={option}
                checked={look === option}
                onChange={() => onLookChange(option)}
                className="mt-1 size-4 shrink-0 accent-(--color-accent)"
              />
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="font-semibold text-ink">{t.settings.looks[option].name}</span>
                <span className="text-sm text-ink-2">{t.settings.looks[option].description}</span>
                <LookSwatch look={option} />
              </span>
            </label>
          ))}
        </fieldset>
      </section>

      <section aria-labelledby="test-services" className="mt-10">
        <h2 id="test-services" className="text-lg font-semibold">
          {t.settings.testServices}
        </h2>
        <p className="mt-1 max-w-prose text-ink-2">{t.settings.testServicesIntro}</p>

        <div className="mt-5 grid gap-5 rounded-xl border border-line bg-surface p-5 sm:grid-cols-2">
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
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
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

const LOOKS: Look[] = ['steno', 'classic']

/** A tiny picture of each look: header band, the two columns, the red microphone. */
const SWATCH: Record<
  Look,
  { band: string; ground: string; said: string; edited: string; rule: boolean }
> = {
  steno: {
    band: 'bg-[oklch(0.34_0.055_162)]',
    ground: 'bg-[oklch(0.972_0.014_150)]',
    said: 'bg-[oklch(0.945_0.018_150)]',
    edited: 'bg-[oklch(0.945_0.018_150)]',
    rule: true,
  },
  classic: {
    band: 'border-b border-[oklch(0.905_0.013_252)] bg-white',
    ground: 'bg-white',
    said: 'border border-[oklch(0.905_0.013_252)] bg-[oklch(0.962_0.009_250)]',
    edited: 'border border-[oklch(0.905_0.013_252)] bg-white',
    rule: false,
  },
}

function LookSwatch({ look }: { look: Look }) {
  const w = SWATCH[look]
  return (
    <span
      aria-hidden
      className={`mt-2 flex h-16 w-full max-w-56 flex-col overflow-hidden rounded-md border border-line ${w.ground}`}
    >
      <span className={`h-3.5 shrink-0 ${w.band}`} />
      <span className="flex flex-1 items-start gap-1.5 p-1.5">
        <span className={`h-full rounded-sm ${w.said} ${look === 'steno' ? 'flex-1' : 'flex-2'}`} />
        {w.rule && <span className="h-full w-0.5 bg-[oklch(0.47_0.08_158)]" />}
        <span
          className={`h-full rounded-sm ${w.edited} ${look === 'steno' ? 'flex-1' : 'flex-3'}`}
        />
      </span>
      <span className="flex h-3 shrink-0 justify-center">
        <span className="size-2 rounded-full bg-[oklch(0.6_0.215_25)]" />
      </span>
    </span>
  )
}
