import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/useAuth'
import { ApiError } from '../documents/api'
import { checkCode, joinGroup, myGroup, type Joining } from './api'
import { useGroupT } from './messages'

// The study group in the profile panel: which one the person is in, and joining with a code from the
// research team. They read the group's name before anything changes.

const BUTTON = 'rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-60'
const PRIMARY = `${BUTTON} bg-accent text-white transition-colors duration-150 hover:bg-accent-strong`
const SECONDARY = `${BUTTON} border border-line-strong bg-surface`

type Problem = 'refused' | 'tooMany' | 'failed'

function problemOf(error: unknown): Problem {
  if (error instanceof ApiError && error.status === 404) return 'refused'
  if (error instanceof ApiError && error.status === 429) return 'tooMany'
  return 'failed'
}

export function GroupSection() {
  const t = useGroupT()
  const { accessToken, sessionEnded } = useAuth()
  /** Undefined until known: then nothing shows. */
  const [group, setGroup] = useState<string | null>()
  const [entering, setEntering] = useState(false)
  const [code, setCode] = useState('')
  const [offer, setOffer] = useState<Joining | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<Problem | null>(null)
  const [joined, setJoined] = useState(false)
  const join = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    let cancelled = false
    myGroup(accessToken).then(
      (found) => !cancelled && setGroup(found.group),
      () => {}, // the panel is complete without it
    )
    return () => {
      cancelled = true
    }
  }, [accessToken])

  useEffect(() => {
    if (offer) join.current?.focus()
  }, [offer])

  if (group === undefined) return null

  const run = async <T,>(ask: () => Promise<T>, then: (answer: T) => void) => {
    if (busy) return
    setBusy(true)
    setProblem(null)
    setJoined(false)
    try {
      then(await ask())
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) sessionEnded()
      setOffer(null)
      setProblem(problemOf(error))
    }
    setBusy(false)
  }
  const check = (event: FormEvent) => {
    event.preventDefault()
    if (code.trim()) void run(() => checkCode(accessToken, code), setOffer)
  }
  const confirm = () =>
    run(
      () => joinGroup(accessToken, code),
      (done) => {
        setGroup(done.group)
        setJoined(true)
        setOffer(null)
        setEntering(false)
        setCode('')
      },
    )

  return (
    <section aria-labelledby="group-title" className="border-t border-line pt-5">
      <h3 id="group-title" className="font-semibold">
        {t.title}
      </h3>
      <p role="status" className="mt-1 text-sm text-ink-2">
        {joined && group ? t.joined(group) : group ? t.current(group) : t.none}
      </p>
      {offer ? (
        <div className="mt-3 rounded-xl border border-line-strong bg-sunken px-4 py-3">
          {offer.leaves === offer.group ? (
            <>
              <p>{t.already(offer.group)}</p>
              <button
                ref={join}
                type="button"
                onClick={() => setOffer(null)}
                className={`${SECONDARY} mt-3`}
              >
                {t.cancel}
              </button>
            </>
          ) : (
            <>
              <p className="font-semibold">{t.confirm(offer.group)}</p>
              <p className="mt-1 text-sm text-ink-2">
                {offer.leaves && `${t.leaves(offer.leaves)} `}
                {t.meaning}
              </p>
              <div className="mt-3 flex gap-2">
                <button
                  ref={join}
                  type="button"
                  disabled={busy}
                  onClick={() => void confirm()}
                  className={PRIMARY}
                >
                  {t.join}
                </button>
                <button type="button" onClick={() => setOffer(null)} className={SECONDARY}>
                  {t.cancel}
                </button>
              </div>
            </>
          )}
        </div>
      ) : group && !entering ? (
        <button
          type="button"
          onClick={() => setEntering(true)}
          className="mt-2 text-sm font-medium text-accent-strong underline underline-offset-2"
        >
          {t.another}
        </button>
      ) : (
        <form onSubmit={check} className="mt-3 flex items-end gap-2">
          <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm font-medium text-ink-2">
            {t.code}
            <input
              value={code}
              onChange={(event) => setCode(event.target.value)}
              maxLength={40}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              aria-invalid={problem === 'refused' || undefined}
              aria-describedby={problem ? 'group-problem' : undefined}
              className="w-full rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-base font-normal text-ink uppercase"
            />
          </label>
          <button type="submit" disabled={busy || !code.trim()} className={PRIMARY}>
            {busy ? t.wait : t.next}
          </button>
        </form>
      )}
      {problem && (
        <p id="group-problem" role="alert" className="mt-2 text-sm text-danger-ink">
          {t[problem]}
        </p>
      )}
    </section>
  )
}
