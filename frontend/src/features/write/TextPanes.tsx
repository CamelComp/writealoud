import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useT } from '../../app/i18n'
import { liveNote, useFollowScroll, type LiveText } from './liveText'
import { Paragraphs } from './Paragraphs'
import type { Level } from '../dictation/protocol'
import type { Segment } from './useDocumentDraft'
import type { ReadingUnit } from '../listen/sentences'
import { useMediaQuery } from './useMediaQuery'

export type { LiveText }

type Pane = 'edited' | 'original'

export function TextPanes({
  segments,
  live,
  level,
  generating,
  reading,
  levelTabs,
  editedOverride,
}: {
  segments: Segment[]
  live: LiveText
  /** The version on screen. */
  level: Level
  /** That version is still being written for some recordings. */
  generating: boolean
  /** The sentence being read aloud, highlighted in the edited text. */
  reading: ReadingUnit | null
  /** The level tabs, in the edited pane's title row. */
  levelTabs: ReactNode
  /** Shown in place of the edited text, when the open level has no version yet. */
  editedOverride: ReactNode | null
}) {
  const narrow = useMediaQuery('(max-width: 767px)')
  const t = useT()
  const [tab, setTab] = useState<Pane>('edited')
  const [unseen, setUnseen] = useState(false)
  const originalLength = segments.length + live.finals.length + live.partial.length

  // On a phone only one pane shows: mark the hidden "What you said" tab when it changes.
  const lastLength = useRef(originalLength)
  useEffect(() => {
    if (originalLength !== lastLength.current && narrow && tab === 'edited') setUnseen(true)
    lastLength.current = originalLength
  }, [originalLength, narrow, tab])

  const editedPane = editedOverride ?? (
    <EditedText
      segments={segments}
      live={live}
      level={level}
      generating={generating}
      reading={reading}
    />
  )
  const originalPane = <OriginalText segments={segments} live={live} />

  if (!narrow) {
    return (
      <div className="grid min-h-0 flex-1 grid-cols-5 gap-5">
        {/* Always: what was said on the left, what it became on the right. */}
        <PaneFrame title={t.panes.said} id="pane-original" className="col-span-2" muted>
          {originalPane}
        </PaneFrame>
        <PaneFrame
          title={t.panes.edited}
          id="pane-edited"
          className="col-span-3"
          headerEnd={levelTabs}
        >
          {editedPane}
        </PaneFrame>
      </div>
    )
  }

  const select = (pane: Pane) => {
    setTab(pane)
    if (pane === 'original') setUnseen(false)
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        role="tablist"
        aria-label={t.panes.tabs}
        className="flex gap-1 rounded-xl border border-line bg-sunken p-1"
        onKeyDown={(event) => {
          if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
            const next = tab === 'edited' ? 'original' : 'edited'
            select(next)
            document.getElementById(`tab-${next}`)?.focus()
          }
        }}
      >
        {(['original', 'edited'] as const).map((pane) => (
          <button
            key={pane}
            id={`tab-${pane}`}
            type="button"
            role="tab"
            aria-selected={tab === pane}
            aria-controls={`pane-${pane}`}
            tabIndex={tab === pane ? 0 : -1}
            onClick={() => select(pane)}
            className="relative flex-1 rounded-lg px-3 py-2 text-sm font-semibold text-ink-2 aria-selected:bg-surface aria-selected:text-accent-strong aria-selected:shadow-(--shadow-pane)"
          >
            {pane === 'edited' ? t.panes.editedTab : t.panes.said}
            {pane === 'original' && unseen && (
              <>
                <span aria-hidden className="absolute top-2 ml-1 size-1.5 rounded-full bg-accent" />
                <span className="sr-only"> {t.panes.updated}</span>
              </>
            )}
          </button>
        ))}
      </div>
      <PaneFrame
        id={`pane-${tab}`}
        role="tabpanel"
        labelledBy={`tab-${tab}`}
        className="mt-3 flex-1"
        muted={tab === 'original'}
        headerEnd={tab === 'edited' ? levelTabs : undefined}
      >
        {tab === 'edited' ? editedPane : originalPane}
      </PaneFrame>
    </div>
  )
}

