import { useCallback, useEffect, useState } from 'react'
import { ReadAloudPlayer, STOPPED, type PlayerState } from './player'
import type { ReadingUnit } from './sentences'
import { createBrowserSpeech, VOICE_LANG, type SpeechEngine } from './speech'

export const RATES = [0.75, 1, 1.25, 1.5] as const
export type Rate = (typeof RATES)[number]

const RATE_KEY = 'writealoud.readingRate'

function readRate(): Rate {
  try {
    const saved = Number(localStorage.getItem(RATE_KEY))
    return (RATES as readonly number[]).includes(saved) ? (saved as Rate) : 1
  } catch {
    return 1
  }
}

let browserSpeech: SpeechEngine | null = null

/**
 * Reads `units` aloud. Reading stops by itself when `blocked` turns on (a recording starts), when
 * the text changes (another version, Undo, Clear, a new recording) and when the screen closes.
 */
export function useReadAloud(units: ReadingUnit[], blocked: boolean, engine?: SpeechEngine) {
  const [state, setState] = useState<PlayerState>(STOPPED)
  const [player] = useState(
    () => new ReadAloudPlayer(engine ?? (browserSpeech ??= createBrowserSpeech()), setState),
  )
  const [rate, setRateState] = useState<Rate>(readRate)
  const supported = (engine ?? browserSpeech)?.supported ?? false

  const textKey = units.map((u) => `${u.language} ${u.text}`).join('\n')
  useEffect(() => {
    if (blocked) player.stop()
  }, [player, blocked])
  useEffect(() => () => player.stop(), [player, textKey])

  const play = useCallback(() => {
    if (!blocked)
      player.play(
        units.map((u) => ({ text: u.text, lang: VOICE_LANG[u.language] })),
        rate,
      )
  }, [player, units, rate, blocked])

  const setRate = useCallback(
    (next: Rate) => {
      setRateState(next)
      player.setRate(next)
      try {
        localStorage.setItem(RATE_KEY, String(next))
      } catch {
        // Private mode: the speed lasts until the page is closed.
      }
    },
    [player],
  )

  return {
    supported,
    status: state.status,
    failed: state.failed,
    /** The unit being read or paused on. */
    current: state.status === 'stopped' ? null : (units[state.index] ?? null),
    index: state.index,
    total: units.length,
    rate,
    play,
    pause: useCallback(() => player.pause(), [player]),
    resume: useCallback(() => player.resume(), [player]),
    stop: useCallback(() => player.stop(), [player]),
    setRate,
    dismissFailure: useCallback(() => player.clearFailure(), [player]),
  }
}

export type ReadAloud = ReturnType<typeof useReadAloud>
