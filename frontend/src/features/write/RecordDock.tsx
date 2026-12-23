import {
  Check,
  Copy,
  Download,
  FileText,
  Mic,
  Square,
  Trash2,
  Undo2,
  Volume2,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useT } from '../../app/i18n'
import type { DictationStatus } from '../dictation/useDictation'
import { ListenBar } from '../listen/ListenBar'
import type { ReadAloud } from '../listen/useReadAloud'
import type { Change } from './useDocumentDraft'

export type CopyNotice = 'copied' | 'copyFailed' | 'exportFailed'

export function RecordDock({
  status,
  volume,
  elapsedS,
  onToggle,
  onDiscard,
  hasText,
  lastChange,
  onUndo,
  onClear,
  onCopy,
  onDownload,
  onDownloadDocx,
  notice,
  listen,
  canListen,
}: {
  status: DictationStatus
  /** Microphone volume, 0 to 1. */
  volume: number
  elapsedS: number
  onToggle: () => void
  onDiscard: () => void
  hasText: boolean
  lastChange: Change | null
  onUndo: () => void
  onClear: () => void
  onCopy: () => void
  onDownload: () => void
  onDownloadDocx: () => void
  /** Short confirmation after Copy, announced politely. */
  notice: CopyNotice | null
  /** The read-aloud player. */
  listen: ReadAloud
  /** The open version can be read now (not while recording or while it is being written). */
  canListen: boolean
}) {
  const t = useT()
  const reading = listen.status !== 'stopped'
  const listenButton = useRef<HTMLButtonElement>(null)

  // When the player closes with the focus in it (Stop, or the end of the text), give the focus
  // back to Listen rather than to the page.
  const wasReading = useRef(reading)
  useEffect(() => {
    if (wasReading.current && !reading) {
      const active = document.activeElement
      if (!active || active === document.body) listenButton.current?.focus()
    }
    wasReading.current = reading
  }, [reading])
  const live = status === 'recording' || status === 'connecting'
  const busy = status !== 'idle'
  const undoLabel =
    lastChange === 'clear'
      ? t.dock.undoClear
      : lastChange === 'recording'
        ? t.dock.undoRecording
        : t.dock.undo

  return (
    <div className="border-t border-line bg-surface shadow-(--shadow-dock)">
      {reading && <ListenBar listen={listen} />}
      <div className="mx-auto grid max-w-7xl grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 py-2 sm:px-6">
        {/* Nothing to act on in the empty state; after a Clear, only its Undo stays. */}
        <div className="flex items-center justify-start gap-1">
          {(hasText || lastChange === 'clear') && (
            <DockButton
              Icon={Undo2}
              label={undoLabel}
              onClick={onUndo}
              disabled={busy || lastChange === null}
            />
          )}
          {hasText && <ClearButton onConfirm={onClear} disabled={busy} />}
        </div>

        <div className="flex flex-col items-center gap-1">
          <button
            type="button"
            onClick={onToggle}
            disabled={status === 'finishing'}
            aria-pressed={live}
            aria-keyshortcuts="Alt+R"
            aria-label={live ? t.dock.stop : t.dock.start}
            className={`relative grid size-12 place-items-center rounded-full bg-record text-white shadow-(--shadow-record) transition-[background-color,transform] duration-150 hover:bg-record-strong active:scale-95 disabled:cursor-wait disabled:opacity-60 sm:size-14 ${
              live ? 'outline-4 outline-offset-4 outline-record/25' : ''
            }`}
          >
            {live && (
              <span
                aria-hidden
                className="absolute inset-0 animate-ping rounded-full bg-record opacity-20 [animation-duration:2s]"
              />
            )}
            {live ? (
              <Square aria-hidden className="relative size-5 fill-current" />
            ) : (
              <Mic aria-hidden className="relative size-6" strokeWidth={2.25} />
            )}
          </button>
          <StatusLine status={status} volume={volume} elapsedS={elapsedS} />
          {live && (
            <button
              type="button"
              onClick={onDiscard}
              className="rounded px-1 text-xs text-ink-3 underline-offset-2 hover:text-ink hover:underline"
            >
              {t.dock.discard}
            </button>
          )}
        </div>

        <div className="flex items-center justify-end gap-1">
          <span role="status" className="sr-only text-xs text-ink-2 sm:not-sr-only sm:mr-2">
            {notice && t.dock[notice]}
          </span>
          {hasText && listen.supported && !reading && (
            <DockButton
              ref={listenButton}
              Icon={Volume2}
              label={t.listen.listen}
              onClick={listen.play}
              disabled={!canListen}
            />
          )}
          {hasText && (
            <>
              <DockButton
                Icon={notice === 'copied' ? Check : Copy}
                label={t.dock.copy}
                onClick={onCopy}
              />
              <DockButton Icon={Download} label={t.dock.download} onClick={onDownload} />
              <DockButton Icon={FileText} label={t.dock.downloadDocx} onClick={onDownloadDocx} />
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function StatusLine({
  status,
  volume,
  elapsedS,
}: {
  status: DictationStatus
  volume: number
  elapsedS: number
}) {
  const t = useT()
  const time = `${String(Math.floor(elapsedS / 60)).padStart(2, '0')}:${String(elapsedS % 60).padStart(2, '0')}`
  return (
    <p role="status" className="flex h-4 items-center gap-2 text-xs whitespace-nowrap">
      {status === 'idle' && (
        <span className="text-ink-2">
          {t.dock.start} <span className="hidden text-ink-3 sm:inline">· Alt+R</span>
        </span>
      )}
      {status === 'connecting' && <span className="text-ink-2">{t.dock.allowMicrophone}</span>}
      {status === 'recording' && (
        <>
          <VolumeBars volume={volume} />
          <span className="font-semibold text-record-text">{t.dock.listening}</span>
          <span className="text-ink-2 tabular-nums" aria-label={t.dock.seconds(elapsedS)}>
            {time}
          </span>
        </>
      )}
      {status === 'finishing' && <span className="text-ink-2">{t.dock.finishing}</span>}
    </p>
  )
}

function VolumeBars({ volume }: { volume: number }) {
  const scale = Math.min(1, volume * 4)
  return (
    <span aria-hidden className="flex h-3 items-center gap-0.5">
      {[0.5, 0.8, 1, 0.8, 0.5].map((weight, i) => (
        <span
          key={i}
          className="w-[3px] rounded-full bg-record-text transition-[height] duration-100"
          style={{ height: `${Math.max(3, Math.round(12 * scale * weight))}px` }}
        />
      ))}
    </span>
  )
}

/** Icon button; the label shows beside the icon on wide screens and is the tooltip otherwise. */
function DockButton({
  Icon,
  label,
  onClick,
  disabled = false,
  ref,
  expanded,
}: {
  Icon: LucideIcon
  label: string
  onClick: () => void
  disabled?: boolean
  ref?: React.Ref<HTMLButtonElement>
  expanded?: boolean
}) {
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-expanded={expanded}
      title={label}
      className="flex h-9 items-center gap-2 rounded-lg px-2 text-sm font-medium whitespace-nowrap text-ink-2 transition-colors duration-150 hover:bg-sunken hover:text-ink disabled:cursor-not-allowed disabled:text-ink-3 disabled:hover:bg-transparent aria-expanded:bg-sunken aria-expanded:text-ink lg:px-3"
    >
      <Icon aria-hidden className="size-4.5 shrink-0" />
      <span aria-hidden className="hidden lg:inline">
        {label}
      </span>
    </button>
  )
}

/** Clear, behind a small confirmation that opens above it. */
function ClearButton({ onConfirm, disabled }: { onConfirm: () => void; disabled: boolean }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)

  // A recording starting while the question is open makes it moot.
  if (open && disabled) setOpen(false)

  useEffect(() => {
    if (!open) return
    cancel.current?.focus()
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointer)
    return () => document.removeEventListener('pointerdown', onPointer)
  }, [open])

  const close = () => {
    setOpen(false)
    trigger.current?.focus()
  }

  return (
    <div
      ref={root}
      className="relative"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open) return
        event.preventDefault()
        close()
      }}
    >
      <DockButton
        ref={trigger}
        Icon={Trash2}
        label={t.dock.clear}
        onClick={() => setOpen((value) => !value)}
        disabled={disabled}
        expanded={open}
      />
      {open && (
        <div
          role="alertdialog"
          aria-labelledby="clear-confirm"
          className="absolute bottom-full left-0 z-20 mb-2 w-60 rounded-xl border border-line bg-surface p-3 shadow-lg"
        >
          <p id="clear-confirm" className="text-sm font-medium text-ink">
            {t.dock.clearConfirm}
          </p>
          <div className="mt-3 flex justify-end gap-2">
            <button
              ref={cancel}
              type="button"
              onClick={close}
              className="rounded-lg px-3 py-1.5 text-sm font-medium text-ink-2 transition-colors duration-150 hover:bg-sunken hover:text-ink"
            >
              {t.dock.cancel}
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                onConfirm()
              }}
              className="rounded-lg border border-danger-line bg-danger-soft px-3 py-1.5 text-sm font-semibold text-danger-ink transition-colors duration-150 hover:border-danger-ink"
            >
              {t.dock.clearConfirmYes}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
