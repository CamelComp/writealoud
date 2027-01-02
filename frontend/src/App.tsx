import { useCallback, useEffect, useState } from 'react'
import { LocaleContext, useLocaleState, useT, type Locale } from './app/i18n'
import { goTo, showDocumentInAddress, useHashRoute, type Route } from './app/useHashRoute'
import { AuthProvider } from './features/auth/AuthProvider'
import { AuthScreen } from './features/auth/AuthScreen'
import { useAuth, type Auth } from './features/auth/useAuth'
import { DocumentsScreen, type Block } from './features/documents/DocumentsScreen'
import {
  DEFAULT_PROVIDERS,
  TestProvidersContext,
  useTestProviders,
} from './features/settings/useTestProviders'
import { AccessProvider } from './features/staff/AccessProvider'
import { useAccess } from './features/staff/access'
import { pendingInvite } from './features/staff/pendingInvite'
import { InviteGate, StaffGate } from './features/staff/StaffGate'
import { useStaffHome } from './features/staff/useStaffHome'
import { WriteScreen } from './features/write/WriteScreen'
import { AppHeader } from './shared/AppHeader'

export default function App() {
  const [locale, setLocale] = useLocaleState()
  return (
    <LocaleContext value={locale}>
      <AuthProvider>
        <AccessProvider>
          <Shell locale={locale} onLocaleChange={setLocale} />
        </AccessProvider>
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
  const location = useHashRoute()
  const staffHome = useStaffHome()
  const route = routeFor(location.route, auth, staffHome)
  const named = auth.status === 'off' ? null : location.documentId
  const testProviders = useTestProviders()
  // A choice saved in this browser counts only where it can be seen and changed, in the profile panel
  // of a site without accounts. One the team left from before is not sent.
  const { own } = useAccess()
  const canChoose = !own.role && own.can('choose_providers')
  const [block, setBlock] = useState<Block | null>(null)

  // The document on the writing screen. The screen is remade (new key) only to show another one: a
  // new document that gets its id keeps it, and so does an address without a document.
  const [screen, setScreen] = useState({ key: 0, documentId: named })
  const show = useCallback((documentId: string | null) => {
    setScreen((now) => ({ key: now.key + 1, documentId }))
    setBlock(null)
  }, [])

  const [seen, setSeen] = useState(location)
  if (seen !== location) {
    setSeen(location)
    // Never leave behind a recording or text that is not saved.
    if (named && named !== screen.documentId && !block) show(named)
  }
  const [workspace, setWorkspace] = useState(auth.workspace)
  if (workspace !== auth.workspace) {
    setWorkspace(auth.workspace)
    show(null)
  }

  useEffect(() => {
    if (route !== 'write') return
    // On the home page too, once there is a document.
    if (location.documentId !== screen.documentId) showDocumentInAddress(screen.documentId)
  }, [route, location, screen.documentId])

  // Signing in on the way to an invitation leads back to it, not to the writing screen.
  const signedIn = auth.status === 'signedIn'
  useEffect(() => {
    if (signedIn && pendingInvite() && !window.location.hash.includes('new-password'))
      goTo('invite')
  }, [signedIn])

  const onDocumentCreated = useCallback(
    (documentId: string) => setScreen((now) => ({ ...now, documentId })),
    [],
  )
  const onNew = useCallback(() => {
    show(null)
    goTo('write')
  }, [show])
  const onDeleted = (id: string) => {
    if (id === screen.documentId) show(null)
  }

  return (
    <TestProvidersContext value={testProviders}>
      <div className="flex h-dvh flex-col">
        <SkipLink route={route} />
        <AppHeader
          route={route}
          staffPath={location.staffPath ?? ''}
          unsaved={block !== null}
          recording={block === 'recording'}
          locale={locale}
          onLocaleChange={onLocaleChange}
        />
        {/* The writing screen stays mounted so a recording survives a look at another page, and a
          guest's text survives signing in. */}
        <div className={route === 'write' ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}>
          <WriteScreen
            key={screen.key}
            providers={canChoose ? testProviders[0] : DEFAULT_PROVIDERS}
            documentId={screen.documentId}
            onDocumentCreated={onDocumentCreated}
            onBlock={setBlock}
            onNew={onNew}
          />
        </div>
        {route !== 'write' && (
          <div className="min-h-0 flex-1 overflow-y-auto">
            {route === 'documents' ? (
              <DocumentsScreen
                openId={screen.documentId}
                block={block}
                onNew={onNew}
                onDeleted={onDeleted}
              />
            ) : route === 'staff' ? (
              <StaffGate path={location.staffPath ?? ''} />
            ) : route === 'invite' ? (
              <InviteGate />
            ) : (
              <AuthScreen key={route} mode={route} />
            )}
          </div>
        )}
      </div>
    </TestProvidersContext>
  )
}

/** Without sign-in on this site its addresses lead to the writing screen; documents need it.
    The team's own view is the staff area alone: writing is in the view of a user. */
function routeFor(
  asked: Route,
  { status, restoring }: Auth,
  staffHome: boolean,
): Exclude<Route, 'home'> {
  if (status === 'off') return 'write'
  if (staffHome && (asked === 'home' || asked === 'write' || asked === 'documents')) return 'staff'
  if (asked === 'home') return 'write'
  if (asked === 'documents' && status === 'guest') return restoring ? 'write' : 'sign-in'
  return asked
}

function SkipLink({ route }: { route: Route }) {
  const t = useT()
  return (
    <a
      href={route === 'write' ? '#write-main' : '#main'}
      onClick={(event) => {
        // Move the focus without touching the address, which holds the route.
        const target = document.getElementById(route === 'write' ? 'write-main' : 'main')
        if (!target) return
        event.preventDefault()
        target.tabIndex = -1
        target.focus()
      }}
      className="sr-only z-10 rounded-lg bg-surface px-4 py-2 focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
    >
      {t.skipToContent}
    </a>
  )
}
