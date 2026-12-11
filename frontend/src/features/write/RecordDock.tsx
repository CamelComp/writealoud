import { Copy, Download, Ellipsis, Mic, Square, Trash2, Undo2, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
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
      <div className="mx-auto grid max-w-7xl grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 py-2 sm:px-6">
        <div />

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

        <div className="flex items-center justify-end gap-3">
          <span role="status" className="text-xs text-ink-2">
            {notice && t.dock[notice]}
          </span>
          <MoreMenu
            items={[
              {
                Icon: Undo2,
                label: undoLabel,
                onSelect: onUndo,
                disabled: busy || lastChange === null,
              },
              { Icon: Trash2, label: t.dock.clear, onSelect: onClear, disabled: busy || !hasText },
              { Icon: Copy, label: t.dock.copy, onSelect: onCopy, disabled: !hasText },
              { Icon: Download, label: t.dock.download, onSelect: onDownload, disabled: !hasText },
            ]}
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

type MenuItem = { Icon: LucideIcon; label: string; onSelect: () => void; disabled: boolean }

/** The secondary actions, out of the way behind one button (menu-button pattern). */
function MoreMenu({ items }: { items: MenuItem[] }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLUListElement>(null)

  useEffect(() => {
    if (!open) return
    menu.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus()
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

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      close()
      return
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    const buttons = [
      ...(menu.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []),
    ]
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement)
    const step = event.key === 'ArrowDown' ? 1 : -1
    buttons[(at + step + buttons.length) % buttons.length]?.focus()
  }

  return (
    <div ref={root} className="relative" onKeyDown={onKeyDown}>
      <button
        ref={trigger}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t.dock.more}
        title={t.dock.more}
        className="grid size-9 place-items-center rounded-lg text-ink-2 transition-colors duration-150 hover:bg-sunken hover:text-ink aria-expanded:bg-sunken aria-expanded:text-ink"
      >
        <Ellipsis aria-hidden className="size-5" />
      </button>
      {open && (
        <ul
          ref={menu}
          role="menu"
          aria-label={t.dock.more}
          className="absolute right-0 bottom-full z-20 mb-2 min-w-52 rounded-xl border border-line bg-surface p-1 shadow-lg"
        >
          {items.map(({ Icon, label, onSelect, disabled }) => (
            <li key={label} role="none">
              <button
                type="button"
                role="menuitem"
                disabled={disabled}
                onClick={() => {
                  onSelect()
                  close()
                }}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium text-ink transition-colors duration-150 hover:bg-sunken disabled:cursor-not-allowed disabled:text-ink-3 disabled:hover:bg-transparent"
              >
                <Icon aria-hidden className="size-4" />
                {label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
