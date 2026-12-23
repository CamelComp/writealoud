import { useState } from 'react'
import { useT } from '../../../app/i18n'
import { LEVELS } from '../../write/levels'
import { staffHref, type StaffAddress } from '../address'
import { timeZone } from '../format'
import { useStudyT } from '../messages/study'
import { FIELD, LABEL, SECONDARY } from '../ui'
import { FILTERS, cleanCode, readFilters, withParams } from './filters'

/** The filters every screen of the study shares. They live in the address. */
export function FilterBar({ address }: { address: StaffAddress }) {
  const t = useStudyT().filters
  const { levels } = useT()
  const filters = readFilters(address.filters)
  const set = (changes: Record<string, string>) => {
    // Another selection starts again from its first page.
    const next = withParams(address, { ...changes, page: '' })
    window.location.hash = staffHref(address.tab, null, next)
  }
  const some = FILTERS.some((name) => filters[name])

  return (
    <div role="search" aria-label={t.label} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-3">
        {/* Another code from outside (a link, Back) starts the field again. */}
        <CodeField
          key={filters.participant}
          value={filters.participant}
          onChange={(participant) => set({ participant })}
        />
        <label className={LABEL}>
          {t.from}
          <input
            type="date"
            value={filters.from}
            max={filters.to || undefined}
            onChange={(event) => set({ from: event.target.value })}
            className={FIELD}
          />
        </label>
        <label className={LABEL}>
          {t.to}
          <input
            type="date"
            value={filters.to}
            min={filters.from || undefined}
            onChange={(event) => set({ to: event.target.value })}
            className={FIELD}
          />
        </label>
        <label className={LABEL}>
          {t.level}
          <select
            value={filters.level}
            onChange={(event) => set({ level: event.target.value })}
            className={FIELD}
          >
            <option value="">{t.anyLevel}</option>
            {LEVELS.map((level) => (
              <option key={level} value={level}>
                {levels[level].name}
              </option>
            ))}
          </select>
        </label>
        {some && (
          <button
            type="button"
            onClick={() => set(Object.fromEntries(FILTERS.map((name) => [name, ''])))}
            className={SECONDARY}
          >
            {t.clear}
          </button>
        )}
      </div>
      <p className="text-sm text-ink-3">{t.zone(timeZone())}</p>
    </div>
  )
}

function CodeField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const t = useStudyT().filters
  const [text, setText] = useState(value)
  const apply = () => {
    const code = cleanCode(text)
    if (code === value) setText(code)
    else onChange(code)
  }
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        apply()
      }}
    >
      <label className={LABEL}>
        {t.participant}
        <input
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          onBlur={apply}
          placeholder={t.participantExample}
          autoComplete="off"
          spellCheck={false}
          className={`${FIELD} w-60`}
        />
      </label>
    </form>
  )
}
