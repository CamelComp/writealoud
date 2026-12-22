import type { ReactNode } from 'react'
import type { AuthProblem } from '../../features/auth/useAuth'
import type { ErrorCode } from '../../features/dictation/protocol'

// English, the default. fr.tsx and pt.tsx follow this shape: TypeScript flags a missing text.
// Texts with markup or numbers in them are functions.

/** Problems the writing screen reports: the server's error codes and the browser's own. */
export type DictationError =
  ErrorCode | 'mic_blocked' | 'mic_missing' | 'mic_failed' | 'connection_lost'

export const en = {
  skipToContent: 'Skip to content',

  header: {
    home: 'WriteAloud, go to Write',
    nav: 'Main',
    write: 'Write',
    settings: 'Settings',
    profile: 'Profile',
  },

  profile: {
    title: 'Profile',
    close: 'Close',
    signedOut: 'You are not signed in.',
    soon: 'Accounts are coming soon. Until then, your text stays in this browser.',
    signIn: 'Sign in',
    createAccount: 'Create account',
    documents: 'My documents',
    guest:
      'You can use WriteAloud without an account. Nothing is saved: copy or download your text before you leave.',
    signedInAs: 'Signed in as',
    signOut: 'Sign out',
    signOutConfirm: 'Sign out? The text on screen will be cleared.',
    documentsSoon: 'Saved documents are coming soon.',
    version: (version: string) => `WriteAloud v${version}`,
  },

  auth: {
    email: 'Email',
    password: 'Password',
    newPassword: 'New password',
    passwordHint: 'At least 8 characters.',
    wait: 'One moment…',
    forgot: 'Forgot your password?',
    noAccount: 'No account yet?',
    haveAccount: 'Already have an account?',
    backToSignIn: 'Back to sign in',
    askNewLink: 'Ask for a new link',
    continueAsGuest: 'Continue without an account',
    checkEmail: 'Check your email',
    linkFailed: 'That link has expired or was already used. Sign in, or ask for a new one.',
    ended: 'Your session has ended. Sign in again.',
    confirmSent: (email: string) =>
      `We sent a link to ${email}. Open it to confirm your address. If you already have an account, sign in instead.`,
    resetSent: (email: string) =>
      `If ${email} has an account, a link to choose a new password is on its way.`,
    modes: {
      'sign-in': {
        title: 'Sign in',
        intro: 'Use the email and password of your account.',
        submit: 'Sign in',
      },
      'sign-up': {
        title: 'Create account',
        intro: 'You only need an email and a password.',
        submit: 'Create account',
      },
      'forgot-password': {
        title: 'Forgot your password',
        intro: 'We will email you a link to choose a new one.',
        submit: 'Send link',
      },
      'new-password': {
        title: 'New password',
        intro: 'Choose a new password for your account.',
        submit: 'Save password',
      },
    },
    problems: {
      missing: 'Fill in all the fields.',
      invalid_credentials: 'That email and password do not match. Check both and try again.',
      email_not_confirmed: 'Confirm your email first: open the link we sent you.',
      email_taken: 'This email already has an account. Sign in instead.',
      email_invalid: 'This email address does not look right.',
      weak_password: 'Choose a stronger password, with at least 8 characters.',
      same_password: 'Choose a password different from the current one.',
      email_not_allowed: 'We cannot send emails to this address yet. Contact the WriteAloud team.',
      too_many_attempts: 'Too many attempts. Wait a while and try again.',
      signup_disabled: 'New accounts are closed at the moment.',
      session_missing: 'This link is no longer valid. Ask for a new one.',
      network: 'Could not reach the server. Check your connection and try again.',
      unknown: 'Something went wrong. Please try again.',
    } satisfies Record<AuthProblem, string>,
  },

  settings: {
    title: 'Settings',
    savedHere: 'Saved in this browser only.',
    language: 'Language',
    languageLabel: 'Site language',
    testServices: 'Test services',
    testServicesIntro:
      'For development and the research team only. Participants always use the default services, so everyone in a study gets the same ones.',
    asr: 'Speech recognition',
    llm: 'Text editing',
    useDefaults: 'Use defaults',
    isDefault: '(default)',
    unavailable: 'unavailable',
    serverUnreachable: 'Server unreachable',
    checking: 'Checking the server…',
    online: (version: string) => `Server online (v${version})`,
    offline: (message: string) => `Server unreachable (${message})`,
  },

  // The three intervention levels (draft pending validation with the team).
  levels: {
    1: {
      name: 'Minimal',
      hint: 'Fixes grammar and slips. Keeps your sentences.',
      detail:
        'Removes "uh", repeated words and self-corrections, fixes grammar and punctuation. Your sentences and their order stay the same.',
    },
    2: {
      name: 'Medium',
      hint: 'Also makes sentences read naturally.',
      detail:
        'Everything in Minimal, plus splitting, joining or rewording sentences so they read naturally. The order of your ideas stays the same.',
    },
    3: {
      name: 'Maximum',
      hint: 'May reorganize and rewrite the text.',
      detail:
        'Edits like a good editor: may reorder and rewrite freely, without adding or removing information.',
    },
  },

  levelPicker: {
    legend: 'AI level',
    notYet: (level: string) => `There is no ${level} version yet.`,
    generate: (level: string) => `Generate ${level} version`,
    generateHint: 'Made from what you said. Your other versions stay as they are.',
    generating: (level: string) => `Writing the ${level} version…`,
    generateFailed: 'This version could not be generated.',
    retry: 'Try again',
  },

  write: {
    title: 'Write',
    stillRecording: (silence: string, stopsInS: number): ReactNode => (
      <>
        <span className="font-semibold">Still recording?</span> We haven't heard anything for{' '}
        {silence}. Recording stops in <span className="tabular-nums">{stopsInS}</span> s.
      </>
    ),
    keepRecording: 'Keep recording',
    stoppedForSilence: (silence: string) =>
      `Recording stopped after ${silence} of silence. Your text is kept.`,
    /** 60 → "a minute", 120 → "2 minutes", 90 → "90 seconds". */
    duration: (seconds: number) =>
      seconds === 60
        ? 'a minute'
        : seconds % 60 === 0
          ? `${seconds / 60} minutes`
          : `${seconds} seconds`,
  },

  dock: {
    clearConfirm: 'Clear all the text?',
    clearConfirmYes: 'Clear',
    cancel: 'Cancel',
    undo: 'Undo',
    undoClear: 'Undo clear',
    undoRecording: 'Undo last recording',
    clear: 'Clear',
    copy: 'Copy text',
    copied: 'Copied',
    copyFailed: 'Could not copy. Select the text and copy it instead.',
    download: 'Download .txt',
    start: 'Start dictating',
    stop: 'Stop dictating',
    discard: 'Discard this recording',
    allowMicrophone: 'Allow the microphone if your browser asks',
    listening: 'Listening',
    seconds: (n: number) => `${n} seconds`,
    finishing: 'Finishing the text…',
  },

  listen: {
    listen: 'Listen',
    controls: 'Read aloud',
    reading: 'Reading aloud',
    paused: 'Paused',
    progress: (n: number, total: number) => `Sentence ${n} of ${total}`,
    pause: 'Pause',
    resume: 'Resume',
    stop: 'Stop reading',
    speed: 'Speed',
    rate: (rate: number) => `${rate}×`,
    failed: 'Your browser could not read the text aloud. Try again, or use another browser.',
    dismiss: 'Close',
  },

  panes: {
    said: 'What you said',
    edited: 'Edited text',
    editedTab: 'Edited',
    tabs: 'Text versions',
    updated: '(updated)',
    yourText: 'Your text',
    byRecording: 'What you said and edited text, by recording',
    saidOf: (n: number) => `Recording ${n}, what you said: `,
    editedOf: (n: number) => `Recording ${n}, edited:`,
    emptySaid: 'Your exact words appear here as you speak.',
    emptyTitle: 'Your text will appear here.',
    emptyBody:
      'Choose how much the AI may change, press the microphone and speak. Pause whenever you like.',
    dropped: 'The connection dropped here, so this part may not be fully edited.',
    addMore: 'Press the microphone to add more.',
    finishing: 'Finishing the text…',
    gettingReady: 'Getting ready…',
    listening: 'Listening…',
    listeningPending: 'Listening… your new words will be edited after a brief pause.',
  },

  errors: {
    bad_message: 'Something went wrong talking to the server. Please try again.',
    unsupported_protocol: 'This page is out of date. Reload it and try again.',
    unsupported_audio: 'Your microphone audio could not be processed.',
    unauthorized: 'Your session has expired. Sign in again.',
    forbidden: 'This document is not available.',
    limit_exceeded: 'You reached the maximum recording length. Your text so far is saved.',
    asr_unavailable: 'Speech recognition is not responding. Please try again in a moment.',
    llm_unavailable: 'Editing is lagging behind; your words are still being transcribed.',
    internal: 'Something went wrong on our side. Please try again.',
    mic_blocked: 'Microphone access was blocked. Allow it in your browser settings to dictate.',
    mic_missing: 'No microphone was found.',
    mic_failed: 'The microphone could not be started.',
    connection_lost: 'The connection was lost. Your text so far is shown.',
  } satisfies Record<DictationError, string>,
}

export type Messages = typeof en
