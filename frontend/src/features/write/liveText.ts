import { useEffect, useRef } from 'react'
import type { DictationStatus } from '../dictation/useDictation'

/** What the current recording has produced so far. */
export interface LiveText {
  status: DictationStatus
  finals: string[]
  partial: string
  /** Edited text of this recording and the last final it covers (-1 = none yet). */
  edited: string
  editedThrough: number
}

/** The muted line under the edited text while a recording is on. */
export function liveNote(live: LiveText): string {
  if (live.status === 'finishing') return 'Finishing the text…'
  if (live.status === 'connecting') return 'Getting ready…'
  const pending = [...live.finals.slice(live.editedThrough + 1), live.partial]
    .filter(Boolean)
    .join(' ')
  return pending ? 'Listening… your new words will be edited after a brief pause.' : 'Listening…'
}

/** Follow new text while the reader is at the bottom; leave them alone when they scroll up. */
export function useFollowScroll<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const pinned = useRef(true)
  useEffect(() => {
    const el = ref.current
    if (el && pinned.current) el.scrollTop = el.scrollHeight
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
