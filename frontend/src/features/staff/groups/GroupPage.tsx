import { ArrowLeft } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useAuth } from '../../auth/useAuth'
import { ApiError } from '../../documents/api'
import { staffHref } from '../address'
import { useExamples } from '../examples'
import { useFormat } from '../format'
import { useGroupsT } from '../messages/groups'
import { Alert, Loading, Table, TimeZoneNote } from '../parts'
import { cleanCode } from '../study/filters'
import { DANGER, FIELD, LABEL, LINK, PANEL, PRIMARY, SECONDARY, TD, TH } from '../ui'
import { useLoad, useRefusal } from '../useLoad'
import {
  addParticipant,
  changeGroup,
  newCode,
  openGroup,
  removeParticipant,
  type OpenedGroup,
} from './api'

/** One group: its code, its name, and who is or was in it. */
export function GroupPage({ id }: { id: string }) {
  const t = useGroupsT()
  const { accessToken } = useAuth()
  const refused = useRefusal()
  const examples = useExamples()
  const found = useLoad(`group ${id}`, (token, examples) => openGroup(token, examples, id))
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [done, setDone] = useState('')

  /** Runs a change and shows the group as it is now; whether it worked. */
  const change = async <T,>(act: () => Promise<T>, say: (answer: T) => string) => {
    setBusy(true)
    setProblem(null)
    setDone('')
    let worked = true
    try {
      setDone(say(await act()))
    } catch (error) {
      refused(error)
      worked = false
      const detail = error instanceof ApiError ? error.detail : null
      setProblem(
        detail === 'name_taken'
          ? t.nameTaken
          : detail === 'participant_unknown'
            ? t.unknown
            : t.failed,
      )
    }
    setBusy(false)
    found.reload()
    return worked
  }

  return (
    <div className="flex flex-col gap-4">
      <a
        href={staffHref('participants', 'groups')}
        className={`${LINK} inline-flex items-center gap-1 self-start text-sm`}
      >
        <ArrowLeft aria-hidden className="size-4" />
        {t.back}
      </a>
      <Loading from={found}>
        {(group) => (
          <div className="flex flex-col gap-6">
            <div>
              <h2 className="text-lg font-bold">{group.name}</h2>
              {group.description && <p className="text-ink-2">{group.description}</p>}
              <p className="mt-1 flex flex-wrap gap-4 text-sm">
                <a href={staffHref('overview', null, { group: id })} className={LINK}>
                  {t.numbers}
                </a>
                <a href={staffHref('documents', null, { group: id })} className={LINK}>
                  {t.documents}
                </a>
              </p>
            </div>
            {problem && <Alert>{problem}</Alert>}
            <p role="status" className="empty:hidden">
              {done}
            </p>
            <div className="grid items-start gap-4 lg:grid-cols-2">
              <section aria-labelledby="code-title" className={PANEL}>
                <h3 id="code-title" className="font-semibold">
                  {t.code}
                </h3>
                <p className="my-2 text-3xl font-bold tracking-widest">
                  {group.open ? group.join_code : <span className="text-ink-3">{t.closed}</span>}
                </p>
                <p className="text-sm text-ink-2">{group.open ? t.codeNote : t.closedNote}</p>
                {!examples && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void change(
                          () => changeGroup(accessToken, id, { open: !group.open }),
                          () => (group.open ? t.nowClosed : t.nowOpen),
                        )
                      }
                      className={SECONDARY}
                    >
                      {group.open ? t.close : t.open}
                    </button>
                    {group.open && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void change(
                            () => newCode(accessToken, id),
                            () => t.codeChanged,
                          )
                        }
                        className={SECONDARY}
                      >
                        {t.changeCode}
                      </button>
                    )}
                  </div>
                )}
              </section>
              {!examples && (
                <Details
                  key={`${group.name} ${group.description}`}
                  group={group}
                  busy={busy}
                  onSave={(changes) =>
                    void change(
                      () => changeGroup(accessToken, id, changes),
                      () => t.saved,
                    )
                  }
                />
              )}
            </div>
            <People
              group={group}
              busy={busy}
              onAdd={(code) =>
                change(
                  () => addParticipant(accessToken, id, code),
                  ({ left }) => (left ? t.moved(code, left) : t.added(code)),
                )
              }
              onRemove={(code) =>
                void change(
                  () => removeParticipant(accessToken, id, code),
                  () => t.removed(code),
                )
              }
            />
          </div>
        )}
      </Loading>
    </div>
  )
}

