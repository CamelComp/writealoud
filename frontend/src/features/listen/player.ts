import type { SpeechEngine } from './speech'

// The read-aloud player: speaks a list of units one after the other and keeps track of which
// one is being read. It does not depend on React or on the browser, so it is tested with a fake
// engine.
//
// Pause and speed changes cancel the current sentence and start it again from its beginning
// (with the new speed). The browser's own pause/resume is not used: it does nothing or stops for
// good on some systems (Chrome on Android, some Linux voices), and the voice cannot change speed
// mid-sentence anyway.
//
// After a cancel, the next sentence starts a moment later: some browsers drop an utterance queued
// in the same instant as a cancel.

/** One text to speak and the BCP 47 tag of its language. */
export interface Utterance {
  text: string
  lang: string
}

export type PlayerStatus = 'stopped' | 'playing' | 'paused'

export interface PlayerState {
  status: PlayerStatus
  /** The unit being read (or paused on); -1 when stopped. */
  index: number
  /** The last reading stopped because the voice failed. */
  failed: boolean
}

export const STOPPED: PlayerState = { status: 'stopped', index: -1, failed: false }

/** A voice that has not started after this long is treated as failed. */
export const START_TIMEOUT_MS = 8000
/** Pause between a cancel and the next utterance. */
export const RESTART_DELAY_MS = 60

interface Timers {
  setTimeout: (fn: () => void, ms: number) => unknown
  clearTimeout: (id: unknown) => void
}

const browserTimers: Timers = {
  setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimeout: (id) => globalThis.clearTimeout(id as ReturnType<typeof setTimeout>),
}

export class ReadAloudPlayer {
  private units: Utterance[] = []
  private state: PlayerState = STOPPED
  private rate = 1
  /** Increases with every utterance, so events of a cancelled one are ignored. */
  private token = 0
  private watchdog: unknown = null
  private readonly engine: SpeechEngine
  private readonly onChange: (state: PlayerState) => void
  private readonly timers: Timers

  constructor(
    engine: SpeechEngine,
    onChange: (state: PlayerState) => void,
    { timers = browserTimers }: { timers?: Timers } = {},
  ) {
    this.engine = engine
    this.onChange = onChange
    this.timers = timers
  }

  get current(): PlayerState {
    return this.state
  }

  play(units: Utterance[], rate: number, from = 0) {
    if (units.length === 0 || from >= units.length) return this.stop()
    this.units = units
    this.rate = rate
    this.set({ status: 'playing', index: Math.max(0, from), failed: false })
    this.restart()
  }

  pause() {
    if (this.state.status !== 'playing') return
    this.silence()
    this.set({ ...this.state, status: 'paused' })
  }

  resume() {
    if (this.state.status !== 'paused') return
    this.set({ ...this.state, status: 'playing' })
    this.restart()
  }

  stop() {
    if (this.state.status === 'stopped') return
    this.silence()
    this.set(STOPPED)
  }

  /** New speed; the sentence being read starts again at it. */
  setRate(rate: number) {
    this.rate = rate
    if (this.state.status === 'playing') this.restart()
  }

  /** Forgets a past failure (the message was dismissed). */
  clearFailure() {
    if (this.state.failed) this.set({ ...this.state, failed: false })
  }

  /** Cancels what is being spoken, then speaks the current unit from its beginning. */
  private restart() {
    this.silence()
    const token = this.token
    this.watchdog = this.timers.setTimeout(() => {
      if (token === this.token && this.state.status === 'playing') this.speakCurrent()
    }, RESTART_DELAY_MS)
  }

  private speakCurrent() {
    this.clearWatchdog()
    const token = ++this.token
    const mine = () => token === this.token && this.state.status === 'playing'
    this.watchdog = this.timers.setTimeout(() => {
      if (mine()) this.fail()
    }, START_TIMEOUT_MS)
    const { text, lang } = this.units[this.state.index]
    this.engine.speak(
      text,
      { rate: this.rate, lang },
      {
        onStart: () => {
          if (mine()) this.clearWatchdog()
        },
        onEnd: () => {
          if (!mine()) return
          this.clearWatchdog()
          const next = this.state.index + 1
          if (next >= this.units.length) {
            this.token++
            this.set(STOPPED)
          } else {
            this.set({ ...this.state, index: next })
            this.speakCurrent()
          }
        },
        onError: (error) => {
          if (!mine() || error === 'interrupted' || error === 'canceled') return
          this.fail()
        },
      },
    )
  }

  private fail() {
    this.silence()
    this.set({ ...STOPPED, failed: true })
  }

  /** Cancels whatever is being spoken; its late events are ignored. */
  private silence() {
    this.token++
    this.clearWatchdog()
    this.engine.cancel()
  }

  private clearWatchdog() {
    if (this.watchdog !== null) this.timers.clearTimeout(this.watchdog)
    this.watchdog = null
  }

  private set(state: PlayerState) {
    const { status, index, failed } = this.state
    if (state.status === status && state.index === index && state.failed === failed) return
    this.state = state
    this.onChange(state)
  }
}
