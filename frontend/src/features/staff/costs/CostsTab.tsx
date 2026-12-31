import { TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { staffHref, type StaffAddress } from '../address'
import { startOf, timeZone, today as dayNow } from '../../../app/timeZone'
import { useFormat } from '../format'
import { useCostsT } from '../messages/costs'
import { TimeBars } from '../overview/charts'
import { Alert, Loading, Table } from '../parts'
import { FIELD, LABEL, PANEL, SECONDARY, TD, TH } from '../ui'
import { useLoad } from '../useLoad'
import { addUp, readCosts, type Costs, type Total, type Use } from './api'
import { daysIn, periods, readPeriod, type Period } from './period'

const NUMBER = `${TD} text-right tabular-nums`
const NUMBER_TH = `${TH} text-right`

/** What the paid services were used for in a period, and what it is thought to have cost. */
export function CostsTab({ address }: { address: StaffAddress }) {
  const t = useCostsT()
  const today = dayNow()
  const period = readPeriod(address.filters, today)
  const found = useLoad(`costs ${period.from} ${period.to}`, (token, examples) =>
    readCosts(token, examples, period),
  )
  const href = (next: Period) => staffHref('services', 'costs', { ...next })
  const quick = periods(today)

  return (
    <div className="flex flex-col gap-4">
      <h2 className="sr-only">{t.title}</h2>
      <p className="max-w-prose text-ink-2">{t.intro}</p>
      <div role="search" aria-label={t.period} className="flex flex-col gap-2">
        <div className="flex flex-wrap items-end gap-3">
          {(['week', 'month', 'lastMonth'] as const).map((name) => {
            const { from, to } = quick[name]
            const on = from === period.from && to === period.to
            return (
              <a
                key={name}
                href={href(quick[name])}
                aria-current={on || undefined}
                className={`${SECONDARY} ${on ? 'border-accent! text-accent-strong!' : ''}`}
              >
                {t.periods[name]}
              </a>
            )
          })}
          {(['from', 'to'] as const).map((end) => (
            <label key={end} className={LABEL}>
              {t[end]}
              <input
                type="date"
                value={period[end]}
                min={end === 'to' ? period.from : undefined}
                max={end === 'from' ? period.to : undefined}
                onChange={(event) => {
                  const day = event.target.value
                  if (day) window.location.hash = href({ ...period, [end]: day })
                }}
                className={FIELD}
              />
            </label>
          ))}
        </div>
        <p className="text-sm text-ink-3">{t.zone(timeZone())}</p>
      </div>
      <Loading from={found}>{(costs) => <Report costs={costs} period={period} />}</Loading>
    </div>
  )
}

function Report({
  costs: { rows, month, prices_invalid },
  period,
}: {
  costs: Costs
  period: Period
}) {
  const t = useCostsT()
  const { usd, number } = useFormat()
  const [all] = addUp(rows, () => '')
  const kinds = addUp(rows, (row) => `${row.service} ${row.provider} ${row.model} ${row.origin}`)
  kinds.sort((a, b) => b.cost_usd - a.cost_usd || b.uses - a.uses)
  const priceless = [...new Set(rows.filter((row) => row.unpriced).map((row) => row.model))]

  return (
    <div className="flex flex-col gap-4">
      {prices_invalid && <Alert>{t.invalid}</Alert>}
      {!prices_invalid && priceless.length > 0 && (
        <p className="flex max-w-prose items-start gap-2 text-sm text-ink-2">
          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          {t.noPrice(priceless.join(', '))}
        </p>
      )}
      <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Tile name={t.inPeriod}>{all ? <Cost of={all} /> : usd(0)}</Tile>
        <Tile name={t.thisMonth}>{month.uses ? <Cost of={month} /> : usd(0)}</Tile>
        <Tile name={t.audio}>{number((all?.audio_ms ?? 0) / 60_000, 1)}</Tile>
        <Tile name={t.edits}>
          {number(rows.reduce((sum, row) => sum + (row.service === 'llm' ? row.uses : 0), 0))}
        </Tile>
      </dl>
      {!all ? (
        <p className="text-ink-2">{t.empty}</p>
      ) : (
        <>
          <Days rows={rows} period={period} />
          <section aria-label={t.withWhat} className="flex flex-col gap-2">
            <h3 className="font-bold">{t.withWhat}</h3>
            <Uses label={t.withWhat} rows={kinds} total={all} />
            <p className="max-w-prose text-sm text-ink-2">{t.unmeasuredNote}</p>
          </section>
          <details>
            <summary className="cursor-pointer text-sm font-medium text-accent-strong">
              {t.eachDay}
            </summary>
            <div className="mt-2">
              <Uses label={t.eachDay} rows={rows} byDay />
            </div>
          </details>
        </>
      )}
    </div>
  )
}

function Tile({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className={PANEL}>
      <dt className="text-sm text-ink-2">{name}</dt>
      <dd className="text-2xl font-bold [&_span]:text-sm [&_span]:font-normal">{children}</dd>
    </div>
  )
}

/** The cost, and how many uses are missing from it. */
function Cost({ of }: { of: Total }) {
  const t = useCostsT()
  const { usd, number } = useFormat()
  const missing = of.unpriced + of.unmeasured
  if (missing === of.uses) return <span className="text-ink-3">{t.noCost}</span>
  return (
    <>
      {usd(of.cost_usd)}
      {missing > 0 && <span className="block text-ink-3">{t.missing(number(missing))}</span>}
    </>
  )
}

function Days({ rows, period }: { rows: Use[]; period: Period }) {
  const t = useCostsT()
  const { usd, day, shortDay, number } = useFormat()
  const byDay = new Map(addUp(rows, (row) => row.day).map((row) => [row.day, row]))
  const date = (iso: string) => startOf(iso).toISOString()
  const paid = [...byDay.values()].filter((row) => row.cost_usd > 0)
  return (
    <section aria-label={t.perDay} className={`${PANEL} flex min-w-0 flex-col gap-3`}>
      <h3 className="font-bold">{t.perDay}</h3>
      {paid.length > 1 ? (
        <TimeBars
          label={t.chart}
          unit={t.unit}
          hint={t.hint}
          format={usd}
          bars={daysIn(period).map((one) => {
            const use = byDay.get(one)
            return {
              name: shortDay(date(one)),
              value: use?.cost_usd ?? 0,
              detail: t.detail(day(date(one)), usd(use?.cost_usd ?? 0), number(use?.uses ?? 0)),
            }
          })}
        />
      ) : (
        <p className="text-ink-2">{t.oneDay}</p>
      )}
    </section>
  )
}

function Uses({
  label,
  rows,
  total,
  byDay = false,
}: {
  label: string
  rows: Use[]
  total?: Use
  byDay?: boolean
}) {
  const t = useCostsT()
  const { day, number } = useFormat()
  const counts = (row: Use) => (
    <>
      <td className={NUMBER}>{number(row.uses)}</td>
      <td className={NUMBER}>{number(row.guests)}</td>
      <td className={NUMBER}>{number(row.cancelled + row.failed)}</td>
      <td className={NUMBER}>{row.audio_ms ? number(row.audio_ms / 60_000, 1) : '–'}</td>
      <td className={NUMBER}>{row.input_tokens ? number(row.input_tokens) : '–'}</td>
      <td className={NUMBER}>{row.output_tokens ? number(row.output_tokens) : '–'}</td>
      <td className={NUMBER}>
        <Cost of={row} />
      </td>
    </>
  )
  return (
    <Table label={label}>
      <thead>
        <tr>
          {byDay && <th className={TH}>{t.day}</th>}
          <th className={TH}>{t.service}</th>
          <th className={TH}>{t.model}</th>
          <th className={TH}>{t.origin}</th>
          {[t.uses, t.guests, t.cut, t.minutes, t.tokensIn, t.tokensOut, t.cost].map((name) => (
            <th key={name} className={NUMBER_TH}>
              {name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={`${row.day} ${row.service} ${row.provider} ${row.model} ${row.origin}`}>
            {byDay && (
              <td className={`${TD} whitespace-nowrap`}>{day(startOf(row.day).toISOString())}</td>
            )}
            <td className={TD}>{t.services[row.service]}</td>
            <td className={TD}>{row.model}</td>
            <td className={TD}>{t.origins[row.origin]}</td>
            {counts(row)}
          </tr>
        ))}
        {total && (
          <tr className="font-semibold">
            <td className={TD} colSpan={3}>
              {t.total}
            </td>
            {counts(total)}
          </tr>
        )}
      </tbody>
    </Table>
  )
}
