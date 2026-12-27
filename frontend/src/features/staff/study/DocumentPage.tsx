import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import { useT } from '../../../app/i18n'
import { Paragraphs } from '../../write/Paragraphs'
import { staffHref, type StaffAddress } from '../address'
import { useExamples } from '../examples'
import { useFormat } from '../format'
import { useStudyT } from '../messages/study'
import { Loading, Table, TimeZoneNote } from '../parts'
import { LINK, PANEL, TD, TH } from '../ui'
import { useLoad } from '../useLoad'
import { Changes, Comparison } from './Changes'
import { useVersionNames } from './versionNames'
import { openDocument, type Recording, type StudyDocument, type Version } from './api'

/** One participant's document, read only: every version side by side, and each recording. */
export function DocumentPage({ id, address }: { id: string; address: StaffAddress }) {
  const t = useStudyT().document
  const found = useLoad(`document ${id}`, (token, examples) => openDocument(token, examples, id))
  return (
    <div className="flex flex-col gap-6">
      <a
        href={staffHref('documents', null, address.filters)}
        className={`${LINK} inline-flex items-center gap-1.5 self-start text-sm`}
      >
        <ArrowLeft aria-hidden className="size-4" />
        {t.back}
      </a>
      <Loading from={found}>
        {(document) => (
          <div className="flex flex-col gap-8">
            <About document={document} />
            <Versions document={document} />
            <Changes document={document} />
            <Comparison document={document} />
            <Recordings recordings={document.recordings} />
            <FirstAnswers recordings={document.recordings} />
          </div>
        )}
      </Loading>
    </div>
  )
}

function About({ document }: { document: StudyDocument }) {
  const examples = useExamples()
  const t = useStudyT().document
  const { levels } = useT()
  const { moment } = useFormat()
  const facts = [
    [t.title, document.title || t.untitled],
    [t.created, moment(document.created_at)],
    [t.changed, moment(document.updated_at)],
    [t.onScreen, levels[document.level].name],
  ]
  return (
    <header>
      <h2 className="text-xl font-bold">{t.heading(document.participant_code)}</h2>
      {!examples && <p className="mt-1 text-sm text-ink-2">{t.logged}</p>}
      <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-2 text-sm">
        {facts.map(([name, value]) => (
          <div key={name}>
            <dt className="text-ink-3">{name}</dt>
            <dd className="font-medium">{value}</dd>
          </div>
        ))}
      </dl>
    </header>
  )
}

