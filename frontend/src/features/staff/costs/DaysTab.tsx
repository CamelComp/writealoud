import { today as dayNow } from '../../../app/timeZone'
import type { StaffAddress } from '../address'
import { useCostsT } from '../messages/costs'
import { Loading } from '../parts'
import { readList } from '../study/list'
import { Pager } from '../study/listing'
import { useLoad } from '../useLoad'
import { readCosts } from './api'
import { KindTabs, PeriodPicker } from './Filters'
import { readPeriod } from './period'
import { byDay, readKind } from './services'
import { Uses } from './Uses'

const PAGE = 20

/** What each service was used for on each day, the latest first. */
export function DaysTab({ address }: { address: StaffAddress }) {
  const t = useCostsT()
  const period = readPeriod(address.filters, dayNow())
  const kind = readKind(address)
  const found = useLoad(`costs ${period.from} ${period.to}`, (token, examples) =>
    readCosts(token, examples, period),
  )
  return (
    <div className="flex flex-col gap-4">
      <h2 className="sr-only">{t.eachDay}</h2>
      <PeriodPicker address={address} />
      <KindTabs address={address} />
      <Loading from={found}>
        {(costs) => {
          const lines = byDay(costs, kind).sort((a, b) => b.use.day.localeCompare(a.use.day))
          if (!lines.length) return <p className="text-ink-2">{t.emptyKind}</p>
          // A page past the end, from an old address, is the last one.
          const page = Math.min(
            readList(address, ['day'], 'day').page,
            Math.ceil(lines.length / PAGE),
          )
          return (
            <div className="flex flex-col gap-3">
              <Uses
                label={t.eachDay}
                kind={kind}
                lines={lines.slice((page - 1) * PAGE, page * PAGE)}
                byDay
              />
              <Pager address={address} page={page} size={PAGE} total={lines.length} />
            </div>
          )
        }}
      </Loading>
    </div>
  )
}
