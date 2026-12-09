import { useT } from '../app/i18n'

export function AppFooter() {
  const t = useT()
  return (
    <footer className="mx-auto flex w-full max-w-7xl flex-wrap justify-between gap-x-6 gap-y-1 px-4 py-4 text-sm text-ink-3 sm:px-6">
      <p>
        WriteAloud v{__APP_VERSION__} · {t.footer.tagline}
      </p>
      <p>{t.footer.motto}</p>
    </footer>
  )
}
