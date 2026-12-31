import { useT } from '../app/i18n'
import { setTimeZone, TIME_ZONES, useTimeZone, type TimeZone } from '../app/timeZone'

/** The time zone of the site's dates and times, in the profile panel. */
export function TimeZoneSelect() {
  const t = useT().settings
  return (
    <label className="flex flex-col gap-2 text-sm font-medium text-ink">
      {t.timeZoneLabel}
      <select
        value={useTimeZone()}
        onChange={(event) => setTimeZone(event.target.value as TimeZone)}
        className="rounded-lg border border-line-strong bg-surface px-3 py-2 text-base font-normal text-ink"
      >
        {TIME_ZONES.map((zone) => (
          <option key={zone} value={zone}>
            {t.timeZones[zone]}
          </option>
        ))}
      </select>
    </label>
  )
}
