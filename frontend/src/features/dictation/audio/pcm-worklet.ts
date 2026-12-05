// AudioWorklet that turns the microphone stream into PCM 16-bit, 16 kHz, mono chunks of 100 ms
// (docs/dictation-protocol.md §3). Runs on the audio thread, loaded by microphone.ts.

// Minimal declarations for the AudioWorkletGlobalScope, which is not in the DOM lib.
declare const sampleRate: number
declare function registerProcessor(name: string, processor: new () => AudioWorkletProcessor): void
declare class AudioWorkletProcessor {
  readonly port: MessagePort
}

const TARGET_RATE = 16000
const CHUNK_SAMPLES = TARGET_RATE / 10 // 100 ms

export interface PcmChunk {
  pcm: ArrayBuffer
  /** RMS of the chunk, 0 to 1, for the volume meter. */
  level: number
}

class Pcm16kProcessor extends AudioWorkletProcessor {
  // Downsampling by averaging each window of `ratio` input samples: a cheap low-pass filter,
  // enough for speech recognition.
  private readonly ratio = sampleRate / TARGET_RATE
  private window = 0
  private sum = 0
  private count = 0
  private out = new Int16Array(CHUNK_SAMPLES)
  private outLength = 0
  private sumSquares = 0

  process(inputs: Float32Array[][]): boolean {
    const channel = inputs[0]?.[0]
    if (!channel) return true
    for (const sample of channel) {
      this.sum += sample
      this.count += 1
      this.window += 1
      if (this.window < this.ratio) continue
      this.window -= this.ratio
      const value = Math.max(-1, Math.min(1, this.sum / this.count))
      this.sum = 0
      this.count = 0
      this.out[this.outLength++] = value < 0 ? value * 0x8000 : value * 0x7fff
      this.sumSquares += value * value
      if (this.outLength === CHUNK_SAMPLES) this.flush()
    }
    return true
  }

  private flush(): void {
    const chunk: PcmChunk = {
      pcm: this.out.buffer,
      level: Math.sqrt(this.sumSquares / CHUNK_SAMPLES),
    }
    this.port.postMessage(chunk, [chunk.pcm])
    this.out = new Int16Array(CHUNK_SAMPLES)
    this.outLength = 0
    this.sumSquares = 0
  }
}

registerProcessor('pcm-16k', Pcm16kProcessor)
