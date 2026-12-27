import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { en, type Messages } from './en'
import { fr } from './fr'
import { pt } from './pt'

// The site's language, chosen in Settings → Language (or in the profile panel when signed
// out) and saved in this browser. English is the default; the browser's language is not used, so everyone starts from the same page.
// Only the interface changes: dictation stays in English (useDictation sends language 'en').

export type { DictationError, Messages } from './en'

export const LOCALES = ['en', 'fr', 'pt'] as const
export type Locale = (typeof LOCALES)[number]

/** Each language named in itself, for the selector. */
export const LOCALE_NAMES: Record<Locale, string> = {
  en: 'English',
  fr: 'Français',
  pt: 'Português',
}

/** BCP 47 tag for <html lang>, so screen readers and hyphenation use the right language. */
const HTML_LANG: Record<Locale, string> = { en: 'en', fr: 'fr', pt: 'pt-BR' }

const MESSAGES: Record<Locale, Messages> = { en, fr, pt }

const KEY = 'writealoud.locale'

function isLocale(value: string | null): value is Locale {
  return (LOCALES as readonly (string | null)[]).includes(value)
}

export function readLocale(): Locale {
  try {
    // ?lang=fr (or pt, en) in the address wins, for demos and screenshots.
    const saved = new URLSearchParams(location.search).get('lang') ?? localStorage.getItem(KEY)
    return isLocale(saved) ? saved : 'en'
  } catch {
    return 'en'
  }
}

export function applyLocale(locale: Locale) {
  document.documentElement.lang = HTML_LANG[locale]
}

export function useLocaleState() {
  const [locale, setLocale] = useState<Locale>(readLocale)
  useEffect(() => applyLocale(locale), [locale])
  const update = useCallback((next: Locale) => {
    setLocale(next)
    try {
      localStorage.setItem(KEY, next)
    } catch {
      // Private mode: the choice lasts until the page is closed.
    }
  }, [])
  return [locale, update] as const
}

export const LocaleContext = createContext<Locale>('en')

/** The texts of the current language. */
export function useT(): Messages {
  return MESSAGES[useContext(LocaleContext)]
}
