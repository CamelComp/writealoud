import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ticks } from './scale'

// The overview's charts. Each is one series in the accent color, drawn at the width it has so its
// text keeps its size, and stands next to a table with the same numbers.

const AXIS = 'fill-ink-3 text-[12px] tabular-nums'
const ROW = 40
/** Room under the plot for the values of the axis and its name. */
const FOOT = 40

function Chart({
  label,
  height,
  children,
}: {
  label: string
  height: number
  children: (width: number) => ReactNode
}) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)))
    observer.observe(box.current!)
    return () => observer.disconnect()
  }, [])
  return (
    <div ref={box} style={{ height }}>
      {width > 0 && (
        <svg role="img" aria-label={label} width={width} height={height} className="block">
          {children(width)}
        </svg>
      )}
    </div>
  )
}

export interface Bar {
  /** What the axis says under it. */
  name: string
  value: number
  /** All about it, shown while the pointer is over it. */
  detail: string
}

/** One bar for each day or week, in order. */
export function TimeBars({
  label,
  unit,
  hint,
  bars,
  whole = false,
  format,
}: {
  label: string
  unit: string
  /** Where the detail of a bar shows, before there is one. */
  hint: string
  bars: Bar[]
  whole?: boolean
  format: (value: number) => string
}) {
  const [over, setOver] = useState<number | null>(null)
  const height = 220
  const top = 10
  const floor = height - 24
  const values = ticks(Math.max(...bars.map((bar) => bar.value)), whole)
  const y = (value: number) => floor - (value / values[values.length - 1]) * (floor - top)
  return (
    <div>
      <div className="flex flex-wrap justify-between gap-x-4 text-sm">
        <span className="text-ink-3">{unit}</span>
        {/* The table says the same; this line is for the pointer. */}
        <span aria-hidden className="text-ink-2 tabular-nums">
          {over === null ? hint : bars[over].detail}
        </span>
      </div>
      <Chart label={label} height={height}>
        {(width) => {
          const left = 12 + 7 * Math.max(...values.map((value) => format(value).length))
          const slot = (width - left) / bars.length
          const thick = Math.max(1, Math.min(24, slot - 2))
          const every = Math.ceil(bars.length / Math.max(1, Math.floor((width - left) / 80)))
          return (
            <g onPointerLeave={() => setOver(null)}>
              {values.map((value) => (
                <g key={value}>
                  <line x1={left} x2={width} y1={y(value)} y2={y(value)} className="stroke-line" />
                  <text x={left - 6} y={y(value) + 4} textAnchor="end" className={AXIS}>
                    {format(value)}
                  </text>
                </g>
              ))}
              {bars.map((bar, n) => {
                const x = left + slot * n
                return (
                  <g key={bar.name} onPointerEnter={() => setOver(n)}>
                    <rect x={x} y={0} width={slot} height={floor} fill="transparent" />
                    {bar.value > 0 && (
                      <path
                        d={column(x + (slot - thick) / 2, y(bar.value), thick, floor)}
                        className={over === n ? 'fill-accent-strong' : 'fill-accent'}
                      />
                    )}
                    {n % every === 0 && (
                      <text
                        x={n === 0 ? left : Math.min(x + slot / 2, width - 28)}
                        y={height - 6}
                        textAnchor={n === 0 ? 'start' : 'middle'}
                        className={AXIS}
                      >
                        {bar.name}
                      </text>
                    )}
                  </g>
                )
              })}
            </g>
          )
        }}
      </Chart>
    </div>
  )
}

/** A bar with a rounded top that stands on the floor. */
function column(x: number, y: number, width: number, floor: number): string {
  const r = Math.min(4, width / 2, floor - y)
  return `M${x},${floor}V${y + r}q0,${-r} ${r},${-r}h${width - 2 * r}q${r},0 ${r},${r}V${floor}z`
}

export interface Row {
  name: string
  /** Null: too few to say; `empty` takes the mark's place. */
  value: number | null
  low?: number | null
  high?: number | null
}

/** One line for each row: a bar from zero, or a dot at the middle over the range around it. */
export function Rows({
  label,
  unit,
  rows,
  empty,
  max,
  whole = false,
  as,
  format,
}: {
  label: string
  /** What the axis counts, in what unit. */
  unit: string
  rows: Row[]
  empty: string
  /** Where the axis ends. By default, a round value past the largest. */
  max?: number
  whole?: boolean
  as: 'bar' | 'range'
  format: (value: number) => string
}) {
  const largest = Math.max(...rows.map((row) => Math.max(row.value ?? 0, row.high ?? 0)))
  const values = ticks(max ?? largest, whole)
  const end = max ?? values[values.length - 1]
  const height = rows.length * ROW + FOOT
  return (
    <Chart label={label} height={height}>
      {(width) => {
        const left = Math.min(150, width * 0.38)
        const right = 44
        const x = (value: number) => left + (value / end) * (width - left - right)
        const floor = rows.length * ROW
        return (
          <>
            {values
              .filter((value) => value <= end)
              .map((value) => (
                <g key={value}>
                  <line x1={x(value)} x2={x(value)} y1={0} y2={floor} className="stroke-line" />
                  <text x={x(value)} y={floor + 15} textAnchor="middle" className={AXIS}>
                    {format(value)}
                  </text>
                </g>
              ))}
            <text x={left} y={height - 6} className={AXIS}>
              {unit}
            </text>
            {rows.map(({ name, value, low, high }, n) => {
              const y = n * ROW + ROW / 2
              const from = low ?? value
              const to = high ?? value
              return (
                <g key={name}>
                  <text x={0} y={y + 4} className="fill-ink-2 text-[13px]">
                    {name}
                  </text>
                  {value === null || from === null || to === null ? (
                    <text x={left + 6} y={y + 4} className="fill-ink-3 text-[13px]">
                      {empty}
                    </text>
                  ) : as === 'bar' ? (
                    <>
                      {value > 0 && (
                        <rect
                          x={left}
                          y={y - 8}
                          width={Math.max(2, x(value) - left)}
                          height={16}
                          rx={Math.min(4, (x(value) - left) / 2)}
                          className="fill-accent"
                        />
                      )}
                      <text
                        x={x(value) + 6}
                        y={y + 4}
                        className="fill-ink text-[13px] tabular-nums"
                      >
                        {format(value)}
                      </text>
                    </>
                  ) : (
                    <>
                      <line
                        x1={x(from)}
                        x2={x(to)}
                        y1={y}
                        y2={y}
                        strokeWidth={6}
                        strokeLinecap="round"
                        className="stroke-accent/30"
                      />
                      <circle
                        cx={x(value)}
                        cy={y}
                        r={6}
                        strokeWidth={2}
                        className="fill-accent stroke-surface"
                      />
                      <text
                        x={x(value)}
                        y={y - 10}
                        textAnchor="middle"
                        className="fill-ink text-[13px] tabular-nums"
                      >
                        {format(value)}
                      </text>
                    </>
                  )}
                </g>
              )
            })}
          </>
        )
      }}
    </Chart>
  )
}
