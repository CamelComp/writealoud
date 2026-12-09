import { createContext, useCallback, useContext, useEffect, useState } from 'react'

// The app has two looks, chosen in Settings → Appearance and saved in this browser:
// "steno" (default, a stenographer's notebook) and "classic" (the first draft, which followed the
// design mockup).
// The look is set as data-look on <html>; index.css swaps the colour tokens from it.

export type Look = 'steno' | 'classic'

const KEY = 'writealoud.look'

export function readLook(): Look {
  try {
    // ?look=steno (or classic) in the address wins, for demos and screenshots.
    const saved = new URLSearchParams(location.search).get('look') ?? localStorage.getItem(KEY)
    return saved === 'classic' ? 'classic' : 'steno'
  } catch {
    return 'steno'
  }
}

export function applyLook(look: Look) {
  document.documentElement.dataset.look = look
}

export function useLookState() {
  const [look, setLook] = useState<Look>(readLook)
  useEffect(() => applyLook(look), [look])
  const update = useCallback((next: Look) => {
    setLook(next)
    try {
      localStorage.setItem(KEY, next)
    } catch {
      // Private mode: the choice lasts until the page is closed.
    }
  }, [])
  return [look, update] as const
}

export const LookContext = createContext<Look>('steno')

export function useLook(): Look {
  return useContext(LookContext)
}
