import { CircleAlert, MicOff } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useT } from '../../app/i18n'
import { randomId } from '../../lib/randomId'
import { useAuth } from '../auth/useAuth'
import type { Level } from '../dictation/protocol'
import { useDictation, type DictationResult } from '../dictation/useDictation'
import { useSilenceStop } from '../dictation/useSilenceStop'
import { SILENCE } from '../../lib/config'
import { exportDocx } from '../documents/api'
import { DocumentProblem, DocumentUnavailable } from '../documents/DocumentAlerts'
import { DocumentBar } from '../documents/DocumentBar'
import type { Block } from '../documents/DocumentsScreen'
import {
  fromSaved,
  isProblem,
  useSavedDocument,
  type SavedDocumentState,
} from '../documents/useSavedDocument'
import { readingUnits } from '../listen/sentences'
import { useReadAloud } from '../listen/useReadAloud'
import { trackReading, useTrack } from '../events/track'
import type { ProviderChoice } from '../settings/useTestProviders'
import { LevelTabs, MissingVersion } from './LevelTabs'
import { RecordDock, type CopyNotice } from './RecordDock'
import { TextPanes } from './TextPanes'
import { isComplete, joinText, useDocumentDraft } from './useDocumentDraft'
import { useVersionFill } from './useVersionFill'

// The writing screen: choose a level, dictate, watch the text being edited, record
// again to add more. Flow and states: .impeccable/surfaces/frontend-src-features-write-writescreen-tsx.md
//
// With an account, the screen is one saved document and every change is saved (useSavedDocument).
// A guest's text lives only here.

