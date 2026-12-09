import type { ReactNode } from 'react'
import { useT } from '../../app/i18n'
import { liveNote, useFollowScroll, type LiveText } from './liveText'
import { Paragraphs } from './Paragraphs'
import type { Segment } from './useDocumentDraft'

// Steno look: the text on a stenographer's pad, the page split in two by one rule that runs top to
// bottom. Each recording is one row, so what was said lines up with the paragraph it became.
// "both" is the desktop view (said | rule | edited); on a phone each tab shows one side by the rule.

export type PadView = 'both' | 'edited' | 'original'

const COLUMNS: Record<PadView, string> = {
  both: 'grid-cols-[minmax(0,1fr)_3rem_minmax(0,1fr)]',
  edited: 'grid-cols-[1.75rem_minmax(0,1fr)]',
  original: 'grid-cols-[1.75rem_minmax(0,1fr)]',
}

const SAID = 'text-base leading-relaxed text-ink-2'
const EDITED =
  'flex max-w-[68ch] flex-col gap-5 text-lg leading-[1.7] text-ink lg:text-xl lg:leading-[1.7]'

export function StenoPage({
  segments,
  live,
  view,
  id,
  role,
  labelledBy,
}: {
  segments: Segment[]
  live: LiveText
  view: PadView
  id?: string
  role?: string
  labelledBy?: string
}) {
  const t = useT()
  const scroller = useFollowScroll<HTMLDivElement>()
  const recording = live.status !== 'idle'
  const cols = COLUMNS[view]
  const rows: ReactNode[] = []

  if (segments.length === 0 && !recording) {
    rows.push(
      <Row key="empty" view={view} cols={cols}>
        {{
          said: <p className="text-ink-3">{t.panes.emptySaid}</p>,
          edited: (
            <div className="flex flex-col gap-2">
              <p className="text-xl font-extrabold text-ink">{t.panes.emptyTitle}</p>
              <p className="max-w-md text-ink-2">{t.panes.emptyBody}</p>
            </div>
          ),
        }}
      </Row>,
    )
  }

  segments.forEach((segment, i) => {
    const n = i + 1
    rows.push(
      <Row key={segment.id} view={view} cols={cols}>
        {{
          said: (
            <p className={SAID}>
              <span className="sr-only">{t.panes.saidOf(n)}</span>
              {segment.rawTranscript}
            </p>
          ),
          edited: (
            <div className={EDITED}>
              <span className="sr-only">{t.panes.editedOf(n)}</span>
              <Paragraphs text={segment.aiText} />
              {segment.incomplete && <p className="text-sm text-ink-3">{t.panes.dropped}</p>}
            </div>
          ),
        }}
      </Row>,
    )
  })

  if (recording) {
    rows.push(
      <Row key="live" view={view} cols={cols}>
        {{
          said: (
            <p className={SAID}>
              {live.finals.join(' ')} <span className="text-ink-3">{live.partial}</span>
            </p>
          ),
          edited: (
            <div className={EDITED}>
              {live.edited && <Paragraphs text={live.edited} />}
              <p className="text-sm text-ink-3 italic">{liveNote(live, t)}</p>
            </div>
          ),
        }}
      </Row>,
    )
  } else if (segments.length > 0) {
    rows.push(
      <Row key="next" view={view} cols={cols} hidden>
        {{
          said: null,
          edited: <p className="pt-0.5 text-sm text-ink-3">{t.panes.addMore}</p>,
        }}
      </Row>,
    )
  }

  return (
    <section
      id={id}
      role={role}
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : t.panes.yourText}
      className="flex min-h-0 flex-1 flex-col"
    >
      {view === 'both' && (
        <div className={`grid ${cols} border-b-4 border-double border-accent pb-2`}>
          <h2 className="text-sm font-extrabold text-ink-2">{t.panes.said}</h2>
          <span aria-hidden />
          <h2 className="text-sm font-extrabold text-ink">{t.panes.edited}</h2>
        </div>
      )}
      <div
        ref={scroller}
        tabIndex={0}
        aria-label={view === 'both' ? t.panes.byRecording : undefined}
        className="min-h-0 flex-1 overflow-y-auto pt-5 pb-6 focus-visible:outline-offset-[-2px]"
      >
        <div className="relative min-h-full">
          {/* The pad's centre rule runs the full height of the page, not only past the text. */}
          <span
            aria-hidden
            className={`pointer-events-none absolute -top-5 -bottom-6 w-0.5 -translate-x-1/2 bg-accent ${
              view === 'both' ? 'left-1/2' : 'left-[0.875rem]'
            }`}
          />
          <ol className="relative flex flex-col">{rows}</ol>
        </div>
      </div>
    </section>
  )
}

function Row({
  view,
  cols,
  hidden = false,
  children,
}: {
  view: PadView
  cols: string
  hidden?: boolean
  children: { said: ReactNode; edited: ReactNode }
}) {
  return (
    <li aria-hidden={hidden || undefined} className={`grid ${cols}`}>
      {view === 'both' && <div className="pb-8">{children.said}</div>}
      <div aria-hidden />
      <div className="pb-8">{view === 'original' ? children.said : children.edited}</div>
    </li>
  )
}
