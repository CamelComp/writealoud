import type { Provider } from '../../dictation/useProviders'
import type { StaffAddress } from '../address'
import { addUp, type Costs, type Sum, type Use } from './api'

// The services behind the use: one line for each provider and model, under a name people know.

export type Kind = Use['service']

/** Speech, the first kind, is not written in the address. */
export const EDITING = 'editing'

export const readKind = ({ filters }: StaffAddress): Kind =>
  filters.get('service') === EDITING ? 'llm' : 'asr'

export interface ServiceLine {
  /** The provider and the model. */
  id: string
  name: string
  /** What participants get. Only the model it has now, not an older one of the same provider. */
  isDefault: boolean
  /** Switched off on the server. */
  disabled: boolean
  use: Sum
}

const COMPANIES: Record<string, string> = {
  elevenlabs: 'ElevenLabs',
  assemblyai: 'AssemblyAI',
  openai: 'OpenAI',
  anthropic: 'Anthropic',
}

/** Models the server can be set to besides its present one, which it names itself. */
const OTHER_MODELS: Record<string, string> = { scribe_v2_realtime: 'Scribe v2 Realtime' }

/** Speech use is kept as "provider/model"; the list of providers has the model alone. */
const modelOf = ({ provider, model }: Use) =>
  model.startsWith(`${provider}/`) ? model.slice(provider.length + 1) : model

const idOf = (row: Use) => `${row.provider} ${modelOf(row)}`

function nameOf(provider: string, model: string, label?: string): string {
  const company = COMPANIES[provider] ?? provider
  const name = label ?? OTHER_MODELS[model] ?? model
  // The server's own names have the company or not; the fakes have none.
  return name.startsWith(company) || (label && !COMPANIES[provider]) ? name : `${company} ${name}`
}

const NO_USE: Omit<Sum, 'service' | 'provider' | 'model'> = {
  ...{ day: '', origin: 'dictation', uses: 0, cost_usd: 0, unpriced: 0, unmeasured: 0 },
  ...{ guests: 0, cancelled: 0, failed: 0, audio_ms: 0, input_tokens: 0, output_tokens: 0 },
  recorded: 0,
}

/** The lines of one kind of service, dearest first: every provider the server knows, used or not,
    and every other model with some use. A fake is there only if it was used. */
export function byService({ rows, services }: Costs, kind: Kind): ServiceLine[] {
  const known = services[kind].providers
  const used = addUp(rows.filter(isOf(kind)), idOf)
  const unused = known
    .filter(({ id, model }) => id !== 'fake' && !used.some((row) => idOf(row) === `${id} ${model}`))
    .map(({ id, model }): Sum => ({ ...NO_USE, service: kind, provider: id, model }))
  // In the server's order while nothing else tells them apart.
  const place = (row: Use) => {
    const n = known.findIndex(({ id }) => id === row.provider)
    return n < 0 ? known.length : n
  }
  return [...used, ...unused]
    .sort((a, b) => b.cost_usd - a.cost_usd || b.uses - a.uses || place(a) - place(b))
    .map((use) => lineOf(use, services[kind]))
}

/** All the use of one kind of service. */
export function totalOf({ rows }: Costs, kind: Kind): Sum {
  const [total] = addUp(rows.filter(isOf(kind)), () => '')
  return total ?? { ...NO_USE, service: kind, provider: '', model: '' }
}

/** The same lines for each day, only the ones with use. */
export function byDay({ rows, services }: Costs, kind: Kind): ServiceLine[] {
  return addUp(rows.filter(isOf(kind)), (row) => `${row.day} ${idOf(row)}`).map((use) =>
    lineOf(use, services[kind]),
  )
}

const isOf = (kind: Kind) => (row: Use) => row.service === kind

function lineOf(use: Sum, { default: chosen, providers }: Costs['services'][Kind]): ServiceLine {
  const model = modelOf(use)
  const now: Provider | undefined = providers.find(
    (one) => one.id === use.provider && one.model === model,
  )
  return {
    id: idOf(use),
    name: nameOf(use.provider, model, now?.label),
    isDefault: now !== undefined && now.id === chosen,
    disabled: now !== undefined && !now.enabled,
    use,
  }
}

/** What an hour of audio cost; null when that is not known for every use. */
export function costPerHour({ cost_usd, audio_ms, unpriced, unmeasured }: Use): number | null {
  if (!audio_ms || unpriced + unmeasured > 0) return null
  return (cost_usd * 3_600_000) / audio_ms
}
