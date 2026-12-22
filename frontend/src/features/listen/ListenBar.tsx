import { Pause, Play, Square, Volume2 } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useT } from '../../app/i18n'
import { RATES, type Rate, type ReadAloud } from './useReadAloud'

/** The player, a slim row on top of the dock while the text is being read aloud. */
export function ListenBar({ listen }: { listen: ReadAloud }) {
  const t = useT()
  const toggle = useRef<HTMLButtonElement>(null)
  const paused = listen.status === 'paused'

  // Listen was just pressed and has gone: keep the keyboard focus on the player.
  useEffect(() => {
    const active = document.activeElement
    if (!active || active === document.body) toggle.current?.focus()
  }, [])

  return (
    <div
      role="group"
      aria-label={t.listen.controls}
      className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-4 py-1.5 sm:px-6"
    >
      <Volume2 aria-hidden className="hidden size-4.5 shrink-0 text-accent sm:block" />
      <p className="flex min-w-0 flex-1 items-baseline gap-2 text-sm text-ink-2">
        <span role="status" className="font-semibold whitespace-nowrap text-ink">
          {paused ? t.listen.paused : t.listen.reading}
        </span>
        {/* Phones get the short form; the full one is still read out. */}
        <span className="sr-only truncate text-xs tabular-nums sm:not-sr-only">
          {t.listen.progress(listen.index + 1, listen.total)}
        </span>
        <span aria-hidden className="text-xs tabular-nums sm:hidden">
          {listen.index + 1}/{listen.total}
        </span>
      </p>
      <div className="flex items-center gap-1">
        <BarButton
          ref={toggle}
          Icon={paused ? Play : Pause}
          label={paused ? t.listen.resume : t.listen.pause}
          onClick={paused ? listen.resume : listen.pause}
        />
        <BarButton Icon={Square} label={t.listen.stop} onClick={listen.stop} />
        <label className="ml-1 flex items-center gap-2 text-sm font-medium text-ink-2">
          <span className="hidden sm:inline">{t.listen.speed}</span>
          <select
            value={listen.rate}
            onChange={(event) => listen.setRate(Number(event.target.value) as Rate)}
            aria-label={t.listen.speed}
            className="h-9 rounded-lg border border-line-strong bg-surface px-2 text-sm text-ink"
          >
            {RATES.map((rate) => (
              <option key={rate} value={rate}>
                {t.listen.rate(rate)}
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  )
}

function BarButton({
  Icon,
  label,
  onClick,
  ref,
}: {
  Icon: typeof Play
  label: string
  onClick: () => void
  ref?: React.Ref<HTMLButtonElement>
}) {
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      title={label}
      className="flex h-9 items-center gap-2 rounded-lg px-2 text-sm font-medium whitespace-nowrap text-ink-2 transition-colors duration-150 hover:bg-sunken hover:text-ink lg:px-3"
    >
      <Icon aria-hidden className="size-4.5 shrink-0" />
      <span className="sr-only lg:not-sr-only">{label}</span>
    </button>
  )
}
