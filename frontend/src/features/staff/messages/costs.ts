import { useContext } from 'react'
import { LocaleContext, type Locale } from '../../../app/i18n'

// Texts of the use and cost of the services.

const en = {
  title: 'Costs',
  intro:
    'What the speech recognition and text editing services were used for, guests included. Costs are always estimated, from the prices on the server; the bill is the service’s own.',
  period: 'Period',
  periods: { week: 'This week', month: 'This month', lastMonth: 'Last month' },
  from: 'From',
  to: 'To',
  zone: (zone: string) => `Days are in your time zone: ${zone}. Weeks start on Monday.`,
  invalid:
    'The price table on the server (USAGE_PRICES) cannot be read, so new uses have no cost. The server’s log says the same at startup.',
  noPrice: (models: string) =>
    `No price for: ${models}. Their use is here, their cost is not. Prices are set on the server, in USAGE_PRICES, and count from then on.`,
  inPeriod: 'Estimated cost in the period',
  thisMonth: 'Estimated cost this month so far',
  audio: 'Minutes of audio sent',
  edits: 'Text edits',
  empty: 'The services were not used in this period.',
  noCost: 'Cost not known',
  missing: (n: string) => `${n} without a known cost`,
  perDay: 'Estimated cost per day',
  chart: 'Estimated cost per day, in US dollars. The table of each day has the numbers.',
  unit: 'US dollars',
  hint: 'Point at a bar for its numbers',
  detail: (day: string, cost: string, uses: string) => `${day}: ${cost}, ${uses} uses`,
  oneDay: 'Not enough data for a chart: fewer than two days with a cost.',
  withWhat: 'With what',
  unmeasuredNote:
    'An edit that was cut short or failed may have been charged, but the service does not say how much. It counts as a use without a known cost, so the real cost can be higher.',
  eachDay: 'Each day in detail',
  day: 'Day',
  service: 'Service',
  model: 'Model',
  origin: 'For',
  uses: 'Uses',
  guests: 'By guests',
  cut: 'Cut short or failed',
  minutes: 'Minutes of audio',
  tokensIn: 'Tokens in',
  tokensOut: 'Tokens out',
  cost: 'Estimated cost',
  total: 'Total',
  services: { asr: 'Speech recognition', llm: 'Text editing' },
  origins: { dictation: 'A recording', level: 'Another level' },
}

export type CostsMessages = typeof en

const fr: CostsMessages = {
  title: 'Coûts',
  intro:
    'À quoi ont servi les services de reconnaissance vocale et de révision de texte, visiteurs compris. Les coûts sont toujours estimés, d’après les prix du serveur ; la facture est celle du service.',
  period: 'Période',
  periods: { week: 'Cette semaine', month: 'Ce mois-ci', lastMonth: 'Le mois dernier' },
  from: 'Du',
  to: 'Au',
  zone: (zone) => `Jours dans votre fuseau horaire : ${zone}. Les semaines commencent le lundi.`,
  invalid:
    'La table des prix du serveur (USAGE_PRICES) est illisible : les nouvelles utilisations n’ont pas de coût. Le journal du serveur le dit aussi au démarrage.',
  noPrice: (models) =>
    `Pas de prix pour : ${models}. Leur utilisation est ici, pas leur coût. Les prix se règlent sur le serveur, dans USAGE_PRICES, et comptent à partir de ce moment.`,
  inPeriod: 'Coût estimé de la période',
  thisMonth: 'Coût estimé ce mois-ci',
  audio: 'Minutes d’audio envoyées',
  edits: 'Révisions de texte',
  empty: 'Les services n’ont pas été utilisés pendant cette période.',
  noCost: 'Coût inconnu',
  missing: (n) => `${n} sans coût connu`,
  perDay: 'Coût estimé par jour',
  chart:
    'Coût estimé par jour, en dollars américains. Le tableau de chaque jour donne les nombres.',
  unit: 'Dollars américains',
  hint: 'Pointez une barre pour voir ses nombres',
  detail: (day, cost, uses) => `${day} : ${cost}, ${uses} utilisations`,
  oneDay: 'Données insuffisantes pour un graphique : moins de deux jours avec un coût.',
  withWhat: 'Avec quoi',
  unmeasuredNote:
    'Une révision interrompue ou échouée a pu être facturée, mais le service ne dit pas combien. Elle compte comme une utilisation sans coût connu : le coût réel peut donc être plus élevé.',
  eachDay: 'Chaque jour en détail',
  day: 'Jour',
  service: 'Service',
  model: 'Modèle',
  origin: 'Pour',
  uses: 'Utilisations',
  guests: 'Par des visiteurs',
  cut: 'Interrompues ou échouées',
  minutes: 'Minutes d’audio',
  tokensIn: 'Jetons en entrée',
  tokensOut: 'Jetons en sortie',
  cost: 'Coût estimé',
  total: 'Total',
  services: { asr: 'Reconnaissance vocale', llm: 'Révision du texte' },
  origins: { dictation: 'Un enregistrement', level: 'Un autre niveau' },
}

