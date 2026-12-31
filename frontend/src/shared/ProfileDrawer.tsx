import {
  CircleUserRound,
  FileText,
  LogIn,
  LogOut,
  UserPlus,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useT } from '../app/i18n'
import { useAuth } from '../features/auth/useAuth'
import { GroupSection } from '../features/groups/GroupSection'
import { useAccess } from '../features/staff/access'
import { TestServices } from '../features/settings/TestServices'
import { useGateT } from '../features/staff/messages/gate'
import { OwnAccessGate } from '../features/staff/StaffGate'
import { ViewPicker } from '../features/staff/ViewPicker'
import { TimeZoneSelect } from './TimeZoneSelect'
import { LanguageSelect, type LanguageChoice } from './LanguageSelect'

// Profile panel, opened from the header. On a site without sign-in the account options are shown
// disabled. A modal <dialog> gives focus trapping and Esc for free.

const OPTION = 'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left font-medium'
const ACTIVE = `${OPTION} text-ink-2 no-underline transition-colors duration-150 hover:bg-sunken hover:text-ink`

export function ProfileDrawer({
  open,
  onClose,
  unsaved,
  locale,
  onLocaleChange,
}: {
  open: boolean
  onClose: () => void
  /** There is text not saved, or a recording under way, which signing out loses. */
  unsaved: boolean
} & LanguageChoice) {
  const t = useT()
  const { status, user, ended, signOut } = useAuth()
  const { staff, own } = useAccess()
  const gate = useGateT()
  const [confirming, setConfirming] = useState(false)
  const [accessShown, setAccessShown] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    if (open && !element.open) element.showModal()
    if (!open && element.open) element.close()
  }, [open])

  const close = () => {
    setConfirming(false)
    onClose()
  }
  const leave = () => {
    close()
    void signOut()
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="profile-title"
      onClose={close}
      // A click on the backdrop lands on the dialog itself, outside its content.
      onClick={(event) => event.target === event.currentTarget && close()}
      className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-sm border-l border-line bg-surface p-0 text-ink shadow-xl backdrop:bg-ink/30"
    >
      <aside className="flex h-full flex-col">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 id="profile-title" className="text-lg font-semibold">
            {t.profile.title}
          </h2>
          <button
            type="button"
            onClick={close}
            aria-label={t.profile.close}
            className="grid size-9 place-items-center rounded-lg text-ink-2 transition-colors duration-150 hover:bg-sunken hover:text-ink"
          >
            <X aria-hidden className="size-5" />
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-6 overflow-y-auto px-5 py-6">
          <div className="flex items-center gap-3">
            <span className="grid size-12 shrink-0 place-items-center rounded-full bg-sunken text-ink-3">
              <CircleUserRound aria-hidden className="size-7" strokeWidth={1.5} />
            </span>
            <div className="min-w-0">
              {user ? (
                <>
                  <p className="text-sm text-ink-2">{t.profile.signedInAs}</p>
                  <p className="truncate font-semibold" title={user.email}>
                    {user.email}
                  </p>
                  {own.role && own.role !== 'participant' && (
                    <p className="text-sm text-ink-2">
                      {gate.roleLabel}: {gate.roles[own.role]}
                    </p>
                  )}
                </>
              ) : (
                <>
                  <p className="font-semibold">{t.profile.signedOut}</p>
                  <p id="profile-note" className="text-sm text-ink-2">
                    {status === 'off' ? t.profile.soon : ended ? t.auth.ended : t.profile.guest}
                  </p>
                </>
              )}
            </div>
          </div>

          <ul className="flex flex-col gap-1">
            {status === 'off' && (
              <>
                <Disabled Icon={LogIn} label={t.profile.signIn} />
                <Disabled Icon={UserPlus} label={t.profile.createAccount} />
                <Disabled Icon={FileText} label={t.profile.documents} />
              </>
            )}
            {status === 'guest' && (
              <>
                <LinkOption Icon={LogIn} label={t.profile.signIn} href="#/sign-in" onOpen={close} />
                <LinkOption
                  Icon={UserPlus}
                  label={t.profile.createAccount}
                  href="#/sign-up"
                  onOpen={close}
                />
              </>
            )}
            {status === 'signedIn' && (
              <>
                {!staff && (
                  <LinkOption
                    Icon={FileText}
                    label={t.profile.documents}
                    href="#/documents"
                    onOpen={close}
                  />
                )}
                {!confirming && (
                  <li>
                    <button
                      type="button"
                      onClick={() => (unsaved ? setConfirming(true) : leave())}
                      className={ACTIVE}
                    >
                      <LogOut aria-hidden className="size-5" />
                      {t.profile.signOut}
                    </button>
                  </li>
                )}
              </>
            )}
          </ul>

          {open && status === 'signedIn' && own.role === 'participant' && <GroupSection />}

          {confirming && (
            <div role="alert" className="rounded-xl border border-line-strong bg-sunken px-4 py-3">
              <p>{t.profile.signOutConfirm}</p>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={leave}
                  className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-accent-strong"
                >
                  {t.profile.signOut}
                </button>
                <button
                  type="button"
                  autoFocus
                  onClick={() => setConfirming(false)}
                  className="rounded-xl border border-line-strong bg-surface px-4 py-2 text-sm font-semibold"
                >
                  {t.dock.cancel}
                </button>
              </div>
            </div>
          )}

          <ViewPicker onPick={close} />

          {own.role && own.role !== 'participant' && (
            <details onToggle={(event) => setAccessShown(event.currentTarget.open)}>
              <summary className="cursor-pointer font-medium text-ink-2">{gate.ownAccess}</summary>
              {accessShown && <OwnAccessGate />}
            </details>
          )}

          <div className="flex flex-col gap-4 border-t border-line pt-6">
            <LanguageSelect locale={locale} onLocaleChange={onLocaleChange} />
            <TimeZoneSelect />
          </div>

          {/* Without accounts there is no research area to hold them. */}
          {open && !own.role && own.can('choose_providers') && <TestServices />}
        </div>

        <p className="border-t border-line px-5 py-4 text-sm text-ink-3">
          {t.profile.version(__APP_VERSION__)}
        </p>
      </aside>
    </dialog>
  )
}

function LinkOption({
  Icon,
  label,
  href,
  onOpen,
}: {
  Icon: LucideIcon
  label: string
  href: string
  onOpen: () => void
}) {
  return (
    <li>
      <a href={href} onClick={onOpen} className={ACTIVE}>
        <Icon aria-hidden className="size-5" />
        {label}
      </a>
    </li>
  )
}

function Disabled({ Icon, label }: { Icon: LucideIcon; label: string }) {
  return (
    <li>
      <button
        type="button"
        disabled
        aria-describedby="profile-note"
        className={`${OPTION} cursor-not-allowed text-ink-3`}
      >
        <Icon aria-hidden className="size-5 shrink-0" />
        {label}
      </button>
    </li>
  )
}
