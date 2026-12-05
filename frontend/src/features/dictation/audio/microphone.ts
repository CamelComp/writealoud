import type { PcmChunk } from './pcm-worklet'
import workletUrl from './pcm-worklet.ts?worker&url'

export type StopMicrophone = () => Promise<void>

/**
 * Asks for the microphone and streams it as PCM 16 kHz chunks of 100 ms.
 * Must be called from a user gesture (click), or Safari keeps the audio context suspended.
 * Rejects with a DOMException named NotAllowedError when permission is denied.
 */
export async function startMicrophone(onChunk: (chunk: PcmChunk) => void): Promise<StopMicrophone> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      channelCount: 1,
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  })
  // Native sample rate: forcing 16 kHz here fails on some browsers; the worklet downsamples.
  const context = new AudioContext()
  try {
    await context.audioWorklet.addModule(workletUrl)
    await context.resume()
  } catch (error) {
    stream.getTracks().forEach((track) => track.stop())
    await context.close()
    throw error
  }
  const source = context.createMediaStreamSource(stream)
  // No outputs: the node is a sink, so it runs without being connected to the speakers.
  const node = new AudioWorkletNode(context, 'pcm-16k', { numberOfInputs: 1, numberOfOutputs: 0 })
  node.port.onmessage = (event: MessageEvent<PcmChunk>) => onChunk(event.data)
  source.connect(node)

  return async () => {
    node.port.onmessage = null
    source.disconnect()
    stream.getTracks().forEach((track) => track.stop())
    await context.close()
  }
}
