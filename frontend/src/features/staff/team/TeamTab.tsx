import { Copy } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { siteUrl } from '../../auth/client'
import { useAuth } from '../../auth/useAuth'
import { ApiError } from '../../documents/api'
import { useAccess } from '../access'
import { useFormat } from '../format'
import { useStaffT } from '../messages'
import { useGateT } from '../messages/gate'
import { Alert, Loading, Table, TimeZoneNote } from '../parts'
import { DANGER, FIELD, LABEL, PANEL, PRIMARY, SECONDARY, TD, TH } from '../ui'
import { useLoad, useRefusal } from '../useLoad'
import {
  cancelInvite,
  changeRole,
  createInvite,
  getTeam,
  removeMember,
  type Member,
  type StaffRole,
} from './api'

// The research team: who is on it, their roles, and the invitations nobody used yet.

const STAFF_ROLES: StaffRole[] = ['researcher', 'admin']
const DAYS = [1, 7, 14, 30]

export function TeamTab() {
  const t = useStaffT().team
  const { accessToken } = useAuth()
  const { refresh } = useAccess()
  const refused = useRefusal()
  const team = useLoad('team', getTeam)
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  /** Runs a change, then shows the team as it is now. */
  const change = async (act: () => Promise<unknown>, onSelf = false) => {
    setBusy(true)
    setProblem(null)
    try {
      await act()
    } catch (error) {
      refused(error)
      setProblem(
        error instanceof ApiError && error.detail === 'last_admin' ? t.lastAdmin : t.changeFailed,
      )
    }
    setBusy(false)
    if (onSelf) refresh()
    team.reload()
  }

  return (
    <div className="flex flex-col gap-8">
      {problem && <Alert>{problem}</Alert>}
      <NewInvite onMade={team.reload} />
      <Loading from={team}>
        {({ members, invites }) => (
          <div className="flex flex-col gap-8">
            <section aria-labelledby="members-title">
              <h2 id="members-title" className="mb-3 text-lg font-semibold">
                {t.members}
              </h2>
              <Table label={t.members}>
                <thead>
                  <tr>
                    <th className={TH}>{t.name}</th>
                    <th className={TH}>{t.role}</th>
                    <th className={TH}>
                      <span className="sr-only">{t.actions}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {members.map((member) => (
                    <MemberRow
                      key={member.id}
                      member={member}
                      busy={busy}
                      onRole={(role) =>
                        change(() => changeRole(accessToken, member.id, role), member.you)
                      }
                      onRemove={() =>
                        change(() => removeMember(accessToken, member.id), member.you)
                      }
                    />
                  ))}
                </tbody>
              </Table>
            </section>
            <PendingInvites
              invites={invites}
              busy={busy}
              onCancel={(id) => change(() => cancelInvite(accessToken, id))}
            />
          </div>
        )}
      </Loading>
    </div>
  )
}

function MemberRow({
  member,
  busy,
  onRole,
  onRemove,
}: {
  member: Member
  busy: boolean
  onRole: (role: StaffRole) => void
  onRemove: () => void
}) {
  const t = useStaffT().team
  const { cancel } = useStaffT().common
  const { roles } = useGateT()
  /** What is being asked before it happens: a role, or leaving. */
  const [asking, setAsking] = useState<StaffRole | 'remove' | null>(null)
  const cancelButton = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (asking) cancelButton.current?.focus()
  }, [asking])
  const name = member.name ?? t.noName
  const nameCell = (
    <td className={TD}>
      {name}
      {member.you && <span className="text-ink-3"> {t.you}</span>}
    </td>
  )

  if (member.role === 'developer')
    return (
      <tr>
        {nameCell}
        <td className={TD}>{roles.developer}</td>
        <td className={TD} />
      </tr>
    )

  return (
    <tr>
      {nameCell}
      <td className={TD}>
        <select
          aria-label={t.roleOf(name)}
          value={asking && asking !== 'remove' ? asking : member.role}
          disabled={busy || asking !== null}
          onChange={(event) => setAsking(event.target.value as StaffRole)}
          className={FIELD}
        >
          {STAFF_ROLES.map((role) => (
            <option key={role} value={role}>
              {roles[role]}
            </option>
          ))}
        </select>
      </td>
      <td className={`${TD} text-right`}>
        {asking ? (
          <div
            role="alertdialog"
            aria-label={name}
            aria-describedby={`ask-${member.id}`}
            onKeyDown={(event) => event.key === 'Escape' && setAsking(null)}
            className="flex flex-wrap items-center justify-end gap-2"
          >
            <p id={`ask-${member.id}`} className="min-w-52 flex-1 text-left">
              {asking === 'remove' ? t.removeConfirm(name) : t.roleConfirm(name, roles[asking])}
            </p>
            <button
              ref={cancelButton}
              type="button"
              onClick={() => setAsking(null)}
              className={SECONDARY}
            >
              {cancel}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setAsking(null)
                if (asking === 'remove') onRemove()
                else onRole(asking)
              }}
              className={asking === 'remove' ? DANGER : SECONDARY}
            >
              {asking === 'remove' ? t.remove : t.changeRole}
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={busy}
            aria-label={t.removeName(name)}
            onClick={() => setAsking('remove')}
            className={DANGER}
          >
            {t.remove}
          </button>
        )}
      </td>
    </tr>
  )
}

