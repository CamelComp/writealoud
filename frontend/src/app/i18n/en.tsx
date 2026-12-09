import type { ReactNode } from 'react'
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
    tagline: 'You speak. You remain the author.',
    nav: 'Main',
    write: 'Write',
    settings: 'Settings',
    help: 'Help',
  },

  footer: {
    tagline: 'AI improves the language. You provide the ideas.',
    motto: 'Your speech. Your words.',
  },

  settings: {
    title: 'Settings',
    savedHere: 'Saved in this browser only.',
    language: 'Language',
    languageLabel: 'Site language',
    appearance: 'Appearance',
    looks: {
      steno: {
        name: 'Steno pad',
        description: "A stenographer's notebook: green paper, the page split in two by one rule.",
      },
      classic: {
        name: 'Classic',
        description: 'The first design: white header, blue accents, two side-by-side boxes.',
      },
    },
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

  help: {
    title: 'How WriteAloud works',
    steps: [
      'Choose how much the AI may change your text.',
      <>
        Press the red microphone (or <kbd className="font-semibold">Alt</kbd> +{' '}
        <kbd className="font-semibold">R</kbd>) and speak naturally. Pauses are fine.
      </>,
      <>
        Your words appear on the left, under <strong>What you said</strong>. After each pause, the
        AI cleans them up on the right, under <strong>Edited text</strong>.
      </>,
      'Press the microphone again to stop. Record again to add more; what you already wrote stays as it is.',
    ] as ReactNode[],
    levels: 'The three levels',
    promise:
      'At every level, the AI never adds ideas and never removes anything you said. Your audio is not stored.',
  },

  // The three intervention levels (task 25.5, draft pending validation with the team).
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
    legend: 'How much may the AI change your text?',
    aiChanges: 'AI changes',
    during: (level: string): ReactNode => (
      <>
        <span className="font-semibold text-ink">{level}</span> during this recording.
      </>
    ),
    appliesNext: (level: string) => `Applies to your next recording. Your text so far is ${level}.`,
    reedit: (level: string) => `Re-edit with ${level}`,
    comingSoon: 'Coming soon',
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
