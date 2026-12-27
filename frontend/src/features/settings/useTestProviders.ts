import { createContext, useCallback, useState } from 'react'

// Choice of speech recognition and editing services, for the research team (and for anyone on a site
// without accounts, to try it out). Participants never see it and get the server's defaults, so
// everyone in a study has the same ones; a choice left in their browser is not sent (App.tsx).

const KEY = 'writealoud.testProviders'

export interface ProviderChoice {
  asr: string | null
  llm: string | null
}

export const DEFAULT_PROVIDERS: ProviderChoice = { asr: null, llm: null }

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

/** The choice of this browser, and how to change it. */
export const TestProvidersContext = createContext<ReturnType<typeof useTestProviders>>([
  DEFAULT_PROVIDERS,
  () => {},
])
