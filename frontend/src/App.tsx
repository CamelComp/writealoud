import { LocaleContext, useLocaleState, useT } from './app/i18n'
import { useHashRoute, type Route } from './app/useHashRoute'
import { HelpScreen } from './features/help/HelpScreen'
import { SettingsScreen } from './features/settings/SettingsScreen'
import { useTestProviders } from './features/settings/useTestProviders'
import { WriteScreen } from './features/write/WriteScreen'
import { AppHeader } from './shared/AppHeader'

export default function App() {
  const route = useHashRoute()
  const [providers, setProviders] = useTestProviders()
  const [locale, setLocale] = useLocaleState()

  return (
    <LocaleContext value={locale}>
      <div className="flex h-dvh flex-col">
        <SkipLink route={route} />
        <AppHeader route={route} />
        {/* The writing screen stays mounted so a recording survives a look at Help. */}
        <div className={route === 'write' ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}>
          <WriteScreen providers={providers} />
        </div>
        {route !== 'write' && (
          <div className="min-h-0 flex-1 overflow-y-auto">
            {route === 'settings' && (
              <SettingsScreen
                choice={providers}
                onChange={setProviders}
                locale={locale}
                onLocaleChange={setLocale}
              />
            )}
            {route === 'help' && <HelpScreen />}
          </div>
        )}
      </div>
    </LocaleContext>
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
