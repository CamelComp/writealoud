export const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:8000').replace(/\/+$/, '')

/** Same host as the API, over ws:// or wss://. */
export const WS_URL = API_URL.replace(/^http/, 'ws')

function numberFromEnv(value: string | undefined, fallback: number): number {
  const parsed = Number(value)
  return value !== undefined && value !== '' && Number.isFinite(parsed) ? parsed : fallback
}

/**
 * Stopping a forgotten recording (task 23.7): after `warnS` seconds without speech the screen asks
 * "Still recording?", and after `graceS` more it stops. `volume` is the microphone RMS (0 to 1)
 * that counts as speech. `warnS` of 0 turns the check off.
 */
export const SILENCE = {
  warnS: numberFromEnv(import.meta.env.VITE_SILENCE_WARN_S, 60),
  graceS: numberFromEnv(import.meta.env.VITE_SILENCE_GRACE_S, 15),
  volume: numberFromEnv(import.meta.env.VITE_SILENCE_VOLUME, 0.02),
}
