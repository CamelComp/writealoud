import { useEffect, useRef } from 'react'
import { paragraphsOf } from '../listen/sentences'

/** A stretch of one paragraph to highlight (the sentence being read aloud). */
export interface Highlight {
  paragraph: number
  start: number
  end: number
}

/** Text split on blank lines into paragraphs. */
export function Paragraphs({
  text,
  className = '',
  highlight = null,
}: {
  text: string
  className?: string
  highlight?: Highlight | null
}) {
  return (
    <>
      {paragraphsOf(text).map((paragraph, i) => (
        <p key={i} className={className}>
          {highlight?.paragraph === i ? (
            <>
              {paragraph.slice(0, highlight.start)}
              <Mark key={`${highlight.start}-${highlight.end}`}>
                {paragraph.slice(highlight.start, highlight.end)}
              </Mark>
              {paragraph.slice(highlight.end)}
            </>
          ) : (
            paragraph
          )}
        </p>
      ))}
    </>
  )
}

/** The sentence being read: tinted and underlined (not by color alone), kept in view. */
function Mark({ children }: { children: string }) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ref.current?.scrollIntoView?.({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' })
  }, [children])
  return (
    <mark
      ref={ref}
      className="rounded-sm bg-accent-soft text-ink underline decoration-accent decoration-2 underline-offset-4 [box-decoration-break:clone] [-webkit-box-decoration-break:clone]"
    >
      {children}
    </mark>
  )
}
