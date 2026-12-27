import { useState, type ReactNode } from 'react'
import { useFormat } from '../format'
import { useStudyT } from '../messages/study'
import { Loading, Table } from '../parts'
import { FIELD, LABEL, PANEL, TD, TH } from '../ui'
import { useLoad } from '../useLoad'
import { compareVersions, type Measures, type Run, type StudyDocument, type VersionId } from './api'
import { useVersionNames } from './versionNames'

// What the AI, or the person, changed. The measures are defined in docs/analysis-measures.md.

/** Each version against what was said. */
export function Changes({ document }: { document: StudyDocument }) {
  const t = useStudyT().changes
  const nameOf = useVersionNames()
  if (!document.changes.length) return null
  return (
    <section aria-labelledby="changes-title">
      <h3 id="changes-title" className="text-lg font-semibold">
        {t.title}
      </h3>
      <p className="mt-1 mb-3 max-w-prose text-sm text-ink-2">{t.note}</p>
      <MeasuresTable
        label={t.title}
        rows={document.changes.map((change) => ({
          id: change.version,
          name: nameOf(change.version).name,
          note:
            change.recordings < document.recordings.length
              ? t.only(change.recordings, document.recordings.length)
              : null,
          measures: change,
        }))}
      />
    </section>
  )
}

function MeasuresTable({
  label,
  rows,
}: {
  label: string
  rows: { id: string; name: string; note: string | null; measures: Measures }[]
}) {
  const t = useStudyT().changes
  const { number, percent } = useFormat()
  const heads = [
    t.before,
    t.after,
    t.kept,
    t.keptShare,
    t.removed,
    t.added,
    t.sentences,
    t.perSentence,
    t.hesitations,
  ]
  return (
    <Table label={label}>
      <thead>
        <tr>
          <th className={TH}>{t.version}</th>
          {heads.map((head) => (
            <th key={head} className={`${TH} text-right`}>
              {head}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(({ id, name, note, measures: m }) => (
          <tr key={id}>
            <th scope="row" className={`${TD} text-left font-medium`}>
              {name}
              {note && <span className="block font-normal text-ink-3">{note}</span>}
            </th>
            {[
              number(m.words_before),
              number(m.words_after),
              number(m.kept),
              m.kept_share === null ? '–' : percent(m.kept_share),
              number(m.removed),
              number(m.added),
              number(m.sentences_after),
              m.words_per_sentence === null ? '–' : number(m.words_per_sentence, 1),
              t.of(m.hesitations_removed, m.hesitations_before),
            ].map((value, i) => (
              <td key={heads[i]} className={`${TD} text-right whitespace-nowrap tabular-nums`}>
                {value}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </Table>
  )
}

/** Any two versions as one text, with what left and what came marked by color and by shape. */
export function Comparison({ document }: { document: StudyDocument }) {
  const t = useStudyT().changes
  const nameOf = useVersionNames()
  const ids = document.versions.map(({ id }) => id)
  const [before, setBefore] = useState<VersionId>('said')
  const [after, setAfter] = useState<VersionId>(() => {
    const onScreen = `${document.level}` as VersionId
    return ids.includes(onScreen) ? onScreen : ids[ids.length - 1]
  })
  if (ids.length < 2) return null
  const select = (label: string, value: VersionId, set: (id: VersionId) => void) => (
    <label className={LABEL}>
      {label}
      <select
        value={value}
        onChange={(event) => set(event.target.value as VersionId)}
        className={FIELD}
      >
        {ids.map((id) => (
          <option key={id} value={id}>
            {nameOf(id).name}
          </option>
        ))}
      </select>
    </label>
  )
  return (
    <section aria-labelledby="comparison-title">
      <h3 id="comparison-title" className="text-lg font-semibold">
        {t.comparison}
      </h3>
      <p className="mt-1 max-w-prose text-sm text-ink-2">{t.comparisonNote}</p>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        {select(t.from, before, setBefore)}
        {select(t.to, after, setAfter)}
        <p className="flex flex-wrap gap-x-4 py-1.5 text-sm">
          <Marked kind="out">{t.left}</Marked>
          <Marked kind="in">{t.came}</Marked>
        </p>
      </div>
      <div className="mt-3">
        {before === after ? (
          <p className="text-ink-2">{t.same}</p>
        ) : (
          <Compared
            document={document}
            before={before}
            after={after}
            name={`${nameOf(before).name} → ${nameOf(after).name}`}
          />
        )}
      </div>
    </section>
  )
}

function Compared({
  document,
  before,
  after,
  name,
}: {
  document: StudyDocument
  before: VersionId
  after: VersionId
  name: string
}) {
  const { changes: t, document: d } = useStudyT()
  const found = useLoad(`comparison ${document.id} ${before} ${after}`, (token, examples) =>
    compareVersions(token, examples, document.id, before, after),
  )
  return (
    <Loading from={found}>
      {({ measures, parts }) => (
        <div className="flex flex-col gap-3">
          <MeasuresTable label={name} rows={[{ id: name, name, note: null, measures }]} />
          {parts.some((part) => part.recording !== null) &&
            parts.length < document.recordings.length && (
              <p className="text-sm text-ink-2">
                {t.compared(parts.length, document.recordings.length)}
              </p>
            )}
          {parts.map((part, i) => (
            <article key={i} aria-label={part.recording ? t.recording(part.recording) : name}>
              <div className={PANEL}>
                {part.recording !== null && document.recordings.length > 1 && (
                  <h4 className="mb-2 text-sm font-semibold text-ink-2">
                    {t.recording(part.recording)}
                  </h4>
                )}
                <p className="max-w-[75ch] leading-loose whitespace-pre-line">
                  {part.runs.length === 0 && <span className="text-ink-3">{d.nothing}</span>}
                  {part.runs.map((run, n) => (
                    <Marked key={n} kind={run.kind}>
                      {run.text}
                    </Marked>
                  ))}
                </p>
              </div>
            </article>
          ))}
        </div>
      )}
    </Loading>
  )
}

/** Struck through or underlined, as well as colored: it can be told apart without color, and in
    print. */
function Marked({ kind, children }: { kind: Run['kind']; children: ReactNode }) {
  if (kind === 'out')
    return (
      <del className="rounded-sm bg-danger-soft text-danger-ink line-through decoration-2 print:bg-transparent">
        {children}
      </del>
    )
  if (kind === 'in')
    return (
      <ins className="rounded-sm bg-accent-soft font-medium text-accent-strong underline decoration-2 underline-offset-4 print:bg-transparent">
        {children}
      </ins>
    )
  return <>{children}</>
}
