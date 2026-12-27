import { Check } from 'lucide-react'
import { goTo } from '../../app/useHashRoute'
import { useAccess } from './access'
import { useGateT } from './messages/gate'

/** For the team, in the profile panel: see the site as a profile below their own. The list always
    starts from their own profile, so there is a way back from any view. */
export function ViewPicker({ onPick }: { onPick: () => void }) {
  const t = useGateT()
  const { role, own, views, setView } = useAccess()
  if (!own.role || views.length === 0) return null

  return (
    <section aria-labelledby="view-as" className="border-t border-line pt-6">
      <h3 id="view-as" className="text-sm font-medium">
        {t.viewAs}
      </h3>
      <p className="mt-1 text-sm text-ink-2">{t.viewIntro}</p>
      <ul className="mt-3 flex flex-col gap-1">
        {[own.role, ...views].map((option) => {
          const current = option === role
          return (
            <li key={option}>
              <button
                type="button"
                aria-pressed={current}
                onClick={() => {
                  setView(option)
                  goTo('home')
                  onPick()
                }}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left font-medium transition-colors duration-150 ${
                  current
                    ? 'bg-accent-soft text-accent-strong'
                    : 'text-ink-2 hover:bg-sunken hover:text-ink'
                }`}
              >
                <span className="flex-1">
                  {t.views[option]}
                  {option === own.role && ` ${t.ownProfile}`}
                </span>
                {current && <Check aria-hidden className="size-5" />}
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
