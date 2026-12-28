import { useState, type FormEvent } from 'react'
import { useAuth } from '../../auth/useAuth'
import { ApiError } from '../../documents/api'
import { staffHref, type StaffAddress } from '../address'
import { useExamples } from '../examples'
import { useFormat } from '../format'
import { useGroupsT } from '../messages/groups'
import { Alert, Loading, Table, TimeZoneNote } from '../parts'
import { FIELD, LABEL, LINK, PANEL, PRIMARY, TD, TH } from '../ui'
import { useLoad, useRefusal } from '../useLoad'
import { createGroup, listGroups } from './api'
import { GroupPage } from './GroupPage'

/** The study groups, or the one open in the address. */
export function GroupsTab({ address }: { address: StaffAddress }) {
  if (address.item && address.item !== 'groups')
    return <GroupPage key={address.item} id={address.item} />
  return <GroupList />
}

function GroupList() {
  const t = useGroupsT()
  const { day, number } = useFormat()
  const examples = useExamples()
  const found = useLoad('groups', listGroups)
  return (
    <div className="flex flex-col gap-6">
      <h2 className="sr-only">{t.title}</h2>
      <p className="max-w-prose text-ink-2">{t.intro}</p>
      {!examples && <NewGroup />}
      <Loading from={found}>
        {({ groups }) =>
          groups.length === 0 ? (
            <p className="text-ink-2">{t.empty}</p>
          ) : (
            <div className="flex flex-col gap-2">
              <Table label={t.title}>
                <thead>
                  <tr>
                    <th className={TH}>{t.name}</th>
                    <th className={TH}>{t.description}</th>
                    <th className={TH}>{t.code}</th>
                    <th className={`${TH} text-right`}>{t.members}</th>
                    <th className={TH}>{t.created}</th>
                  </tr>
                </thead>
                <tbody>
                  {groups.map((group) => (
                    <tr key={group.id}>
                      <td className={TD}>
                        <a href={staffHref('participants', group.id)} className={LINK}>
                          {group.name}
                        </a>
                      </td>
                      <td className={`${TD} max-w-80 truncate text-ink-2`}>{group.description}</td>
                      <td className={`${TD} whitespace-nowrap`}>
                        {group.open ? (
                          <span className="font-semibold tracking-wider">{group.join_code}</span>
                        ) : (
                          <span className="text-ink-3">{t.closed}</span>
                        )}
                      </td>
                      <td className={`${TD} text-right tabular-nums`}>{number(group.members)}</td>
                      <td className={`${TD} whitespace-nowrap`}>{day(group.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
              <TimeZoneNote />
            </div>
          )
        }
      </Loading>
    </div>
  )
}

function NewGroup() {
  const t = useGroupsT()
  const { accessToken } = useAuth()
  const refused = useRefusal()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy || !name.trim()) return
    setBusy(true)
    setProblem(null)
    try {
      const group = await createGroup(accessToken, { name, description })
      window.location.hash = staffHref('participants', group.id)
    } catch (error) {
      refused(error)
      setProblem(
        error instanceof ApiError && error.detail === 'name_taken' ? t.nameTaken : t.failed,
      )
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="new-group-title" className={PANEL}>
      <h3 id="new-group-title" className="text-lg font-semibold">
        {t.new}
      </h3>
      <form onSubmit={submit} className="mt-3 flex flex-wrap items-end gap-3">
        <label className={`${LABEL} min-w-56 flex-1`}>
          {t.name}
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={80}
            required
            placeholder={t.nameExample}
            aria-describedby="group-name-note"
            className={FIELD}
          />
        </label>
        <label className={`${LABEL} min-w-56 flex-2`}>
          {t.descriptionForTeam}
          <input
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={500}
            className={FIELD}
          />
        </label>
        <button type="submit" disabled={busy} className={PRIMARY}>
          {t.create}
        </button>
      </form>
      <p id="group-name-note" className="mt-3 max-w-prose text-sm font-semibold text-ink-2">
        {t.nameNote}
      </p>
      {problem && (
        <div className="mt-3">
          <Alert>{problem}</Alert>
        </div>
      )}
    </section>
  )
}
