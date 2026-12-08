/** Sound-wave mark: seven bars, tallest in the middle. */
export function LogoMark({ className = '' }: { className?: string }) {
  const bars = [6, 12, 20, 28, 20, 12, 6]
  return (
    <svg viewBox="0 0 36 32" aria-hidden className={className} fill="currentColor">
      {bars.map((height, i) => (
        <rect key={i} x={i * 5 + 1} y={(32 - height) / 2} width="3" height={height} rx="1.5" />
      ))}
    </svg>
  )
}
