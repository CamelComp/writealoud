import { useT } from '../../app/i18n'
import { LEVELS } from '../write/levels'

export function HelpScreen() {
  const t = useT()
  return (
    <main id="main" className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-bold tracking-tight">{t.help.title}</h1>
      <ol className="mt-6 flex max-w-prose list-decimal flex-col gap-3 pl-5 text-lg leading-relaxed text-ink">
        {t.help.steps.map((step, i) => (
          <li key={i}>{step}</li>
        ))}
      </ol>

      <h2 className="mt-10 text-lg font-semibold">{t.help.levels}</h2>
      <dl className="mt-3 flex max-w-prose flex-col gap-4">
        {LEVELS.map((level) => (
          <div key={level}>
            <dt className="font-semibold">{t.levels[level].name}</dt>
            <dd className="text-ink-2">{t.levels[level].detail}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-6 max-w-prose text-ink-2">{t.help.promise}</p>
    </main>
  )
}
