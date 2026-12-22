import { useEffect, useId, useRef, useState, type FormEvent, type Ref } from 'react'
import { useT } from '../../app/i18n'
import { goTo } from '../../app/useHashRoute'
import { linkFailed } from './client'
import { useAuth, type AuthProblem } from './useAuth'

// Sign in, create an account, ask for a new password, choose it. One card, one form per route.

export type AuthMode = 'sign-in' | 'sign-up' | 'forgot-password' | 'new-password'

const MIN_PASSWORD = 8

const LINK = 'font-semibold text-accent-strong underline underline-offset-2'

export function AuthScreen({ mode }: { mode: AuthMode }) {
  const t = useT().auth
  const auth = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<AuthProblem | null>(null)
  /** The form is done and the next step is in the person's e-mail. */
  const [sent, setSent] = useState(false)
  const emailInput = useRef<HTMLInputElement>(null)
  const passwordInput = useRef<HTMLInputElement>(null)
  const messageId = useId()

  const asksEmail = mode !== 'new-password'
  const asksPassword = mode !== 'forgot-password'
  const choosesPassword = mode === 'sign-up' || mode === 'new-password'
  const signedIn = auth.status === 'signedIn'

  // Signed in, here or in another tab: back to the text.
  useEffect(() => {
    if (signedIn && mode !== 'new-password') goTo('write')
  }, [signedIn, mode])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const address = email.trim()
    if (asksEmail && !address) return fail('missing', emailInput.current)
    if (asksPassword && !password) return fail('missing', passwordInput.current)
    if (choosesPassword && password.length < MIN_PASSWORD)
      return fail('weak_password', passwordInput.current)

    setBusy(true)
    setProblem(null)
    const result = await {
      'sign-in': () => auth.signIn(address, password),
      'sign-up': () => auth.signUp(address, password),
      'forgot-password': () => auth.requestPasswordReset(address),
      'new-password': () => auth.setNewPassword(password),
    }[mode]()
    setBusy(false)
    if (result.problem) return fail(result.problem, null)
    if (mode === 'forgot-password' || result.confirmEmail) setSent(true)
    else if (mode === 'new-password') goTo('write')
  }

  function fail(next: AuthProblem, field: HTMLInputElement | null) {
    setProblem(next)
    field?.focus()
  }

  const message = problem
    ? t.problems[problem]
    : mode === 'sign-in' && linkFailed
      ? t.linkFailed
      : mode === 'sign-in' && auth.ended
        ? t.ended
        : null
  const describedBy = message ? messageId : undefined
  const copy = t.modes[mode]

  return (
    <main id="main" className="flex min-h-full flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-6 shadow-(--shadow-pane) sm:p-8">
        {sent ? (
          <div role="status">
            <h1 className="text-2xl font-bold tracking-tight">{t.checkEmail}</h1>
            <p className="mt-2 text-ink-2">
              {mode === 'sign-up' ? t.confirmSent(email.trim()) : t.resetSent(email.trim())}
            </p>
            <p className="mt-6 text-sm">
              <a href="#/sign-in" className={LINK}>
                {t.backToSignIn}
              </a>
            </p>
          </div>
        ) : (
          <>
            <h1 className="text-2xl font-bold tracking-tight">{copy.title}</h1>
            <p className="mt-2 text-ink-2">{copy.intro}</p>

            <form onSubmit={submit} noValidate className="mt-6 flex flex-col gap-5">
              {message && (
                <p
                  id={messageId}
                  role="alert"
                  className="rounded-xl border border-danger-line bg-danger-soft px-4 py-3 text-sm text-danger-ink"
                >
                  {message}
                </p>
              )}
              {asksEmail && (
                <Field
                  ref={emailInput}
                  label={t.email}
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={setEmail}
                  describedBy={describedBy}
                />
              )}
              {asksPassword && (
                <Field
                  ref={passwordInput}
                  label={mode === 'new-password' ? t.newPassword : t.password}
                  type="password"
                  autoComplete={choosesPassword ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={setPassword}
                  describedBy={describedBy}
                  hint={choosesPassword ? t.passwordHint : undefined}
                />
              )}
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-accent px-4 py-2.5 font-semibold text-white transition-colors duration-150 hover:bg-accent-strong disabled:cursor-wait disabled:opacity-70"
              >
                {busy ? t.wait : copy.submit}
              </button>
            </form>

            <div className="mt-6 flex flex-col gap-2 text-sm text-ink-2">
              {mode === 'sign-in' && (
                <>
                  <a href="#/forgot-password" className={LINK}>
                    {t.forgot}
                  </a>
                  <p>
                    {t.noAccount}{' '}
                    <a href="#/sign-up" className={LINK}>
                      {t.modes['sign-up'].title}
                    </a>
                  </p>
                </>
              )}
              {mode === 'sign-up' && (
                <p>
                  {t.haveAccount}{' '}
                  <a href="#/sign-in" className={LINK}>
                    {t.modes['sign-in'].title}
                  </a>
                </p>
              )}
              {mode === 'forgot-password' && (
                <a href="#/sign-in" className={LINK}>
                  {t.backToSignIn}
                </a>
              )}
              {mode === 'new-password' && !signedIn && (
                <a href="#/forgot-password" className={LINK}>
                  {t.askNewLink}
                </a>
              )}
            </div>
          </>
        )}
      </div>
      {mode !== 'new-password' && (
        <p className="mt-6 text-sm">
          <a href="#/write" className={LINK}>
            {t.continueAsGuest}
          </a>
        </p>
      )}
    </main>
  )
}

function Field({
  label,
  hint,
  onChange,
  describedBy,
  ref,
  ...input
}: {
  label: string
  type: 'email' | 'password'
  autoComplete: string
  value: string
  onChange: (value: string) => void
  describedBy?: string
  hint?: string
  ref: Ref<HTMLInputElement>
}) {
  const id = useId()
  const hintId = useId()
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-semibold text-ink">
        {label}
      </label>
      <input
        {...input}
        ref={ref}
        id={id}
        name={input.type}
        required
        onChange={(event) => onChange(event.target.value)}
        aria-describedby={[hint && hintId, describedBy].filter(Boolean).join(' ') || undefined}
        className="rounded-lg border border-line-strong bg-surface px-3 py-2.5 text-base text-ink"
      />
      {hint && (
        <p id={hintId} className="text-sm text-ink-3">
          {hint}
        </p>
      )}
    </div>
  )
}
