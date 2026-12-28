import { staffHref, type StaffAddress } from '../address'
import { ExportButton } from '../exports/ExportButton'
import { useFormat } from '../format'
import { useStudyT } from '../messages/study'
import { Intro, Loading, Table } from '../parts'
import { LINK, TD, TH } from '../ui'
import { useLoad } from '../useLoad'
import { listDocuments, type DocumentSort } from './api'
import { DocumentPage } from './DocumentPage'
import { FilterBar } from './FilterBar'
import { readFilters } from './filters'
import { readList } from './list'
import { LevelNames, Minutes, Pager, SortTh, TitleCell } from './listing'

const SORTS: DocumentSort[] = ['code', 'created', 'last', 'recordings', 'speech', 'slowest']

/** The list, or the document open in the address. Its filters stay there meanwhile. */
export function DocumentsTab({ address }: { address: StaffAddress }) {
  if (address.item) return <DocumentPage key={address.item} id={address.item} address={address} />
  return <DocumentList address={address} />
}

function DocumentList({ address }: { address: StaffAddress }) {
  const { documents: t, document, table } = useStudyT()
  const { moment, number } = useFormat()
  const query = readList(address, SORTS, 'last')
  const found = useLoad(`documents ${address.filters}`, (token, examples) =>
    listDocuments(token, examples, readFilters(address.filters), query),
  )
  const sorting = { address, query }

  return (
    <div className="flex flex-col gap-4">
      <h2 className="sr-only">{t.title}</h2>
      <Intro action={<ExportButton address={address} />}>{t.intro}</Intro>
      <FilterBar address={address} />
      <Loading from={found}>
        {({ documents, total, page_size }) => (
          <div className="flex flex-col gap-3">
            {documents.length === 0 ? (
              <p className="text-ink-2">{t.empty}</p>
            ) : (
              <Table label={t.title}>
                <thead>
                  <tr>
                    <SortTh {...sorting} sort="created">
                      {table.created}
                    </SortTh>
                    <SortTh {...sorting} sort="code">
                      {table.participant}
                    </SortTh>
                    <th className={TH}>{document.title}</th>
                    <SortTh {...sorting} sort="last">
                      {table.last}
                    </SortTh>
                    <SortTh {...sorting} sort="recordings" right>
                      {table.recordings}
                    </SortTh>
                    <SortTh {...sorting} sort="speech" right>
                      {table.minutes}
                    </SortTh>
                    <SortTh {...sorting} sort="slowest" right>
                      {table.slowest}
                    </SortTh>
                    <th className={TH}>{table.levels}</th>
                    <th className={TH}>
                      <span className="sr-only">{table.open}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {documents.map((row) => (
                    <tr key={row.id}>
                      <td className={`${TD} whitespace-nowrap`}>{moment(row.created_at)}</td>
                      <td className={`${TD} whitespace-nowrap`}>{row.participant_code}</td>
                      <TitleCell title={row.title} />
                      <td className={`${TD} whitespace-nowrap`}>{moment(row.last_recording_at)}</td>
                      <td className={`${TD} text-right tabular-nums`}>{number(row.recordings)}</td>
                      <td className={`${TD} text-right tabular-nums`}>
                        <Minutes ms={row.speech_ms} untimed={row.untimed} />
                      </td>
                      <td className={`${TD} text-right tabular-nums`}>
                        {row.slowest_edit_ms === null
                          ? '–'
                          : document.seconds(number(row.slowest_edit_ms / 1000, 1))}
                      </td>
                      <td className={TD}>
                        <LevelNames levels={row.levels} />
                      </td>
                      <td className={TD}>
                        <a
                          href={staffHref('documents', row.id, address.filters)}
                          aria-label={table.openDocument(
                            row.participant_code,
                            moment(row.created_at),
                          )}
                          className={LINK}
                        >
                          {table.open}
                        </a>
                      </td>
                    </tr>
                  ))}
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
