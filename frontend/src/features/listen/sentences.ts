import type { Language } from '../dictation/protocol'

// What the player reads, one unit at a time: the sentences of the version on screen, with where
// each one sits, so the screen can highlight the sentence being read.
//
// Reading sentence by sentence is also how the highlight works everywhere: many voices never
// report their position inside a text (no `boundary` events), but every voice reports when an
// utterance starts and ends. It also avoids Chrome cutting long utterances short.

/** One stretch of text to speak: a sentence, or part of a very long one. */
export interface ReadingUnit {
  /** The recording (segment) it belongs to. */
  segmentId: string
  /** The language it is written in, for the voice. */
  language: Language
  /** Paragraph index within that segment's text, as `paragraphsOf` splits it. */
  paragraph: number
  /** Character range within that paragraph. */
  start: number
  end: number
  text: string
}

/** Longer sentences are spoken in parts, cut at a comma or a space. */
export const MAX_UNIT_LENGTH = 240

/** The text's paragraphs: split on blank lines, empty ones dropped (what `Paragraphs` shows). */
export function paragraphsOf(text: string): string[] {
  return text.split(/\n{2,}/).filter((p) => p.trim())
}

interface Range {
  start: number
  end: number
}

const sentenceSegmenter =
  typeof Intl !== 'undefined' && 'Segmenter' in Intl
    ? new Intl.Segmenter('en', { granularity: 'sentence' })
    : null

/** Sentence ranges of a paragraph, without surrounding spaces. */
export function splitSentences(paragraph: string, useSegmenter = true): Range[] {
  const raw: Range[] = []
  if (useSegmenter && sentenceSegmenter) {
    for (const s of sentenceSegmenter.segment(paragraph)) {
      raw.push({ start: s.index, end: s.index + s.segment.length })
    }
  } else {
    // Fallback for browsers without Intl.Segmenter: end at . ! ? … plus closing quotes/brackets.
    for (const m of paragraph.matchAll(/[^.!?…]+(?:[.!?…]+["'”’)\]]*|$)|[.!?…]+/g)) {
      raw.push({ start: m.index, end: m.index + m[0].length })
    }
  }
  return raw.map((r) => trimRange(paragraph, r)).filter((r) => r.end > r.start)
}

function trimRange(text: string, { start, end }: Range): Range {
  while (start < end && /\s/.test(text[start])) start++
  while (end > start && /\s/.test(text[end - 1])) end--
  return { start, end }
}

/** Cuts a range longer than `max` at the last comma (or else space) that fits. */
export function chunkRange(text: string, range: Range, max = MAX_UNIT_LENGTH): Range[] {
  const parts: Range[] = []
  let { start } = range
  while (range.end - start > max) {
    const window = text.slice(start, start + max)
    const comma = Math.max(window.lastIndexOf(', '), window.lastIndexOf('; '))
    const space = window.lastIndexOf(' ')
    const cut = comma > max * 0.4 ? comma + 1 : space > 0 ? space : max
    parts.push(trimRange(text, { start, end: start + cut }))
    start += cut
  }
  parts.push(trimRange(text, { start, end: range.end }))
  return parts.filter((r) => r.end > r.start)
}

/** Every unit to read, in order, across the recordings' texts. */
export function readingUnits(
  texts: { id: string; text: string; language: Language }[],
): ReadingUnit[] {
  const units: ReadingUnit[] = []
  for (const { id, text, language } of texts) {
    paragraphsOf(text).forEach((paragraph, p) => {
      for (const sentence of splitSentences(paragraph)) {
        for (const r of chunkRange(paragraph, sentence)) {
          units.push({
            segmentId: id,
            language,
            paragraph: p,
            start: r.start,
            end: r.end,
            text: paragraph.slice(r.start, r.end),
          })
        }
      }
    })
  }
  return units
}
