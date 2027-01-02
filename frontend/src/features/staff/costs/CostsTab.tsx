import { TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { startOf, today as dayNow } from '../../../app/timeZone'
import type { StaffAddress } from '../address'
import { useFormat } from '../format'
import { Hint } from '../Hint'
import { useCostsT } from '../messages/costs'
import { TimeBars } from '../overview/charts'
import { Alert, Loading } from '../parts'
import { PANEL } from '../ui'
import { useLoad } from '../useLoad'
import { coveredThisMonth } from './allowance'
import { addUp, readCosts, readHistory, type Costs, type Use } from './api'
import { KindTabs, PeriodPicker } from './Filters'
import { daysIn, readPeriod, type Period } from './period'
import { byService, readKind, totalOf } from './services'
import { Cost, Uses } from './Uses'

/** What the paid services were used for in a period, and what it is thought to have cost. */
export function CostsTab({ address }: { address: StaffAddress }) {
  const t = useCostsT()
  const today = dayNow()
  const period = readPeriod(address.filters, today)
  const found = useLoad(`costs ${period.from} ${period.to}`, (token, examples) =>
    readCosts(token, examples, period),
  )
  // All of it, for what is free: a credit does not start again each month.
  const history = useLoad(`history ${today}`, readHistory)
  return (
    <div className="flex flex-col gap-4">
      <h2 className="sr-only">{t.title}</h2>
      <PeriodPicker address={address} />
      <Loading from={found}>
        {(costs) => (
          <Report costs={costs} period={period} address={address} history={history.data} />
        )}
      </Loading>
    </div>
  )
}

function Report({
  costs,
  period,
  address,
  history,
}: {
  costs: Costs
  period: Period
  address: StaffAddress
  history: Use[] | null
}) {
  const t = useCostsT()
  const { usd, number } = useFormat()
  const { rows, month, prices_invalid } = costs
  const [all] = addUp(rows, () => '')
  const kind = readKind(address)
  const covered = history ? coveredThisMonth(history, dayNow()) : 0
  // As the price table on the server names them.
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
        <Tile name={t.thisMonth}>
          <Cost of={month} />
          {covered > 0 && (
            <span className="block text-ink-2 [&_button]:text-left">
              <Hint text={t.coveredNote}>{t.covered(usd(covered))}</Hint>
            </span>
          )}
        </Tile>
        <Tile name={t.audio}>{number((all?.audio_ms ?? 0) / 60_000, 1)}</Tile>
        <Tile name={t.edits}>
          {number(rows.reduce((sum, row) => sum + (row.service === 'llm' ? row.uses : 0), 0))}
        </Tile>
      </dl>
      {all ? <Days rows={rows} period={period} /> : <p className="text-ink-2">{t.empty}</p>}
      <section aria-label={t.byService} className="flex flex-col gap-3">
        <h3 className="font-bold">{t.byService}</h3>
        <KindTabs address={address} />
        <Uses
          label={t.services[kind]}
          kind={kind}
          lines={byService(costs, kind)}
          total={totalOf(costs, kind)}
          history={history}
        />
      </section>
    </div>
  )
}

function Tile({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className={PANEL}>
      <dt className="text-sm text-ink-2">{name}</dt>
      <dd className="text-2xl font-bold [&>span.block]:text-sm [&>span.block]:font-normal">
        {children}
      </dd>
    </div>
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
