import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLook } from '../../app/look'
import { liveNote, useFollowScroll, type LiveText } from './liveText'
import { StenoPage } from './StenoPanes'
import { Paragraphs } from './Paragraphs'
import type { Segment } from './useDocumentDraft'
import { useMediaQuery } from './useMediaQuery'

export type { LiveText }

type Pane = 'edited' | 'original'

export function TextPanes({ segments, live }: { segments: Segment[]; live: LiveText }) {
  const narrow = useMediaQuery('(max-width: 767px)')
  const look = useLook()
  // Steno is one page split by a rule; Classic has two boxes.
  const steno = look === 'steno'
  const [tab, setTab] = useState<Pane>('edited')
  const [unseen, setUnseen] = useState(false)
  const originalLength = segments.length + live.finals.length + live.partial.length

  // On a phone only one pane shows: mark the hidden "What you said" tab when it changes.
  const lastLength = useRef(originalLength)
  useEffect(() => {
    if (originalLength !== lastLength.current && narrow && tab === 'edited') setUnseen(true)
    lastLength.current = originalLength
  }, [originalLength, narrow, tab])

  const editedPane = <EditedText segments={segments} live={live} />
  const originalPane = <OriginalText segments={segments} live={live} />

  if (!narrow && steno) return <StenoPage segments={segments} live={live} view="both" />

  if (!narrow) {
    return (
      <div className="grid min-h-0 flex-1 grid-cols-5 gap-5">
        {/* Always: what was said on the left, what it became on the right. */}
        <PaneFrame title="What you said" id="pane-original" className="col-span-2" muted>
          {originalPane}
        </PaneFrame>
        <PaneFrame title="Edited text" id="pane-edited" className="col-span-3">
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
        aria-label="Text versions"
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
            {pane === 'edited' ? 'Edited' : 'What you said'}
            {pane === 'original' && unseen && (
              <>
                <span aria-hidden className="absolute top-2 ml-1 size-1.5 rounded-full bg-accent" />
                <span className="sr-only"> (updated)</span>
              </>
            )}
          </button>
        ))}
      </div>
      {steno ? (
        <div className="mt-3 flex min-h-0 flex-1 flex-col">
          <StenoPage
            segments={segments}
            live={live}
            view={tab}
            id={`pane-${tab}`}
            role="tabpanel"
            labelledBy={`tab-${tab}`}
          />
        </div>
      ) : (
        <PaneFrame
          id={`pane-${tab}`}
          role="tabpanel"
          labelledBy={`tab-${tab}`}
          className="mt-3 flex-1"
          muted={tab === 'original'}
        >
          {tab === 'edited' ? editedPane : originalPane}
        </PaneFrame>
      )}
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
  children,
}: {
  title?: string
  id: string
  role?: string
  labelledBy?: string
  className?: string
  muted?: boolean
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
      {title && (
        <h2
          id={`${id}-title`}
          className="px-6 pt-5 text-sm font-semibold text-ink-2 lg:px-8 lg:pt-6"
        >
          {title}
        </h2>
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

function EditedText({ segments, live }: { segments: Segment[]; live: LiveText }) {
  const recording = live.status !== 'idle'

  if (segments.length === 0 && !recording) {
    return (
      <div className="flex h-full min-h-40 flex-col justify-center gap-2 text-center">
        <p className="text-xl font-semibold text-ink">Your text will appear here.</p>
        <p className="mx-auto max-w-sm text-ink-2">
          Choose how much the AI may change, press the microphone and speak. Pause whenever you
          like.
        </p>
      </div>
    )
  }

  return (
    <div className="flex max-w-[68ch] flex-col gap-5 text-lg leading-[1.7] text-ink lg:text-xl lg:leading-[1.7]">
      {segments.map((segment) => (
        <div key={segment.id} className="flex flex-col gap-5">
          <Paragraphs text={segment.aiText} />
          {segment.incomplete && (
            <p className="text-sm text-ink-3">
              The connection dropped here, so this part may not be fully edited.
            </p>
          )}
        </div>
      ))}

      {recording && (
        <div className="flex flex-col gap-5">
          {live.edited && <Paragraphs text={live.edited} />}
          <p className="text-sm text-ink-3 italic">{liveNote(live)}</p>
        </div>
      )}
    </div>
  )
}

function OriginalText({ segments, live }: { segments: Segment[]; live: LiveText }) {
  const recording = live.status !== 'idle'
  if (segments.length === 0 && !recording) {
    return <p className="text-ink-3">Your exact words appear here as you speak.</p>
  }
  return (
    <div className="flex flex-col gap-4 text-base leading-relaxed text-ink-2">
      {segments.map((segment) => (
        <p key={segment.id}>{segment.rawTranscript}</p>
      ))}
      {recording && (live.finals.length > 0 || live.partial) && (
        <p>
          {live.finals.join(' ')} <span className="text-ink-3">{live.partial}</span>
        </p>
      )}
    </div>
  )
}
