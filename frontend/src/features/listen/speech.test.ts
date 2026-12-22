import { describe, expect, it } from 'vitest'
import { createBrowserSpeech, pickVoice } from './speech'

const voice = (lang: string, localService = false, isDefault = false) => ({
  lang,
  localService,
  default: isDefault,
})

describe('pickVoice', () => {
  it('prefers the exact language, then a local voice of the same family', () => {
    const us = voice('en-US')
    expect(pickVoice([voice('fr-FR', true, true), voice('en-GB'), us], 'en-US')).toBe(us)
    const gbLocal = voice('en-GB', true)
    expect(pickVoice([voice('en-AU'), gbLocal], 'en-US')).toBe(gbLocal)
    expect(pickVoice([voice('en_US')], 'en-US')?.lang).toBe('en_US')
  })
  it('returns null when no voice speaks the language', () => {
    expect(pickVoice([voice('fr-FR')], 'en-US')).toBeNull()
    expect(pickVoice([], 'en-US')).toBeNull()
  })
})

describe('createBrowserSpeech', () => {
  it('is unsupported without the Web Speech API, and says so when asked to speak', () => {
    const engine = createBrowserSpeech()
    expect(engine.supported).toBe(false)
    let error = ''
    engine.speak(
      'Hi.',
      { rate: 1, lang: 'en-US' },
      {
        onStart: () => {},
        onEnd: () => {},
        onError: (e) => (error = e),
      },
    )
    expect(error).toBe('unsupported')
    expect(() => engine.cancel()).not.toThrow()
  })
})
