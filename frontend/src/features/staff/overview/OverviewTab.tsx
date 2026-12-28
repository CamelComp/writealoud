import { useEffect, type ReactNode } from 'react'
import { useT } from '../../../app/i18n'
import { staffHref, type StaffAddress } from '../address'
import { ExportButton } from '../exports/ExportButton'
import { useFormat } from '../format'
import { useOverviewT } from '../messages/overview'
import { useStudyT } from '../messages/study'
import { Intro, Loading, Table } from '../parts'
import { FilterBar } from '../study/FilterBar'
import { readFilters, sharedFilters, startOf, type StudyFilters } from '../study/filters'
import { Minutes } from '../study/listing'
import { LINK, PANEL, TD, TH } from '../ui'
import { useLoad } from '../useLoad'
import { OUTCOMES, readOverview, type Day, type Overview, type Spread } from './api'
import { Rows, TimeBars } from './charts'
import { DictationList } from './DictationList'
import { GroupsPanel } from './GroupsPanel'

const NUMBER = `${TD} text-right tabular-nums`
const NUMBER_TH = `${TH} text-right`

export function OverviewTab({ address }: { address: StaffAddress }) {
  if (address.item === 'dictations') return <DictationList address={address} />
  return <StudyOverview address={address} />
}

function StudyOverview({ address }: { address: StaffAddress }) {
  const t = useOverviewT()
  const filters = readFilters(address.filters)
  const shared = sharedFilters(address.filters)
  const found = useLoad(`overview ${shared}`, (token, examples) =>
    readOverview(token, examples, filters),
  )
  const { data, loading, reload } = found
  // The server counts words for a moment on each request; ask until it has them all.
  const uncounted = data?.uncounted ?? 0
  useEffect(() => {
    if (uncounted > 0 && !loading) reload()
  }, [uncounted, loading, reload])

  /** A list, with this page's filters and more. */
  const list = (tab: string, more: Record<string, string> = {}, item: string | null = null) => {
    const query = new URLSearchParams(shared)
    for (const [name, value] of Object.entries(more)) query.set(name, value)
    return staffHref(tab, item, query)
  }

  return (
    <div className="flex flex-col gap-4">
      <h2 className="sr-only">{t.title}</h2>
      <Intro action={<ExportButton address={address} />}>{t.intro}</Intro>
      <FilterBar address={address} />
      {/* Counting goes on in the background: what is on screen stays as it is. */}
      <Loading from={uncounted > 0 ? { ...found, loading: false } : found}>
        {(overview) => (
          <div className="flex flex-col gap-4">
            <Totals totals={overview.totals} list={list} />
            {overview.totals.recordings > 0 && (
              <>
                <Use overview={overview} filters={filters} list={list} />
                <div className="grid gap-4 lg:grid-cols-2">
                  <Levels levels={overview.levels} list={list} />
                  <Kept kept={overview.kept} uncounted={uncounted} list={list} />
                  <Editing spreads={overview.editing_ms} list={list} />
                  <Outcomes outcomes={overview.outcomes} byLevel={!!filters.level} list={list} />
                </div>
                {overview.groups.length > 0 && (
                  <GroupsPanel
                    groups={overview.groups}
                    href={(group) => list('overview', { group })}
                  />
                )}
              </>
            )}
            {overview.totals.recordings === 0 && (
              <>
                <p className="text-ink-2">{t.empty}</p>
                <Outcomes outcomes={overview.outcomes} byLevel={!!filters.level} list={list} />
              </>
            )}
          </div>
        )}
      </Loading>
    </div>
  )
}

type List = (tab: string, more?: Record<string, string>, item?: string | null) => string

function Totals({ totals, list }: { totals: Overview['totals']; list: List }) {
  const t = useOverviewT().totals
  const { number } = useFormat()
  const tiles: [string, ReactNode, string][] = [
    [t.participants, number(totals.participants), list('participants', { recorded: '1' })],
    [t.documents, number(totals.documents), list('documents')],
    [t.recordings, number(totals.recordings), list('documents', { sort: 'recordings' })],
    [
      t.minutes,
      <Minutes ms={totals.speech_ms} untimed={totals.untimed} />,
      list('documents', { sort: 'speech' }),
    ],
  ]
  return (
    <ul className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {tiles.map(([name, value, href]) => (
        <li key={name}>
          <a
            href={href}
            className={`${PANEL} flex h-full flex-col text-ink no-underline transition-colors duration-150 hover:border-line-strong hover:bg-sunken`}
          >
            <span className="text-sm text-ink-2 underline underline-offset-2">{name}</span>
            <span className="text-2xl font-bold [&_span]:text-sm [&_span]:font-normal">
              {value}
            </span>
          </a>
        </li>
      ))}
    </ul>
  )
}

