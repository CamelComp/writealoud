import { ArrowLeft } from 'lucide-react'
import { useT } from '../../../app/i18n'
import { staffHref, type StaffAddress } from '../address'
import { useFormat } from '../format'
import { useOverviewT } from '../messages/overview'
import { useStudyT } from '../messages/study'
import { Loading, Table } from '../parts'
import { FilterBar } from '../study/FilterBar'
import { readFilters, sharedFilters, withParams } from '../study/filters'
import { readList } from '../study/list'
import { Pager } from '../study/listing'
import { FIELD, LABEL, LINK, TD, TH } from '../ui'
import { useLoad } from '../useLoad'
import { OUTCOMES, listDictations, type Outcome } from './api'

/** Every recording that ended, the ones that were not saved too. */
export function DictationList({ address }: { address: StaffAddress }) {
  const { dictations: t, outcomes, outcomeNote } = useOverviewT()
  const { table } = useStudyT()
  const names = useT().levels
  const { moment, number } = useFormat()
  const asked = address.filters.get('outcome') as Outcome
  const outcome = OUTCOMES.includes(asked) ? asked : null
  const { page } = readList(address, ['last'], 'last')
  const found = useLoad(`dictations ${address.filters}`, (token, examples) =>
    listDictations(token, examples, readFilters(address.filters), outcome, page),
  )

  return (
    <div className="flex flex-col gap-4">
      <a
        href={staffHref('overview', null, sharedFilters(address.filters))}
        className={`${LINK} inline-flex items-center gap-1 self-start text-sm`}
      >
        <ArrowLeft aria-hidden className="size-4" />
        {t.back}
      </a>
      <h2 className="text-lg font-bold">{t.title}</h2>
      <p className="max-w-prose text-ink-2">{outcomeNote}</p>
      <FilterBar address={address} />
      <label className={`${LABEL} self-start`}>
        {t.outcome}
        <select
          value={outcome ?? ''}
          onChange={(event) => {
            const next = withParams(address, { outcome: event.target.value, page: '' })
            window.location.hash = staffHref('overview', 'dictations', next)
          }}
          className={FIELD}
        >
          <option value="">{t.any}</option>
          {OUTCOMES.map((one) => (
            <option key={one} value={one}>
              {outcomes[one]}
            </option>
          ))}
        </select>
      </label>
      <Loading from={found}>
        {({ dictations, total, page_size }) => (
          <div className="flex flex-col gap-3">
            {dictations.length === 0 ? (
              <p className="text-ink-2">{t.empty}</p>
            ) : (
              <Table label={t.title}>
                <thead>
                  <tr>
                    <th className={TH}>{t.ended}</th>
                    <th className={TH}>{table.participant}</th>
                    <th className={TH}>{t.level}</th>
                    <th className={TH}>{t.outcome}</th>
                    <th className={`${TH} text-right`}>{table.minutes}</th>
                    <th className={TH}>{t.document}</th>
                  </tr>
                </thead>
                <tbody>
                  {dictations.map((one, n) => (
                    <tr key={n}>
                      <td className={`${TD} whitespace-nowrap`}>{moment(one.ended_at)}</td>
                      <td className={`${TD} whitespace-nowrap`}>{one.participant_code}</td>
                      <td className={TD}>{names[one.level].name}</td>
                      <td className={TD}>{outcomes[one.outcome]}</td>
                      <td className={`${TD} text-right tabular-nums`}>
                        {number(one.speech_ms / 60_000, 1)}
                      </td>
                      <td className={TD}>
                        {one.document_id ? (
                          <a
                            href={staffHref(
                              'documents',
                              one.document_id,
                              sharedFilters(address.filters),
                            )}
                            aria-label={t.openOf(one.participant_code, moment(one.ended_at))}
                            className={LINK}
                          >
                            {table.open}
                          </a>
                        ) : (
                          <span className="text-ink-3">{t.unsaved}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
            <Pager address={address} page={page} size={page_size} total={total} />
          </div>
        )}
      </Loading>
    </div>
  )
}
