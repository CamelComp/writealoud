import { FlaskConical } from 'lucide-react'
import { useStaffT } from './messages'
import { SECONDARY } from './ui'

/** Says which study is on the page, for who may see both, and changes it. */
export function ExamplesNote({
  examples,
  onShow,
}: {
  examples: boolean
  onShow: (examples: boolean) => void
}) {
  const t = useStaffT().examples
  return (
    <section
      aria-labelledby="examples-title"
      className={`mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl px-4 py-3 text-sm ${
        examples ? 'bg-accent-soft' : 'border border-line'
      }`}
    >
      {examples && <FlaskConical aria-hidden className="size-5 shrink-0 text-accent-strong" />}
      <div className="min-w-56 flex-1">
        <h2 id="examples-title" className="font-semibold">
          {examples ? t.title : t.real}
        </h2>
        {examples && <p className="text-ink-2">{t.note}</p>}
      </div>
      <button type="button" onClick={() => onShow(!examples)} className={SECONDARY}>
        {examples ? t.showReal : t.show}
      </button>
    </section>
  )
}
