import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useSilenceStop } from './useSilenceStop'

// Defaults from lib/config.ts: warn after 60 s without speech, stop 15 s later, speech at 0.02.

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

function render(initial: { recording: boolean; volume?: number; activity?: unknown }) {
  const onStop = vi.fn()
  const hook = renderHook(
    ({ recording, volume, activity }) => useSilenceStop({ recording, volume, activity, onStop }),
    { initialProps: { volume: 0, activity: '', ...initial } },
  )
  return { hook, onStop }
}

function wait(seconds: number) {
  act(() => vi.advanceTimersByTime(seconds * 1000))
}

describe('useSilenceStop', () => {
  it('warns after the silence limit, counts down, then stops', () => {
    const { hook, onStop } = render({ recording: true })
    wait(59)
    expect(hook.result.current.stopsInS).toBeNull()
    wait(1.25)
    expect(hook.result.current.stopsInS).toBe(15)
    wait(10)
    expect(hook.result.current.stopsInS).toBe(5)
    expect(onStop).not.toHaveBeenCalled()

    wait(5)
    expect(onStop).toHaveBeenCalledOnce()
    expect(hook.result.current.stoppedForSilence).toBe(true)
    expect(hook.result.current.stopsInS).toBeNull()
    wait(120)
    expect(onStop).toHaveBeenCalledOnce()
  })

  it('counts new transcript text as speech', () => {
    const { hook, onStop } = render({ recording: true })
    wait(50)
    hook.rerender({ recording: true, volume: 0, activity: 'more words' })
    wait(50)
    expect(hook.result.current.stopsInS).toBeNull()
    wait(30)
    expect(onStop).toHaveBeenCalledOnce()
  })

  it('counts a loud enough microphone as speech, not background noise', () => {
    const { hook, onStop } = render({ recording: true })
    wait(50)
    hook.rerender({ recording: true, volume: 0.01, activity: '' })
    wait(26)
    expect(onStop).toHaveBeenCalledOnce()

    const loud = render({ recording: true })
    wait(50)
    loud.hook.rerender({ recording: true, volume: 0.05, activity: '' })
    wait(26)
    expect(loud.onStop).not.toHaveBeenCalled()
  })

  it('restarts the count when the person keeps recording', () => {
    const { hook, onStop } = render({ recording: true })
    wait(65)
    expect(hook.result.current.stopsInS).not.toBeNull()
    act(() => hook.result.current.keepRecording())
    expect(hook.result.current.stopsInS).toBeNull()
    wait(70)
    expect(onStop).not.toHaveBeenCalled()
  })

  it('does nothing while not recording, and clears the notice on the next recording', () => {
    const { hook, onStop } = render({ recording: false })
    wait(300)
    expect(onStop).not.toHaveBeenCalled()

    hook.rerender({ recording: true, volume: 0, activity: '' })
    wait(80)
    expect(hook.result.current.stoppedForSilence).toBe(true)
    hook.rerender({ recording: false, volume: 0, activity: '' })
    hook.rerender({ recording: true, volume: 0, activity: '' })
    wait(1)
    expect(hook.result.current.stoppedForSilence).toBe(false)
  })
})
