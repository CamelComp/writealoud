import { useId, useState, type ReactNode } from 'react'

const WIDTH = 288
const EDGE = 8

/** Text with more to say about it: a dark tooltip on hover, on keyboard focus and on touch. The
    dotted underline says it is there. It is placed on the window, so a table does not cut it. */
export function Hint({ text, children }: { text: ReactNode; children: ReactNode }) {
  const id = useId()
  const [place, setPlace] = useState<{ left: number; top?: number; bottom?: number } | null>(null)
  const show = (button: Element) => {
    const { left, right, top, bottom } = button.getBoundingClientRect()
    const furthest = document.documentElement.clientWidth - WIDTH - EDGE
    setPlace({
      left: Math.max(EDGE, Math.min((left + right - WIDTH) / 2, furthest)),
      ...(bottom > window.innerHeight * 0.7
        ? { bottom: window.innerHeight - top }
        : { top: bottom }),
    })
  }
  const hide = () => setPlace(null)
  return (
    <span
      onPointerEnter={(event) => show(event.currentTarget)}
      onPointerLeave={hide}
      onWheel={hide}
      onKeyDown={(event) => event.key === 'Escape' && hide()}
    >
      <button
        type="button"
        aria-describedby={place ? id : undefined}
        onFocus={(event) => show(event.currentTarget)}
        onBlur={hide}
        className="cursor-help underline decoration-ink-3 decoration-dotted underline-offset-4"
      >
        {children}
      </button>
      {place && (
        // The padding joins it to the text, so the pointer can go from one to the other.
        <span style={{ ...place, width: WIDTH }} className="fixed z-30 block py-1.5">
          <span
            id={id}
            role="tooltip"
            className="block rounded-lg bg-ink px-3 py-2 text-left text-sm font-normal whitespace-normal text-white shadow-lg"
          >
            {text}
          </span>
        </span>
      )}
    </span>
  )
}
