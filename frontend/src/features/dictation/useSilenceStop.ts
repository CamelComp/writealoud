import { useCallback, useEffect, useRef, useState } from 'react'
import { SILENCE } from '../../lib/config'

export interface SilenceStop {
  /** Seconds left before the recording stops by itself; null while someone is talking. */
  stopsInS: number | null
  /** The last recording was stopped by this hook, not by the person. */
  stoppedForSilence: boolean
  /** "Keep recording": restart the silence count. */
  keepRecording: () => void
}

/**
 * Stops a forgotten recording (task 23.7). The ASR bills for every second of audio sent, silence
 * included, so after `SILENCE.warnS` without speech the screen asks "Still recording?" and, with
 * no answer within `SILENCE.graceS`, stops like a normal Stop: the text dictated so far is edited
 * and kept.
 *
 * Speech is either new transcript text (`activity` changes) or a microphone volume at or above
 * `SILENCE.volume`. The volume check alone would let steady background noise keep a recording
 * alive, so the threshold sits above what noise suppression leaves of a noisy room; the
 * transcript check covers quiet speakers below it.
 */
export function useSilenceStop({
  recording,
  volume,
  activity,
  onStop,
}: {
  recording: boolean
  /** Microphone volume (RMS), 0 to 1, updated every 100 ms. */
  volume: number
  /** Changes whenever the ASR returns new text. */
  activity: unknown
  onStop: () => void
}): SilenceStop {
  const [stopsInS, setStopsInS] = useState<number | null>(null)
  const [stoppedForSilence, setStoppedForSilence] = useState(false)
  const lastHeard = useRef(0)
  const stopRef = useRef(onStop)
  useEffect(() => {
    stopRef.current = onStop
  })

  useEffect(() => {
    if (recording && volume >= SILENCE.volume) lastHeard.current = Date.now()
  }, [recording, volume])

  useEffect(() => {
    if (recording) lastHeard.current = Date.now()
  }, [recording, activity])

  useEffect(() => {
    if (!recording || SILENCE.warnS <= 0) return
    lastHeard.current = Date.now()
    let first = true
    const timer = window.setInterval(() => {
      if (first) {
        first = false
        setStoppedForSilence(false)
      }
      const silentS = (Date.now() - lastHeard.current) / 1000
      const limitS = SILENCE.warnS + SILENCE.graceS
      if (silentS >= limitS) {
        window.clearInterval(timer)
        setStopsInS(null)
        setStoppedForSilence(true)
        stopRef.current()
      } else if (silentS >= SILENCE.warnS) {
        setStopsInS(Math.ceil(limitS - silentS))
      } else {
        setStopsInS(null)
      }
    }, 250)
    return () => window.clearInterval(timer)
  }, [recording])

  const keepRecording = useCallback(() => {
    lastHeard.current = Date.now()
    setStopsInS(null)
  }, [])

  return { stopsInS: recording ? stopsInS : null, stoppedForSilence, keepRecording }
}
