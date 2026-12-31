import { ArrowDown, ArrowUp, Search, UserPlus } from 'lucide-react'
import { useContext, useState } from 'react'
import { LocaleContext } from '../../../app/i18n'
import { useAccess } from '../access'
import { useFormat } from '../format'
import { useStaffT } from '../messages'
import { useGateT } from '../messages/gate'
import { Loading, Table, TimeZoneNote } from '../parts'
import { FIELD, LABEL, PRIMARY, SECONDARY, TD, TH } from '../ui'
import { useLoad } from '../useLoad'
import { getTeam, INVITE_ROLES, type Team } from './api'
import { EditDialog } from './EditDialog'
import { InviteDialog } from './InviteDialog'
import {
  matching,
  people,
  sorted,
  STATUSES,
  type Column,
  type Filters,
  type Order,
  type Person,
} from './people'

// The research team: who is on it, their roles, and who was invited and has not joined yet. The
// search stays out of the address, which never holds a name.

const NO_FILTERS: Filters = { text: '', role: '', status: '' }

export function TeamTab() {
  const t = useStaffT().team
  const { roles } = useGateT()
  const team = useLoad('team', getTeam)
  const [filters, setFilters] = useState(NO_FILTERS)
  const [inviting, setInviting] = useState(false)
  const [editing, setEditing] = useState<Person | null>(null)
  const set = (changes: Partial<Filters>) => setFilters((now) => ({ ...now, ...changes }))

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div role="search" aria-label={t.filters} className="flex flex-1 flex-wrap items-end gap-3">
          <label className={`${LABEL} w-full sm:w-64`}>
            {t.search}
            <span className="relative">
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3"
              />
              <input
                type="search"
                value={filters.text}
                onChange={(event) => set({ text: event.target.value })}
                placeholder={t.searchExample}
                className={`${FIELD} w-full pl-9!`}
              />
            </span>
          </label>
          <label className={LABEL}>
            {t.role}
            <select
              value={filters.role}
              onChange={(event) => set({ role: event.target.value as Filters['role'] })}
              className={FIELD}
            >
              <option value="">{t.anyRole}</option>
              {INVITE_ROLES.map((role) => (
                <option key={role} value={role}>
                  {roles[role]}
                </option>
              ))}
            </select>
          </label>
          <label className={LABEL}>
            {t.status}
            <select
              value={filters.status}
              onChange={(event) => set({ status: event.target.value as Filters['status'] })}
              className={FIELD}
            >
              <option value="">{t.anyStatus}</option>
              {STATUSES.map((status) => (
                <option key={status} value={status}>
                  {t[status]}
                </option>
              ))}
            </select>
          </label>
          {(filters.text || filters.role || filters.status) && (
            <button type="button" onClick={() => setFilters(NO_FILTERS)} className={SECONDARY}>
              {t.clear}
            </button>
          )}
        </div>
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => setInviting(true)}
          className={PRIMARY}
        >
          <UserPlus aria-hidden className="size-4" />
          {t.invite}
        </button>
      </div>
      <Loading from={team}>
        {(found) => <People team={found} filters={filters} onEdit={setEditing} />}
      </Loading>
      {inviting && <InviteDialog onMade={team.reload} onClose={() => setInviting(false)} />}
      {editing && (
        <EditDialog person={editing} onChanged={team.reload} onClose={() => setEditing(null)} />
      )}
    </div>
  )
}

function People({
  team,
  filters,
  onEdit,
}: {
  team: Team
  filters: Filters
  onEdit: (person: Person) => void
}) {
  const t = useStaffT().team
  const { roles } = useGateT()
  const { moment } = useFormat()
  const { own } = useAccess()
  const locale = useContext(LocaleContext)
  const [order, setOrder] = useState<Order>({ by: 'name', descending: false })
  const found = sorted(
    matching(people(team, t.noName), filters),
    order,
    (role) => roles[role],
    locale,
  )
  const header = (by: Column, label: string, more = '') => (
    <SortTh by={by} order={order} onOrder={setOrder} className={more}>
      {label}
    </SortTh>
  )

  return (
    <div className="flex flex-col gap-2">
      <Table label={t.members}>
        <thead>
          <tr>
            {header('name', t.name)}
            {header('role', t.role)}
            {header('status', t.status, 'min-w-60')}
            {header('lastSignIn', t.lastSignIn)}
          </tr>
        </thead>
        <tbody>
          {found.map((person) => {
            const { id, name, role, status, lastSignIn, member, invite } = person
            // Only a developer may remove another.
            const editable = member?.role !== 'developer' || own.role === 'developer'
            return (
              <tr
                key={id}
                onClick={editable ? () => onEdit(person) : undefined}
                className={
                  editable ? 'cursor-pointer transition-colors duration-150 hover:bg-sunken' : ''
                }
              >
                <td className={TD}>
                  {editable ? (
                    // For the keyboard and screen readers; the click reaches the row.
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      aria-label={t.editName(name)}
                      className="cursor-pointer text-left font-medium"
                    >
                      {name}
                    </button>
                  ) : (
                    <span className="font-medium">{name}</span>
                  )}
                  {member?.you && <span className="text-ink-3"> {t.you}</span>}
                </td>
                <td className={TD}>{roles[role]}</td>
                <td className={TD}>
                  <span
                    className={
                      status === 'expired'
                        ? 'font-semibold text-danger-ink'
                        : status === 'invited'
                          ? 'font-semibold'
                          : ''
                    }
                  >
                    {t[status]}
                  </span>
                  {invite && (
                    <span className="block text-ink-2">
                      {!invite.expired && <>{t.validUntil(moment(invite.expires_at))} · </>}
                      {t.invitedBy(invite.created_by ?? t.noName)}
                    </span>
                  )}
                </td>
                <td className={`${TD} whitespace-nowrap`}>
                  {lastSignIn ? moment(lastSignIn) : '—'}
                </td>
              </tr>
            )
          })}
        </tbody>
      </Table>
      <p role="status" className="text-ink-2">
        {found.length === 0 && t.nobody}
      </p>
      <TimeZoneNote />
    </div>
  )
}

/** Sorts by its column; pressed again, the other way round. */
function SortTh({
  by,
  order,
  onOrder,
  className,
  children,
}: {
  by: Column
  order: Order
  onOrder: (order: Order) => void
  className: string
  children: string
}) {
  const t = useStaffT().team
  const on = order.by === by
  const Arrow = order.descending ? ArrowDown : ArrowUp
  return (
    <th
      aria-sort={on ? (order.descending ? 'descending' : 'ascending') : undefined}
      className={`${TH} ${className}`}
    >
      <button
        type="button"
        aria-label={t.sortBy(children)}
        onClick={() => onOrder({ by, descending: on && !order.descending })}
        className="inline-flex items-center gap-1 hover:text-ink hover:underline"
      >
        {children}
        {on && <Arrow aria-hidden className="size-3.5" />}
      </button>
    </th>
  )
}
