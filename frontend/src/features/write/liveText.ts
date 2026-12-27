import { useEffect, useRef } from 'react'
import type { Messages } from '../../app/i18n'
import type { Language } from '../dictation/protocol'
import type { DictationStatus } from '../dictation/useDictation'

/** What the current recording has produced so far. */
export interface LiveText {
  status: DictationStatus
  finals: string[]
  partial: string
  /** The language detected so far; null = none yet. */
  language: Language | null
  /** Edited text of this recording and the last final it covers (-1 = none yet). */
  edited: string
  editedThrough: number
}

/** The muted line under the edited text while a recording is on. */
export function liveNote(live: LiveText, t: Messages): string {
  if (live.status === 'finishing') return t.panes.finishing
  if (live.status === 'connecting') return t.panes.gettingReady
  const pending = [...live.finals.slice(live.editedThrough + 1), live.partial]
    .filter(Boolean)
    .join(' ')
  return pending ? t.panes.listeningPending : t.panes.listening
}

/** Follow new text while the reader is at the bottom; leave them alone when they scroll up. */
export function useFollowScroll<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const pinned = useRef(true)
  const height = useRef(0)
  // Only when the text grows: a render that adds nothing (such as the read-aloud highlight
  // moving) must not pull the view away from where it is.
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (pinned.current && el.scrollHeight > height.current) el.scrollTop = el.scrollHeight
    height.current = el.scrollHeight
  })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const onScroll = () => {
      pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [])
  return ref
}
