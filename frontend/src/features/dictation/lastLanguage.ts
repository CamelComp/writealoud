import { LANGUAGES, type Language } from './protocol'

// The language of the last recording in this browser: what the next one is edited in until its own
// is detected. Detected, never chosen, and apart from the site's language.

const KEY = 'writealoud.spokenLanguage'

export function readLastLanguage(): Language {
  try {
    const saved = localStorage.getItem(KEY)
    return LANGUAGES.find((language) => language === saved) ?? 'en'
  } catch {
    return 'en'
  }
}

export function saveLastLanguage(language: Language) {
  try {
    localStorage.setItem(KEY, language)
  } catch {
    // Private mode: the next recording starts from English.
  }
}
