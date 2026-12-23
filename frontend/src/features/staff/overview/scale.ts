/** Round values from 0 up to at least `max`, about four steps apart. Whole numbers when asked. */
export function ticks(max: number, whole = false): number[] {
  if (!(max > 0)) return [0, 1]
  const rough = max / 4
  const power = 10 ** Math.floor(Math.log10(rough))
  let step = [1, 2, 5, 10].map((n) => n * power).find((n) => n >= rough * 0.999) ?? 10 * power
  if (whole) step = Math.max(1, Math.round(step))
  const count = Math.ceil(max / step - 1e-9)
  return Array.from({ length: count + 1 }, (_, n) => Number((n * step).toPrecision(12)))
}
