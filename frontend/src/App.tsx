import { useState } from 'react'
import { LocaleContext, useLocaleState, useT, type Locale } from './app/i18n'
import { useHashRoute, type Route } from './app/useHashRoute'
import { AuthProvider } from './features/auth/AuthProvider'
import { AuthScreen } from './features/auth/AuthScreen'
import { useAuth } from './features/auth/useAuth'
import { SettingsScreen } from './features/settings/SettingsScreen'
import { useTestProviders } from './features/settings/useTestProviders'
import { WriteScreen } from './features/write/WriteScreen'
import { AppHeader } from './shared/AppHeader'

export default function App() {
  const [locale, setLocale] = useLocaleState()
  return (
    <LocaleContext value={locale}>
      <AuthProvider>
        <Shell locale={locale} onLocaleChange={setLocale} />
      </AuthProvider>
    </LocaleContext>
  )
}

function Shell({
  locale,
  onLocaleChange,
}: {
  locale: Locale
  onLocaleChange: (locale: Locale) => void
}) {
  const auth = useAuth()
  const asked = useHashRoute()
  // Without sign-in on this site, its addresses lead to the writing screen.
  const route = auth.status === 'off' && asked !== 'settings' ? 'write' : asked
  const [providers, setProviders] = useTestProviders()
  const [hasText, setHasText] = useState(false)

  return (
    <div className="flex h-dvh flex-col">
      <SkipLink route={route} />
      <AppHeader route={route} hasText={hasText} />
      {/* The writing screen stays mounted so a recording survives a look at Settings, and a
          guest's text survives signing in. A new workspace starts it afresh. */}
      <div className={route === 'write' ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}>
        <WriteScreen key={auth.workspace} providers={providers} onHasText={setHasText} />
      </div>
      {route !== 'write' && (
        <div className="min-h-0 flex-1 overflow-y-auto">
          {route === 'settings' ? (
            <SettingsScreen
              choice={providers}
              onChange={setProviders}
              locale={locale}
              onLocaleChange={onLocaleChange}
            />
          ) : (
            <AuthScreen key={route} mode={route} />
          )}
        </div>
      )}
    </div>
  )
}

function SkipLink({ route }: { route: Route }) {
  const t = useT()
  return (
    <a
      href={route === 'write' ? '#write-main' : '#main'}
      className="sr-only z-10 rounded-lg bg-surface px-4 py-2 focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
    >
      {t.skipToContent}
    </a>
  )
}
