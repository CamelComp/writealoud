import { Copy } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { siteUrl } from '../../auth/client'
import { useAuth } from '../../auth/useAuth'
import { useExamples } from '../examples'
import { useStaffT } from '../messages'
import { useGateT } from '../messages/gate'
import { Alert } from '../parts'
import { FIELD, LABEL, PRIMARY, SECONDARY } from '../ui'
import { useRefusal } from '../useLoad'
import { createInvite, INVITE_ROLES, type InviteRole } from './api'
import { Modal } from './Modal'

const DAYS = [1, 7, 14, 30]

export function InviteDialog({ onMade, onClose }: { onMade: () => void; onClose: () => void }) {
  return (
    <Modal title={useStaffT().team.invite} onClose={onClose}>
      <InviteForm onMade={onMade} onDone={onClose} />
    </Modal>
  )
}

/** By link, or by e-mail: the server cannot send those yet, so that one is only shown. */
function InviteForm({ onMade, onDone }: { onMade: () => void; onDone: () => void }) {
  const t = useStaffT().team
  const { roles } = useGateT()
  const { accessToken } = useAuth()
  const refused = useRefusal()
  const examples = useExamples()
  const [byEmail, setByEmail] = useState(false)
  const [name, setName] = useState('')
  const [role, setRole] = useState<InviteRole>('researcher')
  const [days, setDays] = useState(7)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [made, setMade] = useState<{ name: string; link: string } | null>(null)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy || byEmail || !name.trim()) return
    setBusy(true)
    setFailed(false)
    try {
      const invite = await createInvite(accessToken, examples, { name: name.trim(), role, days })
      // After the #, so the secret never reaches a server's log.
      setMade({ name: invite.name, link: `${siteUrl()}#/invite/${invite.secret}` })
      onMade()
    } catch (error) {
      refused(error)
      setFailed(true)
    }
    setBusy(false)
  }

  if (made)
    return <MadeLink {...made} note={examples ? t.linkExample : t.linkOnce} onDone={onDone} />

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div role="group" aria-label={t.how} className="flex gap-1 rounded-xl bg-sunken p-1">
        {[false, true].map((option) => (
          <button
            key={String(option)}
            type="button"
            aria-pressed={byEmail === option}
            onClick={() => setByEmail(option)}
            className={`flex-1 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors duration-150 ${
              byEmail === option ? 'bg-surface text-ink shadow-sm' : 'text-ink-2 hover:text-ink'
            }`}
          >
            {option ? t.byEmail : t.byLink}
          </button>
        ))}
      </div>
      <p className="text-sm text-ink-2">
        {byEmail ? t.emailSoon : t.linkIntro} {t.inviteIntro}
      </p>
      {byEmail ? (
        <label className={LABEL}>
          {t.email}
          <input
            type="email"
            maxLength={254}
            autoComplete="off"
            placeholder={t.emailExample}
            className={FIELD}
          />
        </label>
      ) : (
        <label className={LABEL}>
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
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={LABEL}>
          {t.role}
          <select
            value={role}
            onChange={(event) => setRole(event.target.value as InviteRole)}
            className={FIELD}
          >
            {INVITE_ROLES.map((option) => (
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
      </div>
      {failed && <Alert>{t.changeFailed}</Alert>}
      <button type="submit" disabled={busy || byEmail} className={`${PRIMARY} self-end`}>
        {byEmail ? t.sendEmail : t.makeLink}
      </button>
    </form>
  )
}

function MadeLink({
  name,
  link,
  note,
  onDone,
}: {
  name: string
  link: string
  note: string
  onDone: () => void
}) {
  const t = useStaffT().team
  const [copied, setCopied] = useState<boolean | null>(null)
  return (
    <div className="flex flex-col gap-4">
      <div role="status" className="rounded-xl bg-accent-soft p-4">
        <p className="font-semibold break-words">{t.linkFor(name)}</p>
        <p className="mt-1 text-sm text-ink-2">{note}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <input
            readOnly
            aria-label={t.linkFor(name)}
            value={link}
            onFocus={(event) => event.target.select()}
            className={`${FIELD} min-w-0 flex-1`}
          />
          <button
            type="button"
            onClick={() =>
              void navigator.clipboard.writeText(link).then(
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
      <button type="button" onClick={onDone} className={`${PRIMARY} self-end`}>
        {t.done}
      </button>
    </div>
  )
}
