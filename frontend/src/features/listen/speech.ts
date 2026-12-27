import type { Language } from '../dictation/protocol'

// The small interface the read-aloud feature talks to. Today it is backed by the browser's own
// speech synthesis (Web Speech API), which costs nothing, needs no key and sends no text to our
// server (some browser voices are online ones, run by the browser's maker). A server-side voice (backend/app/services/tts) could implement the same interface later
// without touching the player or the screen.

/**
 * What the screen calls 1× is this fraction of the browser voice's own speed, which is too fast for
 * people listening in a second language. The other speeds scale with it.
 */
export const NORMAL_RATE = 0.85

/** The voice asked for in each language; without one, another of the same language is used. */
export const VOICE_LANG: Record<Language, string> = { en: 'en-US', fr: 'fr-CA', pt: 'pt-BR' }

export interface SpeakOptions {
  /** 1 is the normal reading speed. */
  rate: number
  /** BCP 47 tag of the text's language. */
  lang: string
}

export interface SpeakHandlers {
  onStart: () => void
  onEnd: () => void
  /** `interrupted` and `canceled` are reported when we stop it ourselves. */
  onError: (error: string) => void
}

export interface SpeechEngine {
  readonly supported: boolean
  /** Speaks one short text (a sentence). Only one is spoken at a time. */
  speak: (text: string, options: SpeakOptions, handlers: SpeakHandlers) => void
  /** Stops speaking at once and drops anything queued. */
  cancel: () => void
}

/** Prefers a voice for exactly that language, then one on this device, then any of its family. */
export function pickVoice<V extends { lang: string; localService: boolean; default: boolean }>(
  voices: readonly V[],
  lang: string,
): V | null {
  const family = lang.split('-')[0].toLowerCase()
  const same = (v: V) => v.lang.replace('_', '-').toLowerCase() === lang.toLowerCase()
  const sameFamily = (v: V) => v.lang.toLowerCase().startsWith(family)
  return (
    voices.find((v) => same(v) && v.default) ??
    voices.find((v) => same(v) && v.localService) ??
    voices.find(same) ??
    voices.find((v) => sameFamily(v) && v.localService) ??
    voices.find(sameFamily) ??
    null
  )
}

export function createBrowserSpeech(): SpeechEngine {
  const synth =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
      ? window.speechSynthesis
      : null
  // Chrome may garbage-collect an utterance that nothing references before its end event fires.
  let current: SpeechSynthesisUtterance | null = null
  // Chrome loads its voices in the background after the first request, which returns none: ask now,
  // so they are there when the person presses Listen.
  synth?.getVoices()

  return {
    supported: synth !== null,
    speak(text, { rate, lang }, handlers) {
      if (!synth) {
        handlers.onError('unsupported')
        return
      }
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.lang = lang
      utterance.rate = rate * NORMAL_RATE
      const voice = pickVoice(synth.getVoices(), lang)
      if (voice) utterance.voice = voice
      utterance.onstart = () => handlers.onStart()
      utterance.onend = () => {
        if (current === utterance) current = null
        handlers.onEnd()
      }
      utterance.onerror = (event) => {
        if (current === utterance) current = null
        handlers.onError(event.error)
      }
      current = utterance
      try {
        synth.speak(utterance)
      } catch {
        current = null
        handlers.onError('synthesis-failed')
      }
    },
    cancel() {
      current = null
      synth?.cancel()
    },
  }
}
