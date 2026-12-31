import { useEffect, useState, type ReactNode } from 'react'
import { goTo } from '../../app/useHashRoute'
import { useAuth } from '../auth/useAuth'
import { ApiError } from '../documents/api'
import { useAccess } from './access'
import { staffHref } from './address'
import { saveExamples } from './examples'
import { useFormat } from './format'
import { useGateT } from './messages/gate'
import { useInviteT, type InviteProblem } from './messages/invite'
import { forgetInvite, pendingInvite } from './pendingInvite'
import { acceptInvite, checkInvite, type OfferedInvite } from './team/api'
import { isPracticeLink } from './team/practice'
import { PRIMARY, SECONDARY } from './ui'

// Following an invitation to the research team: sign in or create an account, read what it means,
// and only then accept. Nothing changes until the button is pressed.

function problemOf(error: unknown): InviteProblem {
  const known: readonly string[] = [
    'invite_unknown',
    'invite_used',
    'invite_expired',
    'invite_cancelled',
    'already_on_team',
  ]
  return error instanceof ApiError && error.detail && known.includes(error.detail)
    ? (error.detail as InviteProblem)
    : 'failed'
}

export default function InviteScreen() {
  const t = useInviteT()
  const { roles } = useGateT()
  const { status, user, accessToken, sessionEnded } = useAuth()
  const { refresh } = useAccess()
  const { moment } = useFormat()
  const [secret, setSecret] = useState(pendingInvite)
  const [offer, setOffer] = useState<OfferedInvite | null>(null)
  const [problem, setProblem] = useState<InviteProblem | null>(null)
  const [busy, setBusy] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const signedIn = status === 'signedIn'
  const example = secret !== null && isPracticeLink(secret)

  // Another link opened in the same tab.
  useEffect(() => {
    const onChange = () => {
      const next = pendingInvite()
      if (next) setSecret(next)
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])

  useEffect(() => {
    if (!signedIn || !secret) return
    let cancelled = false
    checkInvite(accessToken, secret).then(
      (found) => {
        if (cancelled) return
        setOffer(found)
        setProblem(null)
      },
      (error: unknown) => {
        if (cancelled) return
        if (error instanceof ApiError && error.status === 401) sessionEnded()
        const why = problemOf(error)
        // Of no more use; kept only when the server could not be asked.
        if (why !== 'failed') forgetInvite()
        setProblem(why)
      },
    )
    return () => {
      cancelled = true
    }
  }, [signedIn, secret, accessToken, sessionEnded, attempt])

  const accept = async () => {
    if (!secret || busy) return
    setBusy(true)
    try {
      await acceptInvite(accessToken, secret)
      forgetInvite()
      if (example) {
        // Back to the team the person joined, not to the real one.
        saveExamples(true)
        window.location.hash = staffHref('team')
        return
      }
      refresh()
      goTo('home')
    } catch (error) {
      const why = problemOf(error)
      if (why !== 'failed') forgetInvite()
      setProblem(why)
    }
    setBusy(false)
  }

  const leave = () => {
    forgetInvite()
    goTo('home')
  }

  let body: ReactNode
  if (!secret) body = <p className="mt-2 text-ink-2">{t.problems.invite_unknown}</p>
  else if (!signedIn)
    body = (
      <>
        <p className="mt-2 text-ink-2">{t.signInFirst}</p>
        <div className="mt-6 flex flex-wrap gap-2">
          <a href="#/sign-in" className={PRIMARY}>
            {t.signIn}
          </a>
          <a href="#/sign-up" className={SECONDARY}>
            {t.createAccount}
          </a>
        </div>
      </>
    )
  else if (problem)
    body = (
      <>
        <p role="alert" className="mt-2 text-danger-ink">
          {t.problems[problem]}
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          {problem === 'failed' && (
            <button
              type="button"
              onClick={() => {
                setProblem(null)
                setAttempt((n) => n + 1)
              }}
              className={PRIMARY}
            >
              {t.retry}
            </button>
          )}
          <button type="button" onClick={leave} className={SECONDARY}>
            {t.leave}
          </button>
        </div>
      </>
    )
  else if (!offer)
    body = (
      <p role="status" className="mt-2 text-ink-2">
        {t.checking}
      </p>
    )
  else
    body = (
      <>
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          {!example && (
            <>
              <dt className="text-ink-2">{t.account}</dt>
              <dd className="truncate font-semibold">{user?.email}</dd>
            </>
          )}
          <dt className="text-ink-2">{t.role}</dt>
          <dd className="font-semibold">{roles[offer.role]}</dd>
          <dt className="text-ink-2">{t.name}</dt>
          <dd className="font-semibold">{offer.name}</dd>
          <dt className="text-ink-2">{t.expires}</dt>
          <dd>{moment(offer.expires_at)}</dd>
        </dl>
        {offer.has_documents ? (
          <div className="mt-4 rounded-xl bg-sunken px-4 py-3">
            <p className="font-semibold">{t.warningTitle}</p>
            <p className="mt-1 text-ink-2">{t.warning}</p>
          </div>
        ) : (
          <p className="mt-4 text-ink-2">{example ? t.example : t.teamAccount}</p>
        )}
        <div className="mt-6 flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => void accept()} className={PRIMARY}>
            {t.accept}
          </button>
          <button type="button" disabled={busy} onClick={leave} className={SECONDARY}>
            {t.notNow}
          </button>
        </div>
      </>
    )

  return (
    <main id="main" className="mx-auto w-full max-w-xl px-4 py-10 sm:px-6">
      <div className="rounded-2xl border border-line bg-surface p-6 shadow-(--shadow-pane) sm:p-8">
        <h1 className="text-2xl font-bold tracking-tight">{t.title}</h1>
        {body}
      </div>
    </main>
  )
}
