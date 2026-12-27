import { LOCALE_NAMES, LOCALES, useT, type Locale } from '../app/i18n'

export type LanguageChoice = {
  locale: Locale
  onLocaleChange: (locale: Locale) => void
}

/** The site's language: in Settings for everyone, and in the profile panel when signed out. */
export function LanguageSelect({ locale, onLocaleChange }: LanguageChoice) {
  const t = useT()
  return (
    <label className="flex flex-col gap-2 text-sm font-medium text-ink">
      {t.settings.languageLabel}
      <select
        value={locale}
        onChange={(event) => onLocaleChange(event.target.value as Locale)}
        className="rounded-lg border border-line-strong bg-surface px-3 py-2 text-base font-normal text-ink"
      >
        {LOCALES.map((option) => (
          // Each language in its own name and language, so anyone can find theirs.
          <option key={option} value={option} lang={option}>
            {LOCALE_NAMES[option]}
          </option>
        ))}
      </select>
    </label>
  )
}
