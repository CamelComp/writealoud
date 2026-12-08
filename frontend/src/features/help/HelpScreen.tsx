import { LEVELS } from '../write/levels'

export function HelpScreen() {
  return (
    <main id="main" className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-bold tracking-tight">How WriteAloud works</h1>
      <ol className="mt-6 flex max-w-prose list-decimal flex-col gap-3 pl-5 text-lg leading-relaxed text-ink">
        <li>Choose how much the AI may change your text.</li>
        <li>
          Press the red microphone (or <kbd className="font-semibold">Alt</kbd> +{' '}
          <kbd className="font-semibold">R</kbd>) and speak naturally. Pauses are fine.
        </li>
        <li>
          Your words appear on the left, under <strong>What you said</strong>. After each pause, the
          AI cleans them up on the right, under <strong>Edited text</strong>.
        </li>
        <li>
          Press the microphone again to stop. Record again to add more; what you already wrote stays
          as it is.
        </li>
      </ol>

      <h2 className="mt-10 text-lg font-semibold">The three levels</h2>
      <dl className="mt-3 flex max-w-prose flex-col gap-4">
        {LEVELS.map((level) => (
          <div key={level.value}>
            <dt className="font-semibold">{level.name}</dt>
            <dd className="text-ink-2">{level.detail}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-6 max-w-prose text-ink-2">
        At every level, the AI never adds ideas and never removes anything you said. Your audio is
        not stored.
      </p>
    </main>
  )
}
