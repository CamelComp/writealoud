import { useCallback, useState } from 'react'

// Test-only choice of speech recognition and editing services (tasks 21, 25). Participants never see
// it: with nothing chosen, the server's defaults are used, so everyone in a study gets the same ones.

const KEY = 'writealoud.testProviders'

export interface ProviderChoice {
  asr: string | null
  llm: string | null
}

function read(): ProviderChoice {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<ProviderChoice>
    return { asr: saved.asr ?? null, llm: saved.llm ?? null }
  } catch {
    return { asr: null, llm: null }
  }
}

export function useTestProviders() {
  const [choice, setChoice] = useState<ProviderChoice>(read)
  const update = useCallback((patch: Partial<ProviderChoice>) => {
    setChoice((current) => {
      const next = { ...current, ...patch }
      localStorage.setItem(KEY, JSON.stringify(next))
      return next
    })
  }, [])
  return [choice, update] as const
}
