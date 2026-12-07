import { useState } from 'react'
import type { Level } from './protocol'
import { useDictation } from './useDictation'
import { useProviders, type Providers } from './useProviders'

// Development screen to exercise the dictation flow end to end. The real writing screen is
// designed in tasks 29–31; this one only has to be clear and accessible.

const LEVELS: { value: Level; name: string; hint: string }[] = [
  { value: 1, name: 'Minimal', hint: 'Fixes grammar and slips, keeps your sentences' },
  { value: 2, name: 'Medium', hint: 'Also makes sentences read naturally' },
  { value: 3, name: 'Maximum', hint: 'May reorganize the whole text' },
]

const STATUS_TEXT = {
  idle: 'Ready to record',
  connecting: 'Starting…',
  recording: 'Recording',
  finishing: 'Finishing the text…',
} as const

export function DictationPanel() {
  const dictation = useDictation()
  const [level, setLevel] = useState<Level>(2)
  // Test screen only: participants never choose the models (tasks 21, 25), they get the server
  // defaults, so everyone in a study gets the same ones.
  const asrProviders = useProviders('asr')
  const [asrChoice, setAsrChoice] = useState<string | null>(null)
  const asr = asrChoice ?? asrProviders?.default ?? null
  const llmProviders = useProviders('llm')
  const [llmChoice, setLlmChoice] = useState<string | null>(null)
  const llm = llmChoice ?? llmProviders?.default ?? null
  const busy = dictation.status !== 'idle'
  const recording = dictation.status === 'recording' || dictation.status === 'connecting'

  return (
    <section aria-labelledby="dictation-title" className="flex w-full max-w-5xl flex-col gap-5">
      <h2 id="dictation-title" className="sr-only">
        Dictation
      </h2>

      <div className="flex flex-wrap items-end gap-4">
        <fieldset className="flex flex-col gap-2" disabled={busy}>
          <legend className="text-sm font-medium text-slate-700">
            How much may the AI change?
          </legend>
          <div className="flex gap-2">
            {LEVELS.map((option) => (
              <label
                key={option.value}
                title={option.hint}
                className="cursor-pointer rounded-lg px-3 py-2 text-sm ring-1 ring-slate-300 has-checked:bg-slate-900 has-checked:text-white has-checked:ring-slate-900 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-slate-900 has-disabled:cursor-not-allowed has-disabled:opacity-60"
              >
                <input
                  type="radio"
                  name="level"
                  value={option.value}
                  checked={level === option.value}
                  onChange={() => setLevel(option.value)}
                  className="sr-only"
                />
                {option.name}
                <span className="sr-only">: {option.hint}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <ProviderSelect
          label="Speech recognition"
          providers={asrProviders}
          value={asr}
          onChange={setAsrChoice}
          disabled={busy}
        />
        <ProviderSelect
          label="Text editing"
          providers={llmProviders}
          value={llm}
          onChange={setLlmChoice}
          disabled={busy}
        />

        <button
          type="button"
          onClick={() => (recording ? dictation.stop() : void dictation.start(level, { asr, llm }))}
          disabled={dictation.status === 'finishing'}
          aria-pressed={recording}
          className={`rounded-full px-6 py-3 font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:opacity-60 ${
            recording ? 'bg-rose-600 hover:bg-rose-700' : 'bg-slate-900 hover:bg-slate-700'
          }`}
        >
          {recording ? 'Stop' : 'Record'}
        </button>

        {recording && (
          <button
            type="button"
            onClick={dictation.cancel}
            className="rounded-full px-4 py-3 text-sm text-slate-600 underline-offset-4 hover:underline"
          >
            Discard
          </button>
        )}

        <div className="flex min-w-40 flex-1 items-center gap-3">
          <span role="status" className="text-sm text-slate-600">
            {STATUS_TEXT[dictation.status]}
          </span>
          {recording && (
            <span
              aria-hidden
              className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200"
              title="Microphone volume"
            >
              <span
                className="block h-full rounded-full bg-emerald-500 transition-[width] duration-100"
                style={{ width: `${Math.min(100, Math.round(dictation.level * 400))}%` }}
              />
            </span>
          )}
        </div>
      </div>

      {dictation.error && (
        <p role="alert" className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {dictation.error}
        </p>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <article className="flex min-h-48 flex-col gap-2 rounded-xl bg-white p-5 ring-1 ring-slate-200">
          <h3 className="flex justify-between gap-3 text-sm font-medium text-slate-500">
            What you said
            {dictation.asrModel && (
              <span className="font-normal text-slate-400">{dictation.asrModel}</span>
            )}
          </h3>
          <p className="leading-relaxed whitespace-pre-wrap text-slate-800">
            {dictation.finals.join(' ')} <span className="text-slate-400">{dictation.partial}</span>
          </p>
        </article>
        <article className="flex min-h-48 flex-col gap-2 rounded-xl bg-white p-5 ring-1 ring-slate-200">
          <h3 className="flex justify-between gap-3 text-sm font-medium text-slate-500">
            Edited text
            {dictation.llmModel && (
              <span className="font-normal text-slate-400">{dictation.llmModel}</span>
            )}
          </h3>
          <p className="text-lg leading-relaxed whitespace-pre-wrap text-slate-900">
            {dictation.edit?.text}
          </p>
          {dictation.edit && (
            <p className="mt-auto text-xs text-slate-400">
              Revision {dictation.edit.revision} · {dictation.edit.model} ·{' '}
              {dictation.edit.latency_ms} ms{dictation.edit.is_final ? ' · final' : ''}
            </p>
          )}
        </article>
      </div>
    </section>
  )
}

function ProviderSelect({
  label,
  providers,
  value,
  onChange,
  disabled,
}: {
  label: string
  providers: Providers | null
  value: string | null
  onChange: (id: string) => void
  disabled: boolean
}) {
  if (!providers || providers.providers.length === 0) return null
  return (
    <label className="flex flex-col gap-2 text-sm font-medium text-slate-700">
      {label}
      <select
        value={value ?? ''}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        className="rounded-lg bg-white px-3 py-2 text-sm font-normal text-slate-900 ring-1 ring-slate-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {providers.providers.map((provider) => (
          <option key={provider.id} value={provider.id} disabled={!provider.enabled}>
            {provider.label}
            {provider.enabled ? '' : ` (${provider.reason ?? 'unavailable'})`}
          </option>
        ))}
      </select>
    </label>
  )
}