const pt: CostsMessages = {
  title: 'Custos',
  intro:
    'Para que foram usados os serviços de reconhecimento de fala e de edição de texto, visitantes incluídos. O custo é sempre estimado, pelos preços do servidor; a conta de verdade é a do serviço.',
  period: 'Período',
  periods: { week: 'Esta semana', month: 'Este mês', lastMonth: 'Mês passado' },
  from: 'De',
  to: 'Até',
  zone: (zone) => `Dias no seu fuso: ${zone}. As semanas começam na segunda.`,
  invalid:
    'A tabela de preços do servidor (USAGE_PRICES) não pode ser lida, então os usos novos ficam sem custo. O log do servidor diz o mesmo na partida.',
  noPrice: (models) =>
    `Falta o preço de: ${models}. O uso está aqui, o custo não. Os preços ficam no servidor, em USAGE_PRICES, e valem a partir daí.`,
  inPeriod: 'Custo estimado no período',
  thisMonth: 'Custo estimado neste mês até agora',
  audio: 'Minutos de áudio enviados',
  edits: 'Edições de texto',
  empty: 'Os serviços não foram usados neste período.',
  noCost: 'Custo desconhecido',
  missing: (n) => `${n} sem custo conhecido`,
  perDay: 'Custo estimado por dia',
  chart: 'Custo estimado por dia, em dólares americanos. A tabela de cada dia tem os números.',
  unit: 'Dólares americanos',
  hint: 'Aponte uma barra para ver os números',
  detail: (day, cost, uses) => `${day}: ${cost}, ${uses} usos`,
  oneDay: 'Dados insuficientes para um gráfico: menos de dois dias com custo.',
  withWhat: 'Com o quê',
  unmeasuredNote:
    'Uma edição interrompida ou que falhou pode ter sido cobrada, mas o serviço não diz quanto. Ela conta como uso sem custo conhecido, então o custo real pode ser maior.',
  eachDay: 'Cada dia em detalhe',
  day: 'Dia',
  service: 'Serviço',
  model: 'Modelo',
  origin: 'Para',
  uses: 'Usos',
  guests: 'De visitantes',
  cut: 'Interrompidos ou com falha',
  minutes: 'Minutos de áudio',
  tokensIn: 'Tokens de entrada',
  tokensOut: 'Tokens de saída',
  cost: 'Custo estimado',
  total: 'Total',
  services: { asr: 'Reconhecimento de fala', llm: 'Edição do texto' },
  origins: { dictation: 'Uma gravação', level: 'Outro nível' },
}

export const COSTS: Record<Locale, CostsMessages> = { en, fr, pt }

export function useCostsT(): CostsMessages {
  return COSTS[useContext(LocaleContext)]
}
