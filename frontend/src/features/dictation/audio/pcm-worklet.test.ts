import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { PcmChunk } from './pcm-worklet'

// The worklet runs in an AudioWorkletGlobalScope: give it the globals it expects, at 48 kHz.
interface Processor {
  port: { postMessage: (chunk: PcmChunk, transfer: ArrayBuffer[]) => void }
  process(inputs: Float32Array[][]): boolean
}
let Processor: new () => Processor

const scope = globalThis as Record<string, unknown>

beforeAll(async () => {
  // Assigned by hand, not with vi.stubGlobal: the config unstubs globals after each test, and
  // instances read `sampleRate` when they are created.
  scope.sampleRate = 48000
  scope.AudioWorkletProcessor = class {
    port = { postMessage: vi.fn() }
  }
  scope.registerProcessor = (name: string, processor: new () => Processor) => {
    expect(name).toBe('pcm-16k')
    Processor = processor
  }
  await import('./pcm-worklet')
})

afterAll(() => {
  delete scope.sampleRate
  delete scope.AudioWorkletProcessor
  delete scope.registerProcessor
})

function feed(processor: Processor, samples: number, value: (i: number) => number) {
  // Browsers call process() with 128-sample blocks.
  for (let start = 0; start < samples; start += 128) {
    const block = Float32Array.from({ length: Math.min(128, samples - start) }, (_, i) =>
      value(start + i),
    )
    expect(processor.process([[block]])).toBe(true)
  }
}

function chunks(processor: Processor): PcmChunk[] {
  return vi.mocked(processor.port.postMessage).mock.calls.map(([chunk]) => chunk)
}

describe('pcm-16k worklet', () => {
  it('emits 100 ms chunks of 16 kHz int16 samples', () => {
    const processor = new Processor()
    feed(processor, 48000, () => 0.5) // one second at 48 kHz
    const out = chunks(processor)
    expect(out).toHaveLength(10)
    for (const chunk of out) {
      expect(chunk.pcm.byteLength).toBe(3200) // 1600 samples × 2 bytes
      const samples = new Int16Array(chunk.pcm)
      expect(samples.every((s) => s === Math.trunc(0.5 * 0x7fff))).toBe(true)
      expect(chunk.level).toBeCloseTo(0.5)
    }
  })

  it('holds a partial chunk until it is full', () => {
    const processor = new Processor()
    feed(processor, 4800 - 3, () => 0.1)
    expect(chunks(processor)).toHaveLength(0)
    feed(processor, 3, () => 0.1)
    expect(chunks(processor)).toHaveLength(1)
  })

  it('averages each window and clamps to the int16 range', () => {
    const processor = new Processor()
    // Windows of 3 input samples: [2, 2, 2] clamps to 1, [-1, -1, -4] clamps to -1.
    feed(processor, 4800, (i) => (Math.floor(i / 3) % 2 === 0 ? 2 : i % 3 === 2 ? -4 : -1))
    const samples = new Int16Array(chunks(processor)[0].pcm)
    expect(samples[0]).toBe(0x7fff)
    expect(samples[1]).toBe(-0x8000)
    expect(chunks(processor)[0].level).toBeCloseTo(1)
  })

  it('reports silence as level 0', () => {
    const processor = new Processor()
    feed(processor, 4800, () => 0)
    expect(chunks(processor)[0].level).toBe(0)
  })

  it('ignores blocks with no input channel', () => {
    const processor = new Processor()
    expect(processor.process([])).toBe(true)
    expect(processor.process([[]])).toBe(true)
    expect(chunks(processor)).toHaveLength(0)
  })
})
