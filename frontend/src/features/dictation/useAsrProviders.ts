import { useEffect, useState } from 'react'
import { API_URL } from '../../lib/config'

export interface AsrProvider {
  id: string
  label: string
  model: string
  enabled: boolean
  /** Why it is switched off. */
  reason: string | null
}

export interface AsrProviders {
  /** Used when the client does not choose; what participants always get. */
  default: string | null
  providers: AsrProvider[]
}

/** The speech recognition services the backend offers (`GET /asr/providers`). */
export function useAsrProviders(): AsrProviders | null {
  const [data, setData] = useState<AsrProviders | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    fetch(`${API_URL}/asr/providers`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        setData((await res.json()) as AsrProviders)
      })
      // Without the list, the selector stays hidden and the server's default is used.
      .catch(() => undefined)
    return () => controller.abort()
  }, [])

  return data
}
