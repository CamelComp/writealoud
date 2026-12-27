import { describe, expect, it } from 'vitest'
import { chunkRange, paragraphsOf, readingUnits, splitSentences } from './sentences'

const texts = (paragraph: string, ranges: { start: number; end: number }[]) =>
  ranges.map((r) => paragraph.slice(r.start, r.end))

describe('paragraphsOf', () => {
  it('splits on blank lines and drops empty paragraphs', () => {
    expect(paragraphsOf('One.\n\nTwo.\n\n\n  \n\nThree.')).toEqual(['One.', 'Two.', 'Three.'])
  })
  it('keeps single line breaks inside a paragraph', () => {
    expect(paragraphsOf('a\nb')).toEqual(['a\nb'])
  })
})

describe('splitSentences', () => {
  const paragraph = 'I went to the lab.  Was it open? Yes! It was “great.” The end'
  const expected = ['I went to the lab.', 'Was it open?', 'Yes!', 'It was “great.”', 'The end']

  it('uses Intl.Segmenter', () => {
    expect(texts(paragraph, splitSentences(paragraph))).toEqual(expected)
  })
  it('has a fallback without Intl.Segmenter', () => {
    expect(texts(paragraph, splitSentences(paragraph, false))).toEqual(expected)
  })
  it('returns nothing for blank text', () => {
    expect(splitSentences('   ')).toEqual([])
    expect(splitSentences('   ', false)).toEqual([])
  })
})

describe('chunkRange', () => {
  it('leaves short ranges alone', () => {
    expect(chunkRange('Short one.', { start: 0, end: 10 })).toEqual([{ start: 0, end: 10 }])
  })
  it('cuts long sentences at a comma, else at a space, without losing text', () => {
    const sentence = 'alpha beta gamma, delta epsilon zeta eta theta iota kappa'
    const parts = chunkRange(sentence, { start: 0, end: sentence.length }, 20)
    const pieces = texts(sentence, parts)
    expect(pieces[0]).toBe('alpha beta gamma,')
    expect(pieces.every((p) => p.length <= 20)).toBe(true)
    expect(pieces.join(' ')).toBe(sentence)
  })
  it('hard-cuts a word longer than the limit', () => {
    const word = 'x'.repeat(50)
    expect(chunkRange(word, { start: 0, end: 50 }, 20).map((r) => r.end - r.start)).toEqual([
      20, 20, 10,
    ])
  })
})

describe('readingUnits', () => {
  it('lists sentences in order with where they sit', () => {
    const units = readingUnits([
      { id: 's1', text: 'First one. Second one.\n\nNew paragraph.', language: 'en' },
      { id: 's2', text: '', language: 'en' },
      { id: 's3', text: 'Fin.', language: 'fr' },
    ])
    expect(units).toEqual([
      { segmentId: 's1', language: 'en', paragraph: 0, start: 0, end: 10, text: 'First one.' },
      { segmentId: 's1', language: 'en', paragraph: 0, start: 11, end: 22, text: 'Second one.' },
      { segmentId: 's1', language: 'en', paragraph: 1, start: 0, end: 14, text: 'New paragraph.' },
      { segmentId: 's3', language: 'fr', paragraph: 0, start: 0, end: 4, text: 'Fin.' },
    ])
  })
})
