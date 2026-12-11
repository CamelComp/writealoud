import { Plus, RefreshCw } from 'lucide-react'
import { useT } from '../../app/i18n'
import type { Level } from '../dictation/protocol'
import { LEVELS } from './levels'

// The three levels as tabs in the edited pane's title row, one per level, never two of the same.
// The open tab is the level of the next recording and the version on screen. Once there is text, a
// level without a version shows a "+": opening it offers to generate that version.
// Each level's hint is in a tooltip.

export function LevelTabs({
  level,
  onChange,
  locked,
  hasVersion,
}: {
  level: Level
  onChange: (level: Level) => void
  /** Level is fixed for the whole recording (protocol §4.1). */
  locked: boolean
  /** Whether a version exists at this level; null before there is any text. */
  hasVersion: ((level: Level) => boolean) | null
}) {
  const t = useT()

  return (
    <fieldset disabled={locked} className="min-w-0">
      <legend className="sr-only">{t.levelPicker.legend}</legend>
      <div className="flex items-center gap-1">
        {LEVELS.map((option) => {
          const missing = hasVersion !== null && !hasVersion(option)
          return (
            <div key={option} className="group relative">
              <label className="flex cursor-pointer items-center gap-1 rounded-t-md border-b-2 border-transparent px-2.5 py-1 text-sm font-semibold text-ink-2 transition-colors duration-150 select-none hover:text-ink has-checked:border-accent has-checked:text-accent-strong has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-accent has-disabled:cursor-not-allowed has-disabled:hover:text-ink-2">
                <input
                  type="radio"
                  name="level"
                  value={option}
                  checked={level === option}
                  onChange={() => onChange(option)}
                  aria-describedby={`level-hint-${option}`}
                  className="sr-only"
                />
                {missing && <Plus aria-hidden className="size-3.5" strokeWidth={2.5} />}
                <span className={missing ? 'text-ink-3 group-hover:text-ink' : ''}>
                  {t.levels[option].name}
                </span>
              </label>
              <span
                id={`level-hint-${option}`}
                role="tooltip"
                className="pointer-events-none invisible absolute top-full right-0 z-10 mt-2 w-56 rounded-lg bg-ink px-3 py-2 text-sm font-normal text-white opacity-0 shadow-lg transition-opacity duration-150 group-hover:visible group-hover:opacity-100 group-has-focus-visible:visible group-has-focus-visible:opacity-100"
              >
                {t.levels[option].hint}
              </span>
            </div>
          )
        })}
      </div>
    </fieldset>
  )
}

/** The open tab's level has no version yet: one click makes it from the transcripts (POST /edit). */
export function MissingVersion({ level, onGenerate }: { level: Level; onGenerate: () => void }) {
  const t = useT()
  const name = t.levels[level].name
  return (
    <div className="flex h-full min-h-40 flex-col items-center justify-center gap-3 text-center">
      <p className="text-lg font-semibold text-ink">{t.levelPicker.notYet(name)}</p>
      <button
        type="button"
        onClick={onGenerate}
        className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-accent-strong"
      >
        <RefreshCw aria-hidden className="size-4" />
        {t.levelPicker.generate(name)}
      </button>
      <p className="max-w-sm text-sm text-ink-2">{t.levelPicker.generateHint}</p>
    </div>
  )
}
