import { CircleUserRound, FolderOpen, PenLine } from 'lucide-react'
import { useState } from 'react'
import { useT } from '../app/i18n'
import { useAuth } from '../features/auth/useAuth'
import { useStaffHome } from '../features/staff/useStaffHome'
import { ViewBar } from '../features/staff/ViewBar'
import type { Route } from '../app/useHashRoute'
import type { LanguageChoice } from './LanguageSelect'
import { LogoMark } from './Logo'
import { ProfileDrawer } from './ProfileDrawer'

const NAV: { route: 'write' | 'documents'; Icon: typeof PenLine }[] = [
  { route: 'write', Icon: PenLine },
  { route: 'documents', Icon: FolderOpen },
]

const ITEM =
  'flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium no-underline transition-colors duration-150'

export function AppHeader({
  route,
  unsaved,
  recording,
  ...language
}: { route: Route; unsaved: boolean; recording: boolean } & LanguageChoice) {
  const t = useT()
  const signedIn = useAuth().status === 'signedIn'
  // A guest has only the writing screen, and the team's area has its own menu.
  const items = useStaffHome() || !signedIn ? [] : NAV
  const [profileOpen, setProfileOpen] = useState(false)

  return (
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3 sm:px-6 lg:py-4">
        <a
          href="#/"
          className="flex items-center gap-3 rounded-md text-ink no-underline"
          aria-label={t.header.home}
        >
          <LogoMark className="h-7 w-8 text-accent" />
          <span className="text-xl leading-none font-bold tracking-tight">WriteAloud</span>
        </a>

        <nav aria-label={t.header.nav}>
          <ul className="flex items-center gap-1">
            {items.map(({ route: target, Icon }) => {
              const current = route === target
              return (
                <li key={target}>
                  <a
                    href={`#/${target}`}
                    aria-current={current ? 'page' : undefined}
                    title={t.header[target]}
                    className={`${ITEM} ${
                      current
                        ? 'bg-accent-soft text-accent-strong'
                        : 'text-ink-2 hover:bg-sunken hover:text-ink'
                    }`}
                  >
                    <Icon aria-hidden className="size-4" strokeWidth={2} />
                    {/* The labels do not fit on a phone. */}
                    <span className="max-sm:sr-only">{t.header[target]}</span>
                  </a>
                </li>
              )
            })}
            <li className={items.length > 0 ? 'ml-1 border-l border-line pl-2' : ''}>
              <button
                type="button"
                onClick={() => setProfileOpen(true)}
                aria-haspopup="dialog"
                aria-expanded={profileOpen}
                aria-label={t.header.profile}
                title={t.header.profile}
                className="grid size-9 place-items-center rounded-full text-ink-2 transition-colors duration-150 hover:bg-sunken hover:text-ink"
              >
                <CircleUserRound aria-hidden className="size-6" strokeWidth={1.75} />
              </button>
            </li>
          </ul>
        </nav>
      </div>
      <ViewBar recording={recording} />
      <ProfileDrawer
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        unsaved={unsaved}
        {...language}
      />
    </header>
  )
}
