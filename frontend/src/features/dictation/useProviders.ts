import { useEffect, useState } from 'react'
import { API_URL } from '../../lib/config'

export interface Provider {
  id: string
  label: string
  model: string
  enabled: boolean
  /** Why it is switched off. */
  reason: string | null
}

export interface Providers {
  /** Used when the client does not choose; what participants always get. */
  default: string | null
  providers: Provider[]
}

/** The speech recognition (`asr`) or text editing (`llm`) services the backend offers. */
export function useProviders(kind: 'asr' | 'llm'): Providers | null {
  const [data, setData] = useState<Providers | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    fetch(`${API_URL}/${kind}/providers`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        setData((await res.json()) as Providers)
      })
      // Without the list, the selector stays hidden and the server's default is used.
      .catch(() => undefined)
    return () => controller.abort()
  }, [kind])

  return data
}
