/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string
  readonly VITE_SILENCE_WARN_S?: string
  readonly VITE_SILENCE_GRACE_S?: string
  readonly VITE_SILENCE_VOLUME?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
declare const __APP_VERSION__: string
