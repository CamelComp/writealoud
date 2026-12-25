import { useContext } from 'react'
import { LocaleContext, type Locale } from '../../../app/i18n'
import { en, type StaffMessages } from './en'
import { fr } from './fr'
import { pt } from './pt'

export type { StaffMessages } from './en'

const MESSAGES: Record<Locale, StaffMessages> = { en, fr, pt }

/** The staff area's texts in the site's language. */
export function useStaffT(): StaffMessages {
  return MESSAGES[useContext(LocaleContext)]
}
