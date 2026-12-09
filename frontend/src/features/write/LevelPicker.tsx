import { RefreshCw } from 'lucide-react'
import { useT } from '../../app/i18n'
import type { Level } from '../dictation/protocol'
import { LEVELS } from './levels'

export function LevelPicker({
  level,
  onChange,
  locked,
  reeditFrom,
}: {
  level: Level
  onChange: (level: Level) => void
  /** Level is fixed for the whole recording (protocol §4.1). */
  locked: boolean
  /** Level of the text already written, when it differs from the chosen one. */
  reeditFrom: Level | null
}) {
  const t = useT()
  const name = (l: Level) => t.levels[l].name

  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-6">
      <fieldset disabled={locked} className="min-w-0">
        <legend className="sr-only">{t.levelPicker.legend}</legend>
        <div className="flex items-center gap-3">
          <span aria-hidden className="hidden text-sm font-medium text-ink-2 sm:inline">
            {t.levelPicker.aiChanges}
          </span>
          <div className="inline-flex rounded-xl border border-line bg-sunken p-1">
            {LEVELS.map((option) => (
              <label
                key={option}
                className="relative cursor-pointer rounded-lg px-4 py-1.5 text-sm font-semibold text-ink-2 transition-colors duration-150 select-none hover:text-ink has-checked:bg-surface has-checked:text-accent-strong has-checked:shadow-(--shadow-pane) has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-accent has-disabled:cursor-not-allowed has-disabled:hover:text-ink-2"
              >
                <input
                  type="radio"
                  name="level"
                  value={option}
                  checked={level === option}
                  onChange={() => onChange(option)}
                  aria-describedby="level-hint"
                  className="sr-only"
                />
                {name(option)}
              </label>
            ))}
          </div>
        </div>
      </fieldset>

      <p id="level-hint" className="text-sm text-ink-2">
        {locked ? t.levelPicker.during(name(level)) : t.levels[level].hint}
      </p>

      {reeditFrom !== null && !locked && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-2 lg:ml-auto">
          <span>{t.levelPicker.appliesNext(name(reeditFrom))}</span>
          <button
            type="button"
            aria-disabled="true"
            aria-describedby="reedit-soon"
            onClick={(event) => event.preventDefault()}
            className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-lg border border-line px-2.5 py-1 font-medium text-ink-3"
          >
            <RefreshCw aria-hidden className="size-3.5" />
            {t.levelPicker.reedit(name(level))}
          </button>
          <span id="reedit-soon" className="text-ink-3">
            {t.levelPicker.comingSoon}
          </span>
        </p>
      )}
    </div>
  )
}
