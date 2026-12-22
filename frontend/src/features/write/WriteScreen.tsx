import { CircleAlert, MicOff } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useT } from '../../app/i18n'
import type { Level } from '../dictation/protocol'
import { useDictation } from '../dictation/useDictation'
import { useSilenceStop } from '../dictation/useSilenceStop'
import { SILENCE } from '../../lib/config'
import { readingUnits } from '../listen/sentences'
import { useReadAloud } from '../listen/useReadAloud'
import type { ProviderChoice } from '../settings/useTestProviders'
import { LevelTabs, MissingVersion } from './LevelTabs'
import { RecordDock, type CopyNotice } from './RecordDock'
import { TextPanes } from './TextPanes'
import { isComplete, joinText, useDocumentDraft } from './useDocumentDraft'
import { useVersionFill } from './useVersionFill'

// The writing screen: choose a level, dictate, watch the text being edited, record
// again to add more. Flow and states: .impeccable/surfaces/frontend-src-features-write-writescreen-tsx.md

export function WriteScreen({
  providers,
  onHasText,
}: {
  providers: ProviderChoice
  /** Whether leaving this screen would lose something: text, or a recording under way. */
  onHasText: (hasText: boolean) => void
}) {
  const t = useT()
  const draft = useDocumentDraft()
  const dictation = useDictation(draft.append)
  const [level, setLevel] = useState<Level>(2)
  const elapsedS = useElapsedSeconds(dictation.status === 'recording')
  const [notice, setNotice] = useState<CopyNotice | null>(null)

  const { status, start, stop } = dictation
  const silence = useSilenceStop({
    recording: status === 'recording',
    volume: dictation.level,
    activity: `${dictation.finals.length}|${dictation.partial}`,
    onStop: stop,
  })
  const live = status === 'recording' || status === 'connecting'
  const toggle = useCallback(() => {
    if (live) stop()
    else if (status === 'idle') void start(level, providers)
  }, [live, status, start, stop, level, providers])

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
  const unsaved = hasText || status !== 'idle'
  useEffect(() => onHasText(unsaved), [onHasText, unsaved])
  const hasVersion = draft.levels.includes(level)
  const generating = hasVersion && !isComplete(draft.segments, level) && !versions.failed
  const editedText = joinText(draft.segments, (s) => s.versions[level] ?? '')

  // Listening: the open version, sentence by sentence. Never while a recording is on.
  const units = useMemo(
    () =>
      hasVersion
        ? readingUnits(draft.segments.map((s) => ({ id: s.id, text: s.versions[level] ?? '' })))
        : [],
    [draft.segments, level, hasVersion],
  )
  const listen = useReadAloud(units, status !== 'idle')

  const flash = (message: CopyNotice) => {
    setNotice(message)
    window.setTimeout(() => setNotice(null), 2000)
  }

  return (
    <main id="write-main" className="flex min-h-0 flex-1 flex-col">
      <h1 className="sr-only">{t.write.title}</h1>
      <div className="mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col gap-4 px-4 pt-4 pb-4 sm:px-6 lg:gap-5 lg:pt-6">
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
            edited: dictation.edit?.text ?? '',
            editedThrough: dictation.edit?.through_index ?? -1,
          }}
          level={level}
          generating={generating}
          reading={listen.current}
          levelTabs={
            <LevelTabs
              level={level}
              onChange={setLevel}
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
        onUndo={draft.undo}
        onClear={draft.clear}
        onCopy={() =>
          void navigator.clipboard.writeText(editedText).then(
            () => flash('copied'),
            () => flash('copyFailed'),
          )
        }
        onDownload={() => downloadText(editedText)}
        notice={notice}
        listen={listen}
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

function downloadText(text: string) {
  const url = URL.createObjectURL(new Blob([text + '\n'], { type: 'text/plain;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `writealoud-${new Date().toISOString().slice(0, 10)}.txt`
  link.click()
  URL.revokeObjectURL(url)
}
