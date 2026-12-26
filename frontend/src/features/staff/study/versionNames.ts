import { useT } from '../../../app/i18n'
import { useStudyT } from '../messages/study'
import type { Version } from './api'

/** A version's name and what it is. */
export function useVersionNames() {
  const t = useStudyT().document
  const { levels } = useT()
  return (id: Version['id']): { name: string; note: string } => {
    if (id === 'said') return { name: t.said, note: t.saidNote }
    if (id === 'edited') return { name: t.edited, note: t.editedNote }
    return { name: levels[id].name, note: t.ai }
  }
}