export function WriteScreen({
  providers,
  documentId,
  onDocumentCreated,
  onBlock,
  onNew,
}: {
  providers: ProviderChoice
  /** The saved document to open; null = a new one. */
  documentId: string | null
  onDocumentCreated: (id: string) => void
  /** What leaving this screen would lose: a recording under way, or text not saved. */
  onBlock: (block: Block | null) => void
  onNew: () => void
}) {
  const t = useT()
  const { accessToken } = useAuth()
  const draft = useDocumentDraft()
  const { append } = draft
  const track = useTrack(documentId)
  const saving = useRef<Pick<SavedDocumentState, 'recordingSaved' | 'documentGone'> | null>(null)
  const onFinish = useCallback(
    (result: DictationResult) => {
      append(result)
      if (result.savedRevision !== null) saving.current?.recordingSaved(result.savedRevision)
    },
    [append],
  )
  const dictation = useDictation(onFinish, () => saving.current?.documentGone())
  const [level, setLevel] = useState<Level>(2)
  const elapsedS = useElapsedSeconds(dictation.status === 'recording')
  const [notice, setNotice] = useState<CopyNotice | null>(null)

  const { status, start, stop } = dictation
  const saved = useSavedDocument({
    initialId: documentId,
    segments: draft.segments,
    levels: draft.levels,
    version: draft.version,
    level,
    paused: status !== 'idle',
    onLoaded: (document) => {
      draft.load(fromSaved(document), document.levels)
      if (document.segments.length > 0) setLevel(document.level)
    },
    onCreated: onDocumentCreated,
    onSaveAsNew: draft.renewIds,
  })
  useEffect(() => {
    saving.current = saved
  })
  const silence = useSilenceStop({
    recording: status === 'recording',
    volume: dictation.level,
    activity: `${dictation.finals.length}|${dictation.partial}`,
    onStop: stop,
  })
  const live = status === 'recording' || status === 'connecting'
  const canRecord = saved.loadState === 'new' || saved.loadState === 'ready'
  const { documentForRecording } = saved
  const toggle = useCallback(() => {
    if (live) stop()
    else if (status === 'idle' && canRecord)
      void start(level, providers, { document: documentForRecording(), segmentId: randomId() })
  }, [live, status, canRecord, start, stop, level, providers, documentForRecording])

  // Alt+R starts and stops recording from anywhere on the page.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey && !event.ctrlKey && !event.metaKey && event.code === 'KeyR') {
        event.preventDefault()
        toggle()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggle])

  // Versions (one tab per level): the open tab is the version on screen and the next recording's
  // level. Missing texts of the versions the person has are filled in the background.
  const versions = useVersionFill({
    segments: draft.segments,
    levels: draft.levels,
    llm: providers.llm,
    onText: draft.setVersion,
  })
  const hasText = draft.segments.length > 0
  const block = status !== 'idle' ? 'recording' : saved.unsaved ? 'unsaved' : null
  useEffect(() => onBlock(block), [onBlock, block])
  const hasVersion = draft.levels.includes(level)
  const generating = hasVersion && !isComplete(draft.segments, level) && !versions.failed
  const editedText = joinText(draft.segments, (s) => s.versions[level] ?? '')

  // Listening: the open version, sentence by sentence. Never while a recording is on.
  const units = useMemo(
    () =>
      hasVersion
        ? readingUnits(
            draft.segments.map((s) => ({
              id: s.id,
              text: s.versions[level] ?? '',
              language: s.language,
            })),
          )
        : [],
    [draft.segments, level, hasVersion],
  )
  const listen = useReadAloud(units, status !== 'idle')

  const flash = (message: CopyNotice) => {
    setNotice(message)
    window.setTimeout(() => setNotice(null), message === 'copied' ? 2000 : 5000)
  }
  const fileName = fileNameFor(saved.title)

  if (saved.loadState !== 'new' && saved.loadState !== 'ready')
    return (
      <main id="write-main" className="flex min-h-0 flex-1 flex-col">
        <h1 className="sr-only">{t.write.title}</h1>
        <DocumentUnavailable state={saved.loadState} onRetry={saved.retryLoad} onNew={onNew} />
      </main>
    )

  return (
    <main id="write-main" className="flex min-h-0 flex-1 flex-col">
      <h1 className="sr-only">{t.write.title}</h1>
      <div className="mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col gap-4 px-4 pt-4 pb-4 sm:px-6 lg:gap-5 lg:pt-6">
        {saved.saveState !== 'off' && (
          <DocumentBar
            title={saved.title}
            onRename={saved.rename}
            saveState={saved.saveState}
            onRetry={saved.retry}
          />
        )}

        {isProblem(saved.saveState) && (
          <DocumentProblem
            problem={saved.saveState}
            onSaveAsNew={saved.saveAsNew}
            onRetry={saved.retry}
          />
        )}

        {dictation.error && (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-danger-line bg-danger-soft px-4 py-3 text-danger-ink"
          >
            <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
            {/* An error code newer than this page falls back to the generic text. */}
            <span>{t.errors[dictation.error] ?? t.errors.internal}</span>
          </p>
        )}

        {listen.failed && (
          <div
            role="alert"
            className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-danger-line bg-danger-soft px-4 py-3 text-danger-ink"
          >
            <CircleAlert aria-hidden className="size-5 shrink-0" />
            <p className="flex-1">{t.listen.failed}</p>
            <button
              type="button"
              onClick={listen.dismissFailure}
              className="rounded-xl border border-danger-line bg-surface px-4 py-2 text-sm font-semibold text-danger-ink transition-colors duration-150 hover:bg-danger-soft"
            >
              {t.listen.dismiss}
            </button>
          </div>
        )}

        {versions.failed && (
          <div
            role="alert"
            className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-danger-line bg-danger-soft px-4 py-3 text-danger-ink"
          >
            <CircleAlert aria-hidden className="size-5 shrink-0" />
            <p className="flex-1">{t.levelPicker.generateFailed}</p>
            <button
              type="button"
              onClick={versions.retry}
              className="rounded-xl border border-danger-line bg-surface px-4 py-2 text-sm font-semibold text-danger-ink transition-colors duration-150 hover:bg-danger-soft"
            >
              {t.levelPicker.retry}
            </button>
          </div>
        )}

        {silence.stopsInS !== null && (
          <div
            role="alert"
            className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-line-strong bg-accent-soft px-4 py-3 text-ink"
          >
            <p className="flex-1">
              {t.write.stillRecording(t.write.duration(SILENCE.warnS), silence.stopsInS)}
            </p>
            <button
              type="button"
              onClick={silence.keepRecording}
              className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-accent-strong"
            >
              {t.write.keepRecording}
            </button>
          </div>
        )}

        {silence.stoppedForSilence && status !== 'recording' && (
          <p
            role="status"
            className="flex items-start gap-2 rounded-xl border border-line bg-sunken px-4 py-3 text-ink-2"
          >
            <MicOff aria-hidden className="mt-0.5 size-5 shrink-0" />
            <span>
              {t.write.stoppedForSilence(t.write.duration(SILENCE.warnS + SILENCE.graceS))}
            </span>
          </p>
        )}

        <TextPanes
          segments={draft.segments}
          live={{
            status,
            finals: dictation.finals,
            partial: dictation.partial,
            language: dictation.language,
            edited: dictation.edit?.text ?? '',
            editedThrough: dictation.edit?.through_index ?? -1,
          }}
          level={level}
          generating={generating}
          reading={listen.current}
          levelTabs={
            <LevelTabs
              level={level}
              onChange={(next) => {
                setLevel(next)
                // With no text at that level, it is a choice for the next recording.
                track(draft.levels.includes(next) ? 'level_viewed' : 'level_chosen', {
                  level: next,
                })
              }}
              locked={status !== 'idle'}
              hasVersion={hasText ? (option) => draft.levels.includes(option) : null}
            />
          }
          editedOverride={
            status === 'idle' && hasText && !hasVersion ? (
              <MissingVersion level={level} onGenerate={() => draft.addLevel(level)} />
            ) : null
          }
        />
      </div>

      <RecordDock
        status={status}
        volume={dictation.level}
        elapsedS={elapsedS}
        onToggle={toggle}
        onDiscard={dictation.cancel}
        hasText={editedText.length > 0}
        lastChange={draft.lastChange}
        onUndo={() => {
          if (draft.lastChange) track('undo', { change: draft.lastChange })
          draft.undo()
        }}
        onClear={() => {
          track('clear', {})
          draft.clear()
        }}
        onCopy={() =>
          void navigator.clipboard.writeText(editedText).then(
            () => {
              track('text_copied', { level })
              flash('copied')
            },
            () => flash('copyFailed'),
          )
        }
        onDownload={() => {
          track('text_downloaded', { level, format: 'txt' })
          downloadText(editedText, fileName)
        }}
        onDownloadDocx={() =>
          void exportDocx(accessToken, editedText, saved.title).then(
            (blob) => {
              track('text_downloaded', { level, format: 'docx' })
              download(blob, `${fileName}.docx`)
            },
            () => flash('exportFailed'),
          )
        }
        notice={notice}
        listen={trackReading(listen, level, track)}
        canListen={status === 'idle' && hasVersion && !generating && units.length > 0}
      />
    </main>
  )
}

function useElapsedSeconds(running: boolean): number {
  const [elapsed, setElapsed] = useState(0)
  const startedAt = useRef(0)
  useEffect(() => {
    if (!running) return
    startedAt.current = Date.now()
    const tick = () => setElapsed(Math.floor((Date.now() - startedAt.current) / 1000))
    tick()
    const timer = window.setInterval(tick, 250)
    return () => window.clearInterval(timer)
  }, [running])
  return elapsed
}

/** The document's title as a file name, or writealoud-YYYY-MM-DD. */
function fileNameFor(title: string): string {
  const safe = title
    .replace(/[\\/:*?"<>|\p{Cc}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
  return safe || `writealoud-${new Date().toISOString().slice(0, 10)}`
}

function downloadText(text: string, name: string) {
  download(new Blob([text + '\n'], { type: 'text/plain;charset=utf-8' }), `${name}.txt`)
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  // Some browsers start the download after this tick.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
