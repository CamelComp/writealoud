import { useT } from '../../../app/i18n'
import { LEVELS } from '../../write/levels'
import { useFormat } from '../format'
import { useOverviewT } from '../messages/overview'
import { useStudyT } from '../messages/study'
import { Table } from '../parts'
import { Minutes } from '../study/listing'
import { LINK, PANEL, TD, TH } from '../ui'
import type { GroupNumbers } from './api'

const NUMBER = `${TD} text-right tabular-nums`
// Many columns: their names take two lines, so all fit on a desk screen.
const NUMBER_TH = `${TH} text-right align-bottom whitespace-normal!`

/** The study groups side by side, each with its size. */
export function GroupsPanel({
  groups,
  href,
}: {
  groups: GroupNumbers[]
  href: (group: string) => string
}) {
  const { groups: t, few } = useOverviewT()
  const { table, document } = useStudyT()
  const names = useT().levels
  const { number, percent } = useFormat()
  const unknown = <span className="text-ink-3">{few}</span>
  return (
    <section aria-label={t.title} className={`${PANEL} flex min-w-0 flex-col gap-3`}>
      <div>
        <h3 className="font-bold">{t.title}</h3>
        <p className="max-w-prose text-sm text-ink-2">{t.note}</p>
      </div>
      <Table label={t.title}>
        <thead>
          <tr>
            <th className={`${TH} align-bottom`}>{t.group}</th>
            <th className={NUMBER_TH}>{t.participants}</th>
            <th className={NUMBER_TH}>{table.documents}</th>
            <th className={NUMBER_TH}>{table.recordings}</th>
            <th className={NUMBER_TH}>{t.each}</th>
            <th className={NUMBER_TH}>{table.minutes}</th>
            {LEVELS.map((level) => (
              <th key={level} className={NUMBER_TH}>
                {t.kept(names[level].name)}
              </th>
            ))}
            <th className={NUMBER_TH}>{t.editing}</th>
          </tr>
        </thead>
        <tbody>
          {groups.map(({ id, name, totals, recordings_each, kept, editing_ms }) => (
            <tr key={id ?? 'none'}>
              <td className={`${TD} min-w-32`}>
                {id ? (
                  <a href={href(id)} className={LINK}>
                    {name}
                  </a>
                ) : (
                  <span className="text-ink-2">{t.none}</span>
                )}
              </td>
              <td className={NUMBER}>{number(totals.participants)}</td>
              <td className={NUMBER}>{number(totals.documents)}</td>
              <td className={NUMBER}>{number(totals.recordings)}</td>
              <td className={NUMBER}>
                {recordings_each === null
                  ? unknown
                  : number(recordings_each, recordings_each % 1 ? 1 : 0)}
              </td>
              <td className={NUMBER}>
                <Minutes ms={totals.speech_ms} untimed={totals.untimed} />
              </td>
              {kept.map(({ level, median, sample }) => (
                <td key={level} className={NUMBER}>
                  {median === null ? unknown : percent(median)}
                  <span className="block text-ink-3">{t.sample(number(sample))}</span>
                </td>
              ))}
              <td className={NUMBER}>
                {editing_ms === null ? unknown : document.seconds(number(editing_ms / 1000, 1))}
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
    </section>
  )
}