function Details({
  group,
  busy,
  onSave,
}: {
  group: OpenedGroup
  busy: boolean
  onSave: (changes: { name: string; description: string }) => void
}) {
  const t = useGroupsT()
  const [name, setName] = useState(group.name)
  const [description, setDescription] = useState(group.description)
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (name.trim()) onSave({ name, description })
      }}
      className={`${PANEL} flex flex-col gap-3`}
    >
      <label className={LABEL}>
        {t.name}
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={80}
          required
          aria-describedby="group-name-note"
          className={FIELD}
        />
      </label>
      <p id="group-name-note" className="text-sm text-ink-2">
        {t.nameNote}
      </p>
      <label className={LABEL}>
        {t.descriptionForTeam}
        <input
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          maxLength={500}
          className={FIELD}
        />
      </label>
      <button type="submit" disabled={busy} className={`${SECONDARY} self-start`}>
        {t.save}
      </button>
    </form>
  )
}

function People({
  group,
  busy,
  onAdd,
  onRemove,
}: {
  group: OpenedGroup
  busy: boolean
  onAdd: (code: string) => Promise<boolean>
  onRemove: (code: string) => void
}) {
  const t = useGroupsT()
  const { moment, number } = useFormat()
  const examples = useExamples()
  const [code, setCode] = useState('')
  const whole = /^P-[A-Z0-9]{8}$/.test(cleanCode(code))
  const add = async (event: FormEvent) => {
    event.preventDefault()
    if (whole && !busy && (await onAdd(cleanCode(code)))) setCode('')
  }
  return (
    <section aria-labelledby="people-title" className="flex flex-col gap-3">
      <h3 id="people-title" className="font-semibold">
        {t.people(number(group.members))}
      </h3>
      {!examples && (
        <>
          <form onSubmit={add} className="flex flex-wrap items-end gap-3">
            <label className={LABEL}>
              {t.addCode}
              <input
                value={code}
                onChange={(event) => setCode(event.target.value)}
                placeholder="P-7K3QX9MD"
                autoComplete="off"
                spellCheck={false}
                className={`${FIELD} w-60`}
              />
            </label>
            <button type="submit" disabled={busy || !whole} className={PRIMARY}>
              {t.add}
            </button>
          </form>
          <p className="max-w-prose text-sm text-ink-2">{t.fromNowOn}</p>
        </>
      )}
      {group.stays.length === 0 ? (
        <p className="text-ink-2">{t.nobody}</p>
      ) : (
        <Table label={t.stays}>
          <thead>
            <tr>
              <th className={TH}>{t.participant}</th>
              <th className={TH}>{t.joined}</th>
              <th className={TH}>{t.left}</th>
              <th className={TH}>{t.how}</th>
              <th className={TH}>
                <span className="sr-only">{t.remove}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {group.stays.map((stay) => (
              <tr key={`${stay.participant_code} ${stay.joined_at}`}>
                <td className={`${TD} whitespace-nowrap`}>{stay.participant_code}</td>
                <td className={`${TD} whitespace-nowrap`}>{moment(stay.joined_at)}</td>
                <td className={`${TD} whitespace-nowrap`}>
                  {stay.left_at ? moment(stay.left_at) : t.stillIn}
                </td>
                <td className={TD}>{stay.by_team ? t.byTeam : t.byCode}</td>
                <td className={`${TD} text-right`}>
                  {!examples && !stay.left_at && (
                    <button
                      type="button"
                      disabled={busy}
                      aria-label={t.removeCode(stay.participant_code)}
                      onClick={() => onRemove(stay.participant_code)}
                      className={DANGER}
                    >
                      {t.remove}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <TimeZoneNote />
    </section>
  )
}