function Versions({ document }: { document: StudyDocument }) {
  const t = useStudyT().document
  const nameOf = useVersionNames()
  const [hidden, setHidden] = useState<Version['id'][]>([])
  const shown = document.versions.filter(({ id }) => !hidden.includes(id))
  return (
    <section aria-labelledby="versions-title">
      <h3 id="versions-title" className="text-lg font-semibold">
        {t.versions}
      </h3>
      <p className="mt-1 max-w-prose text-sm text-ink-2">{t.versionsNote}</p>
      <fieldset className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
        <legend className="sr-only">{t.show}</legend>
        {document.versions.map(({ id }) => (
          <label key={id} className="flex items-center gap-2 font-medium text-ink-2">
            <input
              type="checkbox"
              checked={!hidden.includes(id)}
              onChange={(event) =>
                setHidden((now) =>
                  event.target.checked ? now.filter((other) => other !== id) : [...now, id],
                )
              }
              className="size-4 accent-accent"
            />
            {nameOf(id).name}
          </label>
        ))}
      </fieldset>
      <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))] gap-3">
        {shown.map((version) => {
          const { name, note } = nameOf(version.id)
          return (
            <article key={version.id} aria-label={name} className={PANEL}>
              <h4 className="font-semibold">{name}</h4>
              <p className="text-sm text-ink-3">{note}</p>
              {version.recordings < document.recordings.length && (
                <p className="text-sm text-ink-3">
                  {t.partial(version.recordings, document.recordings.length)}
                </p>
              )}
              <div className="mt-3 flex max-w-prose flex-col gap-3 text-sm leading-relaxed whitespace-pre-line">
                {version.text.trim() ? (
                  <Paragraphs text={version.text} />
                ) : (
                  <p className="text-ink-3">{t.nothing}</p>
                )}
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}

function Recordings({ recordings }: { recordings: Recording[] }) {
  const t = useStudyT().document
  const { levels } = useT()
  const { moment, number } = useFormat()
  const seconds = (ms: number | null) =>
    ms === null ? <span className="text-ink-3">{t.unknown}</span> : t.seconds(number(ms / 1000, 1))
  const known = (value: string | null) => value ?? <span className="text-ink-3">{t.unknown}</span>
  return (
    <section aria-labelledby="recordings-title">
      <h3 id="recordings-title" className="mb-3 text-lg font-semibold">
        {t.recordings}
      </h3>
      <Table label={t.recordings}>
        <thead>
          <tr>
            {['#', t.time, t.level, t.duration, t.editTime, t.asr, t.llm, t.prompt, t.madeBy].map(
              (name) => (
                <th key={name} className={TH}>
                  {name}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {recordings.map((r, i) => (
            <tr key={r.id}>
              <td className={`${TD} tabular-nums`}>{i + 1}</td>
              <td className={`${TD} whitespace-nowrap`}>
                {moment(r.created_at)}
                {r.incomplete && <span className="block text-ink-3">{t.dropped}</span>}
              </td>
              <td className={TD}>
                {levels[r.level].name}
                {r.style && <span className="block text-ink-3">{r.style}</span>}
              </td>
              <td className={`${TD} tabular-nums`}>{seconds(r.speech_ms)}</td>
              <td className={`${TD} tabular-nums`}>{seconds(r.llm_latency_ms)}</td>
              <td className={TD}>{known(r.asr_model)}</td>
              <td className={TD}>{known(r.llm_model)}</td>
              <td className={TD}>{known(r.prompt_version)}</td>
              <td className={TD}>
                {r.versions.map(({ level, model, prompt_version }) => (
                  <span key={level} className="block">
                    {levels[level].name}: {model ? `${model}, ${prompt_version}` : t.unknown}
                  </span>
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
      <div className="mt-2">
        <TimeZoneNote />
      </div>
    </section>
  )
}

/** Where the AI's first output is no longer the text, both, each with its name. */
function FirstAnswers({ recordings }: { recordings: Recording[] }) {
  const t = useStudyT().document
  const { levels } = useT()
  const changed = recordings
    .map((recording, i) => ({ recording, n: i + 1 }))
    .filter(({ recording: r }) => r.ai_text !== null && r.ai_text !== r.current_text)
  if (!changed.length) return null
  return (
    <section aria-labelledby="first-title">
      <h3 id="first-title" className="text-lg font-semibold">
        {t.first}
      </h3>
      <p className="mt-1 max-w-prose text-sm text-ink-2">{t.firstNote}</p>
      <ul className="mt-3 flex flex-col gap-3">
        {changed.map(({ recording: r, n }) => (
          <li key={r.id} className="grid gap-3 sm:grid-cols-2">
            {(
              [
                [t.firstAnswer(n), r.ai_text],
                [t.now(n), r.current_text],
              ] as const
            ).map(([name, text]) => (
              <article key={name} aria-label={name} className={PANEL}>
                <h4 className="font-semibold">{name}</h4>
                <p className="text-sm text-ink-3">{t.sameLevel(levels[r.level].name)}</p>
                <div className="mt-3 flex max-w-prose flex-col gap-3 text-sm leading-relaxed">
                  {text?.trim() ? (
                    <Paragraphs text={text} />
                  ) : (
                    <p className="text-ink-3">{t.nothing}</p>
                  )}
                </div>
              </article>
            ))}
          </li>
        ))}
      </ul>
    </section>
  )
}
