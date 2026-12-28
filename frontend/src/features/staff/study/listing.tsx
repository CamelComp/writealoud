import { ArrowDown, ArrowUp } from 'lucide-react'
import type { ReactNode } from 'react'
import { useT } from '../../../app/i18n'
import type { Level } from '../../dictation/protocol'
import { staffHref, type StaffAddress } from '../address'
import { useFormat } from '../format'
import { useStudyT } from '../messages/study'
import { SECONDARY, TD, TH } from '../ui'
import type { ListQuery } from './api'
import { withParams } from './filters'

// Pieces of the study's lists. Sorting and page are in the address next to the filters (list.ts).

/** A column header that sorts by its column; pressed again, the other way round. */
export function SortTh<Sort extends string>({
  address,
  query,
  sort,
  right = false,
  children,
}: {
  address: StaffAddress
  query: ListQuery<Sort>
  sort: Sort
  right?: boolean
  children: string
}) {
  const t = useStudyT().table
  const on = query.sort === sort
  const Arrow = query.descending ? ArrowDown : ArrowUp
  const next = withParams(address, {
    sort,
    order: on && query.descending ? 'up' : '',
    page: '',
  })
  return (
    <th
      aria-sort={on ? (query.descending ? 'descending' : 'ascending') : undefined}
      className={`${TH} ${right ? 'text-right' : ''}`}
    >
      <a
        href={staffHref(address.tab, address.item, next)}
        aria-label={t.sortBy(children)}
        className="inline-flex items-center gap-1 text-inherit no-underline hover:text-ink hover:underline"
      >
        {children}
        {on && <Arrow aria-hidden className="size-3.5" />}
      </a>
    </th>
  )
}

/** Which part of the list is on screen, and the way to the rest. */
export function Pager({
  address,
  page,
  size,
  total,
}: {
  address: StaffAddress
  page: number
  size: number
  total: number
}) {
  const t = useStudyT().pager
  const { number } = useFormat()
  const link = (to: number, enabled: boolean, label: string): ReactNode =>
    enabled ? (
      <a
        href={staffHref(
          address.tab,
          address.item,
          withParams(address, { page: to > 1 ? `${to}` : '' }),
        )}
        className={SECONDARY}
      >
        {label}
      </a>
    ) : (
      <span aria-disabled className={`${SECONDARY} cursor-not-allowed opacity-60`}>
        {label}
      </span>
    )
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-ink-2 tabular-nums">
        {total > 0 &&
          t.range(
            number((page - 1) * size + 1),
            number(Math.min(page * size, total)),
            number(total),
          )}
      </p>
      {(page > 1 || total > size) && (
        <div className="flex gap-2">
          {link(page - 1, page > 1, t.previous)}
          {link(page + 1, page * size < total, t.next)}
        </div>
      )}
    </div>
  )
}

/** A document's title, wrapped so that a long one does not widen the table. */
export function TitleCell({ title }: { title: string }) {
  const { untitled } = useStudyT().document
  return (
    <td className={`${TD} max-w-64 min-w-40 break-words`}>
      {title || <span className="text-ink-3">{untitled}</span>}
    </td>
  )
}

/** The levels someone has a version at, by name. */
export function LevelNames({ levels }: { levels: Level[] }) {
  const names = useT().levels
  const none = useStudyT().table.none
  return levels.length ? (
    <>{levels.map((level) => names[level].name).join(', ')}</>
  ) : (
    <span className="text-ink-3">{none}</span>
  )
}

/** Minutes, saying when some recordings are missing from the sum. */
export function Minutes({ ms, untimed }: { ms: number; untimed: number }) {
  const t = useStudyT().table
  const { number } = useFormat()
  return (
    <>
      {number(ms / 60_000, 1)}
      {untimed > 0 && <span className="block text-ink-3">{t.untimed(untimed)}</span>}
    </>
  )
}
