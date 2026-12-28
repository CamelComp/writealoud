import { staffHref, type StaffAddress } from '../address'
import { ExportButton } from '../exports/ExportButton'
import { useFormat } from '../format'
import { useGroupsT } from '../messages/groups'
import { useStudyT } from '../messages/study'
import { Intro, Loading, Table } from '../parts'
import { LINK, TD, TH } from '../ui'
import { useLoad } from '../useLoad'
import { listParticipants, type ParticipantSort } from './api'
import { FilterBar } from './FilterBar'
import { readFilters, sharedFilters, withParams } from './filters'
import { readList } from './list'
import { LevelNames, Minutes, Pager, SortTh } from './listing'

const SORTS: ParticipantSort[] = ['code', 'first', 'last', 'documents', 'recordings', 'speech']

export function ParticipantsTab({ address }: { address: StaffAddress }) {
  const { participants: t, table } = useStudyT()
  const { now } = useGroupsT()
  const { moment, number } = useFormat()
  const filters = readFilters(address.filters)
  const query = readList(address, SORTS, 'last')
  const recorded = address.filters.get('recorded') === '1'
  // A period, a level or a group already leaves out who has nothing in it.
  const implied = Boolean(filters.from || filters.to || filters.level || filters.group)
  const found = useLoad(`participants ${address.filters}`, (token, examples) =>
    listParticipants(token, examples, filters, query, recorded),
  )
  const sorting = { address, query }

  return (
    <div className="flex flex-col gap-4">
      <h2 className="sr-only">{t.title}</h2>
      <Intro action={<ExportButton address={address} />}>{t.intro}</Intro>
      <FilterBar address={address} />
      <label className="flex items-center gap-2 self-start text-sm font-medium text-ink-2">
        <input
          type="checkbox"
          checked={recorded || implied}
          disabled={implied}
          onChange={(event) => {
            const recorded = event.target.checked ? '1' : ''
            const next = withParams(address, { recorded, page: '' })
            window.location.hash = staffHref(address.tab, null, next)
          }}
          className="size-4 accent-accent"
        />
        {t.recorded}
      </label>
      <Loading from={found}>
        {({ participants, total, page_size }) => (
          <div className="flex flex-col gap-3">
            {participants.length === 0 ? (
              <p className="text-ink-2">{t.empty}</p>
            ) : (
              <Table label={t.title}>
                <thead>
                  <tr>
                    <SortTh {...sorting} sort="code">
                      {table.participant}
                    </SortTh>
                    <th className={TH}>{now}</th>
                    <SortTh {...sorting} sort="first">
                      {table.first}
                    </SortTh>
                    <SortTh {...sorting} sort="last">
                      {table.last}
                    </SortTh>
                    <SortTh {...sorting} sort="documents" right>
                      {table.documents}
                    </SortTh>
                    <SortTh {...sorting} sort="recordings" right>
                      {table.recordings}
                    </SortTh>
                    <SortTh {...sorting} sort="speech" right>
                      {table.minutes}
                    </SortTh>
                    <th className={TH}>{table.levels}</th>
                  </tr>
                </thead>
                <tbody>
                  {participants.map((person) => {
                    const theirs = sharedFilters(address.filters)
                    theirs.set('participant', person.code)
                    return (
                      <tr key={person.code}>
                        <td className={TD}>
                          <a
                            href={staffHref('documents', null, theirs)}
                            aria-label={t.documentsOf(person.code)}
                            className={`${LINK} whitespace-nowrap`}
                          >
                            {person.code}
                          </a>
                        </td>
                        <td className={TD}>{person.group ?? '–'}</td>
                        <td className={`${TD} whitespace-nowrap`}>
                          {person.first_recording_at ? moment(person.first_recording_at) : '–'}
                        </td>
                        <td className={`${TD} whitespace-nowrap`}>
                          {person.last_recording_at ? moment(person.last_recording_at) : '–'}
                        </td>
                        <td className={`${TD} text-right tabular-nums`}>
                          {number(person.documents)}
                        </td>
                        <td className={`${TD} text-right tabular-nums`}>
                          {number(person.recordings)}
                        </td>
                        <td className={`${TD} text-right tabular-nums`}>
                          <Minutes ms={person.speech_ms} untimed={person.untimed} />
                        </td>
                        <td className={TD}>
                          <LevelNames levels={person.levels} />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </Table>
            )}
            <Pager address={address} page={query.page} size={page_size} total={total} />
          </div>
        )}
      </Loading>
    </div>
  )
}
