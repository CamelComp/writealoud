import { today as dayNow } from '../../../app/timeZone'
import { staffHref, type StaffAddress } from '../address'
import { useCostsT } from '../messages/costs'
import { SubTabs } from '../parts'
import { withParams } from '../study/filters'
import { FIELD, SECONDARY } from '../ui'
import { periods, readPeriod } from './period'
import { EDITING, readKind } from './services'

// The period and the kind of service are in the address, and Costs and Day by day share them.

/** The same part with other filters, from its first page. */
const hrefWith = (address: StaffAddress, changes: Record<string, string>) =>
  staffHref(address.tab, address.item, withParams(address, { page: '', ...changes }))

export function PeriodPicker({ address }: { address: StaffAddress }) {
  const t = useCostsT()
  const today = dayNow()
  const period = readPeriod(address.filters, today)
  const quick = periods(today)
  return (
    <div role="search" aria-label={t.period} className="flex flex-wrap items-center gap-3">
      {(['week', 'month', 'lastMonth'] as const).map((name) => {
        const { from, to } = quick[name]
        const on = from === period.from && to === period.to
        return (
          <a
            key={name}
            href={hrefWith(address, { from, to })}
            aria-current={on || undefined}
            className={`${SECONDARY} ${on ? 'border-accent! text-accent-strong!' : ''}`}
          >
            {t.periods[name]}
          </a>
        )
      })}
      {(['from', 'to'] as const).map((end) => (
        <label key={end} className="flex items-center gap-2 text-sm font-medium text-ink-2">
          {t[end]}
          <input
            type="date"
            value={period[end]}
            min={end === 'to' ? period.from : undefined}
            max={end === 'from' ? period.to : undefined}
            onChange={(event) => {
              const day = event.target.value
              if (day) window.location.hash = hrefWith(address, { ...period, [end]: day })
            }}
            className={FIELD}
          />
        </label>
      ))}
    </div>
  )
}

export function KindTabs({ address }: { address: StaffAddress }) {
  const t = useCostsT()
  const kind = readKind(address)
  return (
    <SubTabs
      label={t.byService}
      tabs={(['asr', 'llm'] as const).map((one) => ({
        name: t.services[one],
        href: hrefWith(address, { service: one === 'llm' ? EDITING : '' }),
        current: one === kind,
      }))}
    />
  )
}
