import { describe, expect, it } from 'vitest'
import { en } from '../../app/i18n/en'
import { liveNote, type LiveText } from './liveText'

const base: LiveText = {
  status: 'recording',
  finals: [],
  partial: '',
  language: null,
  edited: '',
  editedThrough: -1,
}

describe('liveNote', () => {
  it('says the screen is getting ready while connecting', () => {
    expect(liveNote({ ...base, status: 'connecting' }, en)).toBe(en.panes.gettingReady)
  })

  it('says the text is being finished after stop', () => {
    expect(liveNote({ ...base, status: 'finishing', partial: 'x' }, en)).toBe(en.panes.finishing)
  })

  it('says it is listening when everything said is already edited', () => {
    expect(liveNote(base, en)).toBe(en.panes.listening)
    expect(liveNote({ ...base, finals: ['a', 'b'], editedThrough: 1 }, en)).toBe(en.panes.listening)
  })

  it('flags text not edited yet: a newer final or the partial', () => {
    expect(liveNote({ ...base, finals: ['a', 'b'], editedThrough: 0 }, en)).toBe(
      en.panes.listeningPending,
    )
    expect(liveNote({ ...base, partial: 'hello' }, en)).toBe(en.panes.listeningPending)
  })
})
