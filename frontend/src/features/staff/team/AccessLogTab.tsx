import { useState } from 'react'
import { staffHref, type StaffAddress } from '../address'
import { useFormat } from '../format'
import { useStaffT } from '../messages'
import { useGateT } from '../messages/gate'
import type { Table as TableName } from '../exports/api'
import type { Role } from '../access'
import { useExportT } from '../messages/exports'
import { useGroupsT } from '../messages/groups'
import { Loading, Table, TimeZoneNote } from '../parts'
import { FIELD, LABEL, SECONDARY, TD, TH } from '../ui'
import { useLoad } from '../useLoad'
import { ACTIONS, getAccessLog, type LogEntry } from './api'

/** Who on the team did what with people's data and roles. Newest first, a page at a time. */
export function AccessLogTab({ address }: { address: StaffAddress }) {
  const action = address.filters.get('action') ?? ''
  // Another filter starts again from the newest.
  return <Log key={action} action={action} />
}

function Log({ action }: { action: string }) {
  const t = useStaffT().log
  const { moment } = useFormat()
  /** `before` of each page already passed, so Newer can go back. */
  const [passed, setPassed] = useState<(number | null)[]>([null])
  const before = passed[passed.length - 1]
  const log = useLoad(`log ${action} ${before}`, (token) => getAccessLog(token, action, before))

  return (
    <div className="flex flex-col gap-4">
      <p className="max-w-prose text-ink-2">{t.intro}</p>
      <label className={`${LABEL} self-start`}>
        {t.filter}
        <select
          value={action}
          onChange={(event) => {
            const value = event.target.value
            window.location.hash = staffHref('team', 'log', value ? { action: value } : {})
          }}
          className={FIELD}
        >
          <option value="">{t.all}</option>
          {ACTIONS.map((option) => (
            <option key={option} value={option}>
              {t.actions[option]}
            </option>
          ))}
        </select>
      </label>
      <Loading from={log}>
        {({ entries, next_before }) =>
          entries.length === 0 ? (
            <p className="text-ink-2">{t.empty}</p>
          ) : (
            <>
              <Table label={t.title}>
                <thead>
                  <tr>
                    <th className={TH}>{t.when}</th>
                    <th className={TH}>{t.who}</th>
                    <th className={TH}>{t.what}</th>
                    <th className={TH}>{t.about}</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((entry) => (
                    <tr key={entry.id}>
                      <td className={`${TD} whitespace-nowrap tabular-nums`}>
                        {moment(entry.created_at)}
                      </td>
                      <td className={TD}>
                        {entry.by_hand ? t.byHand : (entry.actor_name ?? t.noName)}
                      </td>
                      <td className={TD}>{t.actions[entry.action] ?? entry.action}</td>
                      <td className={TD}>
                        <About entry={entry} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <TimeZoneNote />
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={passed.length === 1}
                    onClick={() => setPassed((pages) => pages.slice(0, -1))}
                    className={SECONDARY}
                  >
                    {t.newer}
                  </button>
                  <button
                    type="button"
                    disabled={next_before === null}
                    onClick={() => setPassed((pages) => [...pages, next_before])}
                    className={SECONDARY}
                  >
                    {t.older}
                  </button>
                </div>
              </div>
            </>
          )
        }
      </Loading>
    </div>
  )
}

function About({ entry }: { entry: LogEntry }) {
  const t = useStaffT().log
  const { roles } = useGateT()
  const { from, to, role, table, rows, texts, participant, group, left } = entry.details
  const files = useExportT()
  const groups = useGroupsT().log
  const { number } = useFormat()
  const name = (value: unknown) => roles[value as Role] ?? String(value)
  return (
    <span className="flex flex-wrap gap-x-2">
      {entry.participant_code && <span>{entry.participant_code}</span>}
      {entry.subject_name && <span>{entry.subject_name}</span>}
      {role && <span className="text-ink-2">{name(role)}</span>}
      {table && (
        <span className="text-ink-2">
          {files.tables[table as TableName]?.name ?? table}, {files.log.rows(number(Number(rows)))},{' '}
          {texts ? files.log.texts : files.log.noTexts}
          {participant && `, ${participant}`}
        </span>
      )}
      {group && !table && (
        <span className="text-ink-2">
          {left && `${groups.outOf(String(left))}, `}
          {(entry.action === 'participant_removed' ? groups.outOf : groups.into)(String(group))}
        </span>
      )}
      {from && to && <span className="text-ink-2">{t.fromTo(name(from), name(to))}</span>}
    </span>
  )
}