function PendingInvites({
  invites,
  busy,
  onCancel,
}: {
  invites: Awaited<ReturnType<typeof getTeam>>['invites']
  busy: boolean
  onCancel: (id: string) => void
}) {
  const t = useStaffT().team
  const { roles } = useGateT()
  const { moment } = useFormat()
  return (
    <section aria-labelledby="invites-title">
      <h2 id="invites-title" className="mb-3 text-lg font-semibold">
        {t.pending}
      </h2>
      {invites.length === 0 ? (
        <p className="text-ink-2">{t.noInvites}</p>
      ) : (
        <>
          <Table label={t.pending}>
            <thead>
              <tr>
                <th className={TH}>{t.name}</th>
                <th className={TH}>{t.role}</th>
                <th className={TH}>{t.invitedBy}</th>
                <th className={TH}>{t.expires}</th>
                <th className={TH}>
                  <span className="sr-only">{t.actions}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {invites.map((invite) => (
                <tr key={invite.id}>
                  <td className={TD}>{invite.name}</td>
                  <td className={TD}>{roles[invite.role]}</td>
                  <td className={TD}>{invite.created_by ?? t.noName}</td>
                  <td className={TD}>
                    {invite.expired ? (
                      <span className="font-semibold text-danger-ink">{t.expired}</span>
                    ) : (
                      moment(invite.expires_at)
                    )}
                  </td>
                  <td className={`${TD} text-right`}>
                    <button
                      type="button"
                      disabled={busy}
                      aria-label={t.cancelInviteOf(invite.name)}
                      onClick={() => onCancel(invite.id)}
                      className={SECONDARY}
                    >
                      {t.cancelInvite}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
          <div className="mt-2">
            <TimeZoneNote />
          </div>
        </>
      )}
    </section>
  )
}

function NewInvite({ onMade }: { onMade: () => void }) {
  const t = useStaffT().team
  const { roles } = useGateT()
  const { accessToken } = useAuth()
  const refused = useRefusal()
  const [name, setName] = useState('')
  const [role, setRole] = useState<StaffRole>('researcher')
  const [days, setDays] = useState(7)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [made, setMade] = useState<{ name: string; link: string } | null>(null)
  const [copied, setCopied] = useState<boolean | null>(null)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy || !name.trim()) return
    setBusy(true)
    setFailed(false)
    try {
      const invite = await createInvite(accessToken, { name: name.trim(), role, days })
      // After the #, so the secret never reaches a server's log.
      setMade({ name: invite.name, link: `${siteUrl()}#/invite/${invite.secret}` })
      setCopied(null)
      setName('')
      onMade()
    } catch (error) {
      refused(error)
      setFailed(true)
    }
    setBusy(false)
  }

  return (
    <section aria-labelledby="new-invite-title" className={PANEL}>
      <h2 id="new-invite-title" className="text-lg font-semibold">
        {t.invite}
      </h2>
      <p className="mt-1 max-w-prose text-sm text-ink-2">{t.inviteIntro}</p>
      <form onSubmit={submit} className="mt-4 flex flex-wrap items-end gap-3">
        <label className={`${LABEL} min-w-56 flex-1`}>
          {t.inviteName}
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={80}
            required
            placeholder={t.inviteNameExample}
            className={FIELD}
          />
        </label>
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
        <label className={LABEL}>
          {t.validFor}
          <select
            value={days}
            onChange={(event) => setDays(Number(event.target.value))}
            className={FIELD}
          >
            {DAYS.map((option) => (
              <option key={option} value={option}>
                {t.days(option)}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" disabled={busy} className={PRIMARY}>
          {t.makeLink}
        </button>
      </form>
      {failed && (
        <div className="mt-4">
          <Alert>{t.changeFailed}</Alert>
        </div>
      )}
      {made && (
        <div role="status" className="mt-4 rounded-xl bg-accent-soft p-4">
          <p className="font-semibold">{t.linkFor(made.name)}</p>
          <p className="mt-1 text-sm text-ink-2">{t.linkOnce}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <input
              readOnly
              aria-label={t.linkFor(made.name)}
              value={made.link}
              onFocus={(event) => event.target.select()}
              className={`${FIELD} min-w-0 flex-1`}
            />
            <button
              type="button"
              onClick={() =>
                void navigator.clipboard.writeText(made.link).then(
                  () => setCopied(true),
                  () => setCopied(false),
                )
              }
              className={SECONDARY}
            >
              <Copy aria-hidden className="size-4" />
              {copied ? t.copied : t.copyLink}
            </button>
          </div>
          {copied === false && <p className="mt-2 text-sm text-danger-ink">{t.copyFailed}</p>}
        </div>
      )}
    </section>
  )
}
