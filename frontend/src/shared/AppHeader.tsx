import { CircleHelp, PenLine, Settings } from 'lucide-react'
import type { Route } from '../app/useHashRoute'
import { LogoMark } from './Logo'

const NAV: { route: Route; label: string; Icon: typeof PenLine }[] = [
  { route: 'write', label: 'Write', Icon: PenLine },
  { route: 'settings', label: 'Settings', Icon: Settings },
  { route: 'help', label: 'Help', Icon: CircleHelp },
]

export function AppHeader({ route }: { route: Route }) {
  return (
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3 sm:px-6 lg:py-4">
        <a
          href="#/write"
          className="flex items-center gap-3 rounded-md text-ink no-underline"
          aria-label="WriteAloud, go to Write"
        >
          <LogoMark className="h-7 w-8 text-accent" />
          <span className="flex flex-col leading-tight">
            <span className="text-xl font-bold tracking-tight">WriteAloud</span>
            <span className="hidden text-sm text-ink-2 sm:block">
              You speak. You remain the author.
            </span>
          </span>
        </a>

        <nav aria-label="Main">
          <ul className="flex items-center gap-1">
            {NAV.map(({ route: target, label, Icon }) => {
              const current = route === target
              return (
                <li key={target}>
                  <a
                    href={`#/${target}`}
                    aria-current={current ? 'page' : undefined}
                    className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium no-underline transition-colors duration-150 ${
                      current
                        ? 'bg-accent-soft text-accent-strong'
                        : 'text-ink-2 hover:bg-sunken hover:text-ink'
                    }`}
                  >
                    <Icon aria-hidden className="size-4" strokeWidth={2} />
                    <span>{label}</span>
                  </a>
                </li>
              )
            })}
          </ul>
        </nav>
      </div>
    </header>
  )
}
