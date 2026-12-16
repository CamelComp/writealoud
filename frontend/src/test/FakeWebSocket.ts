// A WebSocket stand-in for unit tests: records what the client sends and lets the test play
// the server's side of docs/dictation-protocol.md.

import type { ServerMessage } from '../features/dictation/protocol'

export class FakeWebSocket {
  static readonly CONNECTING = 0
  static readonly OPEN = 1
  static readonly CLOSING = 2
  static readonly CLOSED = 3
  /** Every socket created, newest last. */
  static instances: FakeWebSocket[] = []

  readonly url: string
  readyState = FakeWebSocket.CONNECTING
  binaryType: BinaryType = 'blob'
  /** Text frames parsed as JSON, and binary frames as they were sent. */
  sent: (Record<string, unknown> | ArrayBuffer)[] = []
  onopen: ((event: Event) => void) | null = null
  onmessage: ((event: MessageEvent<string>) => void) | null = null
  onclose: ((event: CloseEvent) => void) | null = null

  constructor(url: string) {
    this.url = url
    FakeWebSocket.instances.push(this)
  }

  static latest(): FakeWebSocket {
    const socket = FakeWebSocket.instances.at(-1)
    if (!socket) throw new Error('no WebSocket was opened')
    return socket
  }

  send(data: string | ArrayBuffer) {
    if (this.readyState !== FakeWebSocket.OPEN) throw new Error('send on a socket that is not open')
    this.sent.push(typeof data === 'string' ? (JSON.parse(data) as Record<string, unknown>) : data)
  }

  close() {
    if (this.readyState === FakeWebSocket.CLOSED) return
    this.readyState = FakeWebSocket.CLOSED
    this.onclose?.(new CloseEvent('close'))
  }

  // Server side.

  open() {
    this.readyState = FakeWebSocket.OPEN
    this.onopen?.(new Event('open'))
  }

  receive(message: ServerMessage) {
    this.onmessage?.(new MessageEvent('message', { data: JSON.stringify(message) }))
  }

  /** Text messages the client sent, by type. */
  messages(type?: string): Record<string, unknown>[] {
    return this.sent.filter(
      (m): m is Record<string, unknown> =>
        !(m instanceof ArrayBuffer) && (type === undefined || m.type === type),
    )
  }

  audio(): ArrayBuffer[] {
    return this.sent.filter((m): m is ArrayBuffer => m instanceof ArrayBuffer)
  }
}