function PaneFrame({
  title,
  id,
  role,
  labelledBy,
  className = '',
  muted = false,
  headerEnd,
  children,
}: {
  title?: string
  id: string
  role?: string
  labelledBy?: string
  className?: string
  muted?: boolean
  /** Controls at the right end of the title row. */
  headerEnd?: ReactNode
  children: ReactNode
}) {
  const scroller = useFollowScroll<HTMLDivElement>()

  return (
    <section
      id={id}
      role={role}
      aria-labelledby={labelledBy ?? `${id}-title`}
      className={`flex min-h-0 flex-col overflow-hidden rounded-2xl border border-line ${
        muted ? 'bg-sunken/60' : 'bg-surface shadow-(--shadow-pane)'
      } ${className}`}
    >
      {(title || headerEnd) && (
        <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-2 px-6 pt-4 lg:px-8 lg:pt-5">
          {title && (
            <h2 id={`${id}-title`} className="text-sm font-semibold text-ink-2">
              {title}
            </h2>
          )}
          {headerEnd && <div className="ml-auto">{headerEnd}</div>}
        </div>
      )}
      <div
        ref={scroller}
        tabIndex={0}
        className="min-h-0 flex-1 overflow-y-auto px-6 pt-3 pb-6 focus-visible:outline-offset-[-2px] lg:px-8 lg:pb-8"
      >
        {children}
      </div>
    </section>
  )
}

function EditedText({
  segments,
  live,
  level,
  generating,
  reading,
}: {
  segments: Segment[]
  live: LiveText
  level: Level
  generating: boolean
  reading: ReadingUnit | null
}) {
  const t = useT()
  const recording = live.status !== 'idle'

  if (segments.length === 0 && !recording) {
    return (
      <div className="flex h-full min-h-40 flex-col justify-center gap-2 text-center">
        <p className="text-xl font-semibold text-ink">{t.panes.emptyTitle}</p>
        <p className="mx-auto max-w-sm text-ink-2">{t.panes.emptyBody}</p>
      </div>
    )
  }

  return (
    <div className="flex max-w-[68ch] flex-col gap-5 text-lg leading-[1.7] text-ink lg:text-xl lg:leading-[1.7]">
      {segments.map((segment) => (
        <div key={segment.id} className="flex flex-col gap-5">
          <div lang={segment.language} className="contents">
            <Paragraphs
              text={segment.versions[level] ?? ''}
              highlight={reading?.segmentId === segment.id ? reading : null}
            />
          </div>
          {segment.incomplete && <p className="text-sm text-ink-3">{t.panes.dropped}</p>}
        </div>
      ))}

      {generating && (
        <p role="status" className="text-sm text-ink-3 italic">
          {t.levelPicker.generating(t.levels[level].name)}
        </p>
      )}

      {recording && (
        <div className="flex flex-col gap-5">
          {live.edited && (
            <div lang={live.language ?? undefined} className="contents">
              <Paragraphs text={live.edited} />
            </div>
          )}
          <p className="text-sm text-ink-3 italic">{liveNote(live, t)}</p>
        </div>
      )}
    </div>
  )
}

function OriginalText({ segments, live }: { segments: Segment[]; live: LiveText }) {
  const t = useT()
  const recording = live.status !== 'idle'
  if (segments.length === 0 && !recording) {
    return <p className="text-ink-3">{t.panes.emptySaid}</p>
  }
  // Of the recording under way or, after it, the last one.
  const language = recording ? live.language : segments.at(-1)?.language
  return (
    <div className="flex flex-col gap-4 text-base leading-relaxed text-ink-2">
      {segments.map((segment) => (
        <p key={segment.id} lang={segment.language}>
          {segment.rawTranscript}
        </p>
      ))}
      {recording && (live.finals.length > 0 || live.partial) && (
        <p lang={live.language ?? undefined}>
          {live.finals.join(' ')} <span className="text-ink-3">{live.partial}</span>
        </p>
      )}
      {language && <p className="text-sm text-ink-3">{t.panes.spoken[language]}</p>}
    </div>
  )
}
