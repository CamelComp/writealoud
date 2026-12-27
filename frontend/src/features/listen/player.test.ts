import { beforeEach, describe, expect, it } from 'vitest'
import { ReadAloudPlayer, RESTART_DELAY_MS, START_TIMEOUT_MS, type PlayerState } from './player'
import type { SpeakHandlers, SpeechEngine } from './speech'

/** A speech engine that only records calls; the test plays the voice's events. */
class FakeEngine implements SpeechEngine {
  supported = true
  spoken: { text: string; rate: number; lang: string; handlers: SpeakHandlers }[] = []
  cancels = 0
  speak(text: string, { rate, lang }: { rate: number; lang: string }, handlers: SpeakHandlers) {
    this.spoken.push({ text, rate, lang, handlers })
  }
  cancel() {
    this.cancels++
    // Like browsers, a cancelled utterance reports an error later.
    const last = this.spoken.at(-1)
    if (last) queueMicrotask(() => last.handlers.onError('interrupted'))
  }
  get last() {
    return this.spoken.at(-1)!
  }
}

/** Manual clock for the player's timers. */
class FakeTimers {
  now = 0
  private next = 1
  private pending = new Map<number, { at: number; fn: () => void }>()
  setTimeout = (fn: () => void, ms: number) => {
    const id = this.next++
    this.pending.set(id, { at: this.now + ms, fn })
    return id
  }
  clearTimeout = (id: unknown) => {
    this.pending.delete(id as number)
  }
  advance(ms: number) {
    this.now += ms
    for (const [id, timer] of [...this.pending].sort((a, b) => a[1].at - b[1].at)) {
      if (timer.at <= this.now && this.pending.has(id)) {
        this.pending.delete(id)
        timer.fn()
      }
    }
  }
}

const UNITS = [
  { text: 'One.', lang: 'en-US' },
  { text: 'Two.', lang: 'fr-CA' },
  { text: 'Three.', lang: 'en-US' },
]

describe('ReadAloudPlayer', () => {
  let engine: FakeEngine
  let timers: FakeTimers
  let states: PlayerState[]
  let player: ReadAloudPlayer

  beforeEach(() => {
    engine = new FakeEngine()
    timers = new FakeTimers()
    states = []
    player = new ReadAloudPlayer(engine, (s) => states.push(s), { timers })
  })

  const start = () => {
    player.play(UNITS, 1)
    timers.advance(RESTART_DELAY_MS)
  }

  it('reads every unit in order, then stops', () => {
    start()
    expect(engine.last.text).toBe('One.')
    expect(engine.last.lang).toBe('en-US')
    expect(player.current).toEqual({ status: 'playing', index: 0, failed: false })
    engine.last.handlers.onStart()
    engine.last.handlers.onEnd()
    expect(engine.last.text).toBe('Two.')
    expect(player.current.index).toBe(1)
    engine.last.handlers.onEnd()
    engine.last.handlers.onEnd()
    expect(engine.spoken.map(({ text, lang }) => ({ text, lang }))).toEqual(UNITS)
    expect(player.current).toEqual({ status: 'stopped', index: -1, failed: false })
  })

  it('pauses and resumes from the start of the same sentence', () => {
    start()
    engine.last.handlers.onEnd()
    player.pause()
    expect(player.current).toEqual({ status: 'paused', index: 1, failed: false })
    expect(engine.cancels).toBeGreaterThan(0)
    // Events of the cancelled sentence change nothing.
    engine.last.handlers.onEnd()
    expect(player.current.index).toBe(1)
    player.resume()
    timers.advance(RESTART_DELAY_MS)
    expect(player.current.status).toBe('playing')
    expect(engine.last.text).toBe('Two.')
  })

  it('stops at once and ignores late events', async () => {
    start()
    const first = engine.last
    player.stop()
    expect(player.current.status).toBe('stopped')
    first.handlers.onEnd()
    await Promise.resolve()
    expect(engine.spoken).toHaveLength(1)
    expect(player.current).toEqual({ status: 'stopped', index: -1, failed: false })
  })

  it('restarts the current sentence at a new speed', () => {
    start()
    player.setRate(1.5)
    timers.advance(RESTART_DELAY_MS)
    expect(engine.spoken).toHaveLength(2)
    expect(engine.last).toMatchObject({ text: 'One.', rate: 1.5 })
    engine.last.handlers.onEnd()
    expect(engine.last).toMatchObject({ text: 'Two.', rate: 1.5 })
  })

  it('a speed change while paused waits for resume', () => {
    start()
    player.pause()
    player.setRate(0.75)
    timers.advance(RESTART_DELAY_MS)
    expect(engine.spoken).toHaveLength(1)
    player.resume()
    timers.advance(RESTART_DELAY_MS)
    expect(engine.last).toMatchObject({ text: 'One.', rate: 0.75 })
  })

  it('reports a failure of the voice and stops', () => {
    start()
    engine.last.handlers.onError('synthesis-failed')
    expect(player.current).toEqual({ status: 'stopped', index: -1, failed: true })
    player.clearFailure()
    expect(player.current.failed).toBe(false)
  })

  it('does not treat its own cancel as a failure', async () => {
    start()
    player.pause()
    await Promise.resolve()
    expect(player.current.failed).toBe(false)
  })

  it('fails when the voice never starts', () => {
    start()
    timers.advance(START_TIMEOUT_MS - 1)
    expect(player.current.status).toBe('playing')
    timers.advance(1)
    expect(player.current).toEqual({ status: 'stopped', index: -1, failed: true })
  })

  it('a voice that started is not timed out', () => {
    start()
    engine.last.handlers.onStart()
    timers.advance(START_TIMEOUT_MS * 3)
    expect(player.current.status).toBe('playing')
  })

  it('does nothing with no text', () => {
    player.play([], 1)
    expect(player.current.status).toBe('stopped')
    expect(states).toEqual([])
  })

  it('a new play replaces the current reading', () => {
    start()
    player.play([{ text: 'Other.', lang: 'en-US' }], 1)
    timers.advance(RESTART_DELAY_MS)
    expect(engine.last.text).toBe('Other.')
    engine.spoken[0].handlers.onEnd()
    expect(player.current).toEqual({ status: 'playing', index: 0, failed: false })
  })
})
