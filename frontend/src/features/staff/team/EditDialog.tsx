import { useState, type FormEvent } from 'react'
import { useAuth } from '../../auth/useAuth'
import { ApiError } from '../../documents/api'
import { useAccess } from '../access'
import { useExamples } from '../examples'
import { useFormat } from '../format'
import { useStaffT } from '../messages'
import { useGateT } from '../messages/gate'
import { Alert } from '../parts'
import { DANGER, FIELD, LABEL, PRIMARY, SECONDARY } from '../ui'
import { useRefusal } from '../useLoad'
import { cancelInvite, changeRole, removeMember, STAFF_ROLES, type StaffRole } from './api'
import { Modal } from './Modal'
import type { Person } from './people'

interface Props {
  person: Person
  /** After a change, or when one was refused: the list may no longer be as it was. */
  onChanged: () => void
  onClose: () => void
}

/** What can be done about someone on the list: another role, leaving, or taking an invitation back. */
export function EditDialog({ person, onChanged, onClose }: Props) {
  const t = useStaffT().team
  const { cancel } = useStaffT().common
  const { roles } = useGateT()
  const { moment } = useFormat()
  const { accessToken } = useAuth()
  const { refresh } = useAccess()
  const refused = useRefusal()
  const examples = useExamples()
  const { id, name, member, invite } = person
  const [role, setRole] = useState(person.role as StaffRole)
  const [removing, setRemoving] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const change = async (act: () => Promise<unknown>) => {
    if (busy) return
    setBusy(true)
    setProblem(null)
    try {
      await act()
      if (member?.you) refresh()
      onClose()
    } catch (error) {
      refused(error)
      setProblem(
        error instanceof ApiError && error.detail === 'last_admin' ? t.lastAdmin : t.changeFailed,
      )
      setBusy(false)
    }
    onChanged()
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    void change(() => changeRole(accessToken, examples, id, role))
  }

  const alert = problem && <Alert>{problem}</Alert>
  if (invite)
    return (
      <Modal title={name} onClose={onClose}>
        <div className="flex flex-col gap-4">
          <p className="text-ink-2">
            {roles[invite.role]} · {t.invitedBy(invite.created_by ?? t.noName)} ·{' '}
            {invite.expired ? t.expired : t.validUntil(moment(invite.expires_at))}
          </p>
          <p>{t.cancelInviteConfirm}</p>
          {alert}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" onClick={onClose} className={SECONDARY}>
              {t.back}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void change(() => cancelInvite(accessToken, examples, id))}
              className={DANGER}
            >
              {t.cancelInvite}
            </button>
          </div>
        </div>
      </Modal>
    )

  const developer = person.role === 'developer'
  if (removing || developer)
    return (
      <Modal key="remove" title={t.removeName(name)} onClose={onClose}>
        <div className="flex flex-col gap-4">
          <p>{t.removeConfirm(name)}</p>
          {alert}
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                // Nothing else can be done about a developer.
                if (developer) return onClose()
                setRemoving(false)
                setProblem(null)
              }}
              className={SECONDARY}
            >
              {t.back}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void change(() => removeMember(accessToken, examples, id))}
              className={DANGER}
            >
              {t.remove}
            </button>
          </div>
        </div>
      </Modal>
    )

  return (
    <Modal key="edit" title={t.editName(name)} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <label className={LABEL}>
          {t.role}
          <select
            value={role}
            onChange={(event) => setRole(event.target.value as StaffRole)}
            className={FIELD}
          >
            {STAFF_ROLES.map((option) => (
              <option key={option} value={option}>
                {roles[option]}
              </option>
            ))}
          </select>
        </label>
        <p className="text-sm text-ink-2">{t.roleNote}</p>
        {alert}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setRemoving(true)
              setProblem(null)
            }}
            className={DANGER}
          >
            {t.removeFromTeam}
          </button>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className={SECONDARY}>
              {cancel}
            </button>
            <button type="submit" disabled={busy || role === member.role} className={PRIMARY}>
              {t.save}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  )
}
