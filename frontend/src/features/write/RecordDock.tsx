import { Copy, Download, Mic, Square, Trash2, Undo2, type LucideIcon } from 'lucide-react'
import { useT } from '../../app/i18n'
import type { DictationStatus } from '../dictation/useDictation'
import type { Change } from './useDocumentDraft'

export type CopyNotice = 'copied' | 'copyFailed'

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
  notice,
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
  /** Short confirmation after Copy, announced politely. */
  notice: CopyNotice | null
}) {
  const t = useT()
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
      <div className="mx-auto grid max-w-7xl grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 py-3 sm:px-6 sm:py-4">
        <div className="flex flex-wrap gap-2">
          <DockButton
            Icon={Undo2}
            label={undoLabel}
            onClick={onUndo}
            disabled={busy || lastChange === null}
          />
          <DockButton
            Icon={Trash2}
            label={t.dock.clear}
            onClick={onClear}
            disabled={busy || !hasText}
          />
        </div>

        <div className="flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={onToggle}
            disabled={status === 'finishing'}
            aria-pressed={live}
            aria-keyshortcuts="Alt+R"
            aria-label={live ? t.dock.stop : t.dock.start}
            className={`relative grid size-16 place-items-center rounded-full bg-record text-white shadow-(--shadow-record) transition-[background-color,transform] duration-150 hover:bg-record-strong active:scale-95 disabled:cursor-wait disabled:opacity-60 sm:size-[4.5rem] ${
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
              <Square aria-hidden className="relative size-6 fill-current" />
            ) : (
              <Mic aria-hidden className="relative size-7" strokeWidth={2.25} />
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

        <div className="flex flex-wrap justify-end gap-2">
          <span role="status" className="sr-only">
            {notice && t.dock[notice]}
          </span>
          <DockButton
            Icon={Copy}
            label={notice === 'copied' ? t.dock.copied : t.dock.copy}
            onClick={onCopy}
            disabled={!hasText}
          />
          <DockButton
            Icon={Download}
            label={t.dock.download}
            onClick={onDownload}
            disabled={!hasText}
          />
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
    <p role="status" className="flex h-5 items-center gap-2 text-sm whitespace-nowrap">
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
    <span aria-hidden className="flex h-4 items-center gap-0.5">
      {[0.5, 0.8, 1, 0.8, 0.5].map((weight, i) => (
        <span
          key={i}
          className="w-[3px] rounded-full bg-record-text transition-[height] duration-100"
          style={{ height: `${Math.max(3, Math.round(16 * scale * weight))}px` }}
        />
      ))}
    </span>
  )
}

function DockButton({
  Icon,
  label,
  onClick,
  disabled,
}: {
  Icon: LucideIcon
  label: string
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="inline-flex items-center gap-2 rounded-xl border border-line-strong bg-surface px-3 py-2.5 text-sm font-medium text-ink transition-colors duration-150 hover:border-ink-3 hover:bg-sunken disabled:cursor-not-allowed disabled:border-line disabled:text-ink-3 disabled:hover:bg-surface lg:px-4"
    >
      <Icon aria-hidden className="size-4" />
      <span className="hidden lg:inline">{label}</span>
    </button>
  )
}
