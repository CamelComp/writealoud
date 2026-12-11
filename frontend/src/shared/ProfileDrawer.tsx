import { CircleUserRound, FileText, LogIn, UserPlus, X, type LucideIcon } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useT } from '../app/i18n'

// Profile panel, opened from the header. Accounts don't exist yet: the options are shown disabled
// so the place for them is ready. A modal <dialog> gives focus trapping and Esc for free.

export function ProfileDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT()
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    if (open && !element.open) element.showModal()
    if (!open && element.open) element.close()
  }, [open])

  return (
    <dialog
      ref={dialog}
      aria-labelledby="profile-title"
      onClose={onClose}
      // A click on the backdrop lands on the dialog itself, outside its content.
      onClick={(event) => event.target === event.currentTarget && onClose()}
      className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-sm border-l border-line bg-surface p-0 text-ink shadow-xl backdrop:bg-ink/30"
    >
      <aside className="flex h-full flex-col">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 id="profile-title" className="text-lg font-semibold">
            {t.profile.title}
          </h2>
          <button
            type="button"
            onClick={onClose}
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
              <p className="font-semibold">{t.profile.signedOut}</p>
              <p id="profile-soon" className="text-sm text-ink-2">
                {t.profile.soon}
              </p>
            </div>
          </div>

          <ul className="flex flex-col gap-1">
            <Option Icon={LogIn} label={t.profile.signIn} />
            <Option Icon={UserPlus} label={t.profile.createAccount} />
            <Option Icon={FileText} label={t.profile.documents} />
          </ul>
        </div>

        <p className="border-t border-line px-5 py-4 text-sm text-ink-3">
          {t.profile.version(__APP_VERSION__)}
        </p>
      </aside>
    </dialog>
  )
}

function Option({ Icon, label }: { Icon: LucideIcon; label: string }) {
  return (
    <li>
      <button
        type="button"
        disabled
        aria-describedby="profile-soon"
        className="flex w-full cursor-not-allowed items-center gap-3 rounded-lg px-3 py-2.5 text-left font-medium text-ink-3"
      >
        <Icon aria-hidden className="size-5" />
        {label}
      </button>
    </li>
  )
}
