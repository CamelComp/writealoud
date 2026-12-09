import { CircleHelp, PenLine, Settings } from 'lucide-react'
import { useLook } from '../app/look'
import type { Route } from '../app/useHashRoute'
import { LogoMark } from './Logo'

const NAV: { route: Route; label: string; Icon: typeof PenLine }[] = [
  { route: 'write', label: 'Write', Icon: PenLine },
  { route: 'settings', label: 'Settings', Icon: Settings },
  { route: 'help', label: 'Help', Icon: CircleHelp },
]

// Classes per look. Classic is the first draft, kept as it was; Steno is the notebook's dark green
// cover.
const STYLE = {
  classic: {
    header: 'border-b border-line bg-surface',
    brand: 'text-ink',
    tagline: 'text-ink-2',
    title: 'font-bold',
    current: 'bg-accent-soft text-accent-strong',
    other: 'text-ink-2 hover:bg-sunken hover:text-ink',
    focus: '',
  },
  steno: {
    header: 'bg-band text-white',
    brand: 'text-white',
    tagline: 'text-white/80',
    title: 'font-bold',
    current: 'bg-white text-band',
    other: 'text-white/85 hover:bg-white/10 hover:text-white',
    focus: 'focus-visible:outline-white',
  },
}

export function AppHeader({ route }: { route: Route }) {
  const look = useLook()
  const s = STYLE[look]

  return (
    <header className={s.header}>
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3 sm:px-6 lg:py-4">
        <a
          href="#/write"
          className={`flex items-center gap-3 rounded-md no-underline ${s.brand} ${s.focus}`}
          aria-label="WriteAloud, go to Write"
        >
          <LogoMark className={`h-7 w-8 ${look === 'steno' ? 'text-white' : 'text-accent'}`} />
          <span className="flex flex-col leading-tight">
            <span className={`text-xl tracking-tight ${s.title}`}>WriteAloud</span>
            <span className={`hidden text-sm sm:block ${s.tagline}`}>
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
                      current ? s.current : s.other
                    } ${s.focus}`}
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
