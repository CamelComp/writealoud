import type { ReactNode } from 'react'
import { startOf, today as dayNow } from '../../../app/timeZone'
import { useFormat } from '../format'
import { Hint } from '../Hint'
import { useCostsT } from '../messages/costs'
import { Table } from '../parts'
import { TD, TH } from '../ui'
import { allowanceOf, freeUse } from './allowance'
import type { Sum, Total, Use } from './api'
import { costPerHour, type Kind, type ServiceLine } from './services'

const NUMBER = `${TD} text-right whitespace-nowrap tabular-nums`
// Long names take two lines before the table has to scroll.
const NUMBER_TH = `${TH} text-right align-bottom whitespace-normal!`
const CHIP = 'rounded-full px-2 py-0.5 text-xs font-medium'

/** The cost. How many uses are missing from it, and why, is in a tooltip. */
export function Cost({ of }: { of: Total }) {
  const t = useCostsT()
  const { usd, number } = useFormat()
  const missing = of.unpriced + of.unmeasured
  if (!missing) return usd(of.cost_usd)
  const why = [
    `${t.missing(number(missing))}.`,
    of.unpriced > 0 && t.unpricedNote,
    of.unmeasured > 0 && t.unmeasuredNote,
  ]
  return (
    <Hint text={why.filter(Boolean).join(' ')}>
      {missing === of.uses ? <span className="text-ink-3">{t.noCost}</span> : usd(of.cost_usd)}
    </Hint>
  )
}

/** How much of what a service gives for free is gone. */
function Free({ provider, history }: { provider: string; history: Use[] | null }) {
  const t = useCostsT()
  const { usd, number } = useFormat()
  const allowance = allowanceOf(provider)
  if (allowance === undefined) return '–'
  if (allowance === null)
    return <Hint text={provider === 'openai' ? t.freeOpenAI : t.freeNone}>{t.none}</Hint>
  const free = history && freeUse(provider, history, dayNow())
  const hours = (value: number) => t.hours(number(value, 1))
  if ('hours' in allowance) {
    const limit = hours(allowance.hours)
    return (
      <Hint text={t.freeHours(limit, free ? hours(free.used) : '–')}>
        {free ? t.of(hours(Math.min(free.used, allowance.hours)), limit) : limit}
      </Hint>
    )
  }
  const limit = usd(allowance.credit)
  return (
    <Hint text={t.freeCredit(limit, free ? usd(free.used) : '–')}>
      {free ? t.of(usd(Math.min(free.used, allowance.credit)), limit) : limit}
    </Hint>
  )
}

/** One line for each service, with the counts that make sense for its kind. */
export function Uses({
  label,
  kind,
  lines,
  total,
  byDay = false,
  history,
}: {
  label: string
  kind: Kind
  lines: ServiceLine[]
  total?: Sum
  byDay?: boolean
  /** All the use there was, to say how much of what is free is gone. */
  history?: Use[] | null
}) {
  const t = useCostsT()
  const { day, number, usd } = useFormat()
  const columns: [name: string, value: (use: Sum) => ReactNode][] =
    kind === 'asr'
      ? [
          [t.recordings, (use) => number(use.uses)],
          [t.guests, (use) => number(use.guests)],
          [t.minutes, (use) => number(use.audio_ms / 60_000, 1)],
          [t.cut, (use) => number(use.cancelled + use.failed)],
          [t.cost, (use) => <Cost of={use} />],
          [
            t.perHour,
            (use) => {
              const cost = costPerHour(use)
              return cost === null ? '–' : usd(cost)
            },
          ],
        ]
      : [
          [t.textEdits, (use) => number(use.uses)],
          [t.recorded, (use) => number(use.recorded)],
          [t.otherLevel, (use) => number(use.uses - use.recorded)],
          [t.guests, (use) => number(use.guests)],
          [t.tokensIn, (use) => number(use.input_tokens)],
          [t.tokensOut, (use) => number(use.output_tokens)],
          [t.cut, (use) => number(use.cancelled + use.failed)],
          [t.cost, (use) => <Cost of={use} />],
        ]
  const cells = (use: Sum) =>
    columns.map(([name, value]) => (
      <td key={name} className={NUMBER}>
        {value(use)}
      </td>
    ))
  return (
    <Table label={label}>
      <thead>
        <tr>
          {byDay && <th className={`${TH} align-bottom`}>{t.day}</th>}
          <th className={`${TH} align-bottom`}>{t.service}</th>
          {columns.map(([name]) => (
            <th key={name} className={NUMBER_TH}>
              {name}
            </th>
          ))}
          {history !== undefined && <th className={NUMBER_TH}>{t.free}</th>}
        </tr>
      </thead>
      <tbody>
        {lines.map(({ id, name, isDefault, disabled, use }) => (
          <tr key={`${use.day} ${id}`}>
            {byDay && (
              <td className={`${TD} whitespace-nowrap`}>{day(startOf(use.day).toISOString())}</td>
            )}
            <td className={`${TD} whitespace-nowrap`}>
              {name}
              {!byDay && isDefault && (
                <span className={`${CHIP} ml-2 bg-accent-soft text-accent-strong`}>
                  {t.isDefault}
                </span>
              )}
              {!byDay && disabled && (
                <span className={`${CHIP} ml-2 bg-sunken text-ink-2`}>{t.disabled}</span>
              )}
            </td>
            {cells(use)}
            {history !== undefined && (
              <td className={NUMBER}>
                <Free provider={use.provider} history={history} />
              </td>
            )}
          </tr>
        ))}
        {total && (
          <tr className="font-semibold">
            <td className={TD}>{t.total}</td>
            {cells(total)}
            {history !== undefined && <td />}
          </tr>
        )}
      </tbody>
    </Table>
  )
}