function Panel({ title, note, children }: { title: string; note: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className={`${PANEL} flex min-w-0 flex-col gap-3`}>
      <div>
        <h3 className="font-bold">{title}</h3>
        <p className="max-w-prose text-sm text-ink-2">{note}</p>
      </div>
      {children}
    </section>
  )
}

function Use({
  overview: { days, by_week, totals },
  filters,
  list,
}: {
  overview: Overview
  filters: StudyFilters
  list: List
}) {
  const t = useOverviewT().use
  const { table } = useStudyT()
  const { day, shortDay, number } = useFormat()
  const date = (iso: string) => startOf(iso).toISOString()
  const name = ({ start }: Day) => (by_week ? t.week(day(date(start))) : day(date(start)))
  const title = by_week ? t.byWeek : t.byDay
  const used = days.filter((one) => one.recordings > 0)

  return (
    <Panel title={title} note={t.note(number(totals.recordings), number(totals.participants))}>
      {used.length > 1 ? (
        <TimeBars
          whole
          label={t.chart(title)}
          unit={table.recordings}
          hint={t.hint}
          format={number}
          bars={days.map((one) => ({
            name: shortDay(date(one.start)),
            value: one.recordings,
            detail: t.detail(
              name(one),
              number(one.recordings),
              number(one.participants),
              number(one.speech_ms / 60_000, 1),
            ),
          }))}
        />
      ) : (
        <p className="text-ink-2">{t.oneDay}</p>
      )}
      <details>
        <summary className="cursor-pointer text-sm font-medium text-accent-strong">
          {t.table}
        </summary>
        <div className="mt-2">
          <Table label={title}>
            <thead>
              <tr>
                <th className={TH}>{by_week ? t.weekOf : t.day}</th>
                <th className={NUMBER_TH}>{table.recordings}</th>
                <th className={NUMBER_TH}>{t.people}</th>
                <th className={NUMBER_TH}>{table.minutes}</th>
              </tr>
            </thead>
            <tbody>
              {used.map((one) => (
                <tr key={one.start}>
                  <td className={TD}>
                    <a
                      href={list('documents', period(one.start, by_week, filters))}
                      className={LINK}
                    >
                      {day(date(one.start))}
                    </a>
                  </td>
                  <td className={NUMBER}>{number(one.recordings)}</td>
                  <td className={NUMBER}>{number(one.participants)}</td>
                  <td className={NUMBER}>{number(one.speech_ms / 60_000, 1)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </div>
      </details>
    </Panel>
  )
}

/** The filters of a day or a week, inside the period already chosen. */
function period(start: string, week: boolean, { from, to }: StudyFilters) {
  const last = startOf(start)
  last.setDate(last.getDate() + (week ? 6 : 0))
  const two = (n: number) => String(n).padStart(2, '0')
  const end = `${last.getFullYear()}-${two(last.getMonth() + 1)}-${two(last.getDate())}`
  return { from: from > start ? from : start, to: to && to < end ? to : end }
}

function Levels({ levels, list }: { levels: Overview['levels']; list: List }) {
  const { levels: t, use } = useOverviewT()
  const names = useT().levels
  const { number } = useFormat()
  return (
    <Panel title={t.title} note={t.note}>
      <Rows
        as="bar"
        whole
        label={t.chart}
        unit={t.unit}
        empty=""
        format={number}
        rows={levels.map((one) => ({ name: names[one.level].name, value: one.versions }))}
      />
      <Table label={t.title}>
        <thead>
          <tr>
            <th className={TH}>{t.level}</th>
            <th className={NUMBER_TH}>{t.versions}</th>
            <th className={NUMBER_TH}>{t.recorded}</th>
            <th className={NUMBER_TH}>{use.people}</th>
          </tr>
        </thead>
        <tbody>
          {levels.map((one) => (
            <tr key={one.level}>
              <td className={TD}>
                <a href={list('documents', { level: String(one.level) })} className={LINK}>
                  {names[one.level].name}
                </a>
              </td>
              <td className={NUMBER}>{number(one.versions)}</td>
              <td className={NUMBER}>{number(one.recorded)}</td>
              <td className={NUMBER}>{number(one.participants)}</td>
            </tr>
          ))}
        </tbody>
      </Table>
    </Panel>
  )
}

function Kept({ kept, uncounted, list }: { kept: Spread[]; uncounted: number; list: List }) {
  const { kept: t, few } = useOverviewT()
  const { percent, number } = useFormat()
  const names = useT().levels
  return (
    <Panel title={t.title} note={t.note}>
      {uncounted > 0 && (
        <p role="status" className="text-sm font-medium text-ink-2">
          {t.counting(number(uncounted))}
        </p>
      )}
      <Rows
        as="range"
        label={t.chart}
        unit={t.unit}
        empty={few}
        max={1}
        format={percent}
        rows={kept.map((one) => ({ ...one, name: names[one.level].name, value: one.median }))}
      />
      <Spreads
        title={t.title}
        spreads={kept}
        sample={t.sample}
        columns={[
          [t.median, (one) => one.median],
          [t.low, (one) => one.low],
          [t.high, (one) => one.high],
        ]}
        format={percent}
        href={(level) => list('documents', { level })}
      />
    </Panel>
  )
}

function Editing({ spreads, list }: { spreads: Spread[]; list: List }) {
  const { editing: t, few } = useOverviewT()
  const { document: d } = useStudyT()
  const { number } = useFormat()
  const names = useT().levels
  const seconds = (ms: number) => number(ms / 1000, 1)
  return (
    <Panel
      title={t.title}
      note={
        <>
          {t.note}{' '}
          <a href={list('documents', { sort: 'slowest' })} className={LINK}>
            {t.slowest}
          </a>
        </>
      }
    >
      <Rows
        as="range"
        label={t.chart}
        unit={t.unit}
        empty={few}
        format={(value) => number(value, Number.isInteger(value) ? 0 : 1)}
        rows={spreads.map((one) => ({
          name: names[one.level].name,
          value: one.median && one.median / 1000,
          high: one.high && one.high / 1000,
        }))}
      />
      <Spreads
        title={t.title}
        spreads={spreads}
        sample={t.sample}
        columns={[
          [t.median, (one) => one.median],
          [t.p95, (one) => one.high],
        ]}
        format={(ms) => d.seconds(seconds(ms))}
      />
    </Panel>
  )
}

function Spreads({
  title,
  spreads,
  sample,
  columns,
  format,
  href,
}: {
  title: string
  spreads: Spread[]
  sample: string
  columns: [string, (one: Spread) => number | null][]
  format: (value: number) => string
  href?: (level: string) => string
}) {
  const { few, levels } = useOverviewT()
  const names = useT().levels
  const { number } = useFormat()
  return (
    <Table label={title}>
      <thead>
        <tr>
          <th className={TH}>{levels.level}</th>
          <th className={NUMBER_TH}>{sample}</th>
          {columns.map(([name]) => (
            <th key={name} className={NUMBER_TH}>
              {name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {spreads.map((one) => (
          <tr key={one.level}>
            <td className={TD}>
              {href ? (
                <a href={href(String(one.level))} className={LINK}>
                  {names[one.level].name}
                </a>
              ) : (
                names[one.level].name
              )}
            </td>
            <td className={NUMBER}>{number(one.sample)}</td>
            {columns.map(([name, read]) => {
              const value = read(one)
              return (
                <td key={name} className={NUMBER}>
                  {value === null ? <span className="text-ink-3">{few}</span> : format(value)}
                </td>
              )
            })}
          </tr>
        ))}
      </tbody>
    </Table>
  )
}

function Outcomes({
  outcomes,
  byLevel,
  list,
}: {
  outcomes: Overview['outcomes']
  byLevel: boolean
  list: List
}) {
  const { ended: t, outcomes: names, outcomeNote } = useOverviewT()
  const { number, percent } = useFormat()
  const total = OUTCOMES.reduce((sum, one) => sum + (outcomes[one] ?? 0), 0)
  return (
    <Panel title={t.title} note={`${outcomeNote} ${byLevel ? t.byLevel : ''}`}>
      {total === 0 ? (
        <p className="text-ink-2">{t.none}</p>
      ) : (
        <>
          <Rows
            as="bar"
            whole
            label={t.chart}
            unit={t.unit}
            empty=""
            format={number}
            rows={OUTCOMES.map((one) => ({ name: names[one], value: outcomes[one] ?? 0 }))}
          />
          <Table label={t.title}>
            <thead>
              <tr>
                <th className={TH}>{t.how}</th>
                <th className={NUMBER_TH}>{t.times}</th>
                <th className={NUMBER_TH}>{t.share(number(total))}</th>
              </tr>
            </thead>
            <tbody>
              {OUTCOMES.map((one) => (
                <tr key={one}>
                  <td className={TD}>
                    <a href={list('overview', { outcome: one }, 'dictations')} className={LINK}>
                      {names[one]}
                    </a>
                  </td>
                  <td className={NUMBER}>{number(outcomes[one] ?? 0)}</td>
                  <td className={NUMBER}>{percent((outcomes[one] ?? 0) / total)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </>
      )}
    </Panel>
  )
}
