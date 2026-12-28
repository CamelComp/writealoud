import {
  ChartColumn,
  CircleUserRound,
  FileText,
  FolderOpen,
  PenLine,
  SlidersHorizontal,
  UserCog,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { useT } from '../app/i18n'
import { useAuth } from '../features/auth/useAuth'
import { useAccess } from '../features/staff/access'
import { staffHref } from '../features/staff/address'
import { useGateT } from '../features/staff/messages/gate'
import { sharedFilters } from '../features/staff/study/filters'
import { openTab, tabsFor, type TabId } from '../features/staff/tabs'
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

const STAFF_ICONS: Record<TabId, LucideIcon> = {
  overview: ChartColumn,
  participants: Users,
  documents: FileText,
  services: SlidersHorizontal,
  team: UserCog,
}

interface Item {
  id: string
  href: string
  name: string
  Icon: LucideIcon
  current: boolean
}

const ITEM =
  'flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium no-underline transition-colors duration-150'

export function AppHeader({
  route,
  staffPath,
  unsaved,
  recording,
  ...language
}: {
  route: Route
  /** The address inside the staff area, when it is open. */
  staffPath: string
  unsaved: boolean
  recording: boolean
} & LanguageChoice) {
  const t = useT()
  const gate = useGateT()
  const signedIn = useAuth().status === 'signedIn'
  const staffHome = useStaffHome()
  const { staff, can } = useAccess()
  const [profileOpen, setProfileOpen] = useState(false)

  let items: Item[] = []
  if (staff) {
    const tabs = tabsFor(can)
    const open = route === 'staff' ? openTab(tabs, staffPath) : null
    items = tabs.map(({ id, study }) => ({
      id,
      href: staffHref(id, null, study && open ? sharedFilters(open.address.filters) : {}),
      name: gate.tabs[id],
      Icon: STAFF_ICONS[id],
      current: id === open?.tab.id,
    }))
  } else if (signedIn && !staffHome) {
    // A guest has only the writing screen.
    items = NAV.map(({ route: id, Icon }) => ({
      id,
      href: `#/${id}`,
      name: t.header[id],
      Icon,
      current: route === id,
    }))
  }

  return (
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3 sm:px-6 lg:py-4">
        <a
          href="#/"
          className="flex items-center gap-3 rounded-md text-ink no-underline"
          aria-label={t.header.home}
        >
          <LogoMark className="h-7 w-8 text-accent" />
          <span
            className={`text-xl leading-none font-bold tracking-tight ${staff ? 'max-sm:sr-only' : ''}`}
          >
            WriteAloud
          </span>
        </a>

        <nav aria-label={staff ? gate.tabsLabel : t.header.nav}>
          <ul className="flex items-center gap-1">
            {items.map(({ id, href, name, Icon, current }) => (
              <li key={id}>
                <a
                  href={href}
                  aria-current={current ? 'page' : undefined}
                  title={name}
                  className={`${ITEM} ${
                    current
                      ? 'bg-accent-soft text-accent-strong'
                      : 'text-ink-2 hover:bg-sunken hover:text-ink'
                  }`}
                >
                  <Icon aria-hidden className="size-4" strokeWidth={2} />
                  {/* The labels do not fit on a phone; the team's, more of them, nor on a tablet. */}
                  <span className={staff ? 'max-lg:sr-only' : 'max-sm:sr-only'}>{name}</span>
                </a>
              </li>
            ))}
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
