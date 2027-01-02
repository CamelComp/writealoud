import { useContext } from 'react'
import { LocaleContext, type Locale } from '../../../app/i18n'

// Texts of the use and cost of the services.

const en = {
  title: 'Costs',
  period: 'Period',
  periods: { week: 'This week', month: 'This month', lastMonth: 'Last month' },
  from: 'From',
  to: 'To',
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
  chart: 'Estimated cost per day, in US dollars. Day by day has the numbers.',
  unit: 'US dollars',
  hint: 'Point at a bar for its numbers',
  detail: (day: string, cost: string, uses: string) => `${day}: ${cost}, ${uses} uses`,
  oneDay: 'Not enough data for a chart: fewer than two days with a cost.',
  byService: 'By service',
  isDefault: 'Default',
  disabled: 'Disabled',
  recordings: 'Recordings',
  perHour: 'Estimated cost per hour of audio',
  textEdits: 'Edits',
  recorded: 'From a recording',
  otherLevel: 'For another level',
  unmeasuredNote:
    'An edit that was cut short or failed may have been charged, but the service does not say how much. It counts as a use without a known cost, so the real cost can be higher.',
  eachDay: 'Day by day',
  emptyKind: 'This kind of service was not used in this period.',
  unpricedNote: 'Its model had no price on the server when it was used.',
  free: 'Free allowance used',
  none: 'None',
  of: (used: string, limit: string) => `${used} of ${limit}`,
  hours: (n: string) => `${n} h`,
  freeHours: (limit: string, used: string) =>
    `The free plan has ${limit} of live recognition, counted here by month. Sent this month: ${used}. The estimated cost does not take it off.`,
  freeCredit: (limit: string, used: string) =>
    `A new account gets ${limit} in credits, once. Estimated cost so far: ${used}. The estimated cost does not take it off.`,
  freeNone: 'This service has no free tier and no free credits.',
  freeOpenAI:
    'This model is not in the free tier. OpenAI only gives free tokens to organizations that share their data with it, which here would be the participants’ texts.',
  covered: (cost: string) => `Up to ${cost} may be free`,
  coveredNote:
    'What the free allowances of the services would cover this month, if the accounts still have them. The cost above does not take it off.',
  day: 'Day',
  service: 'Service',
  guests: 'By guests',
  cut: 'Cut short or failed',
  minutes: 'Minutes of audio',
  tokensIn: 'Tokens in',
  tokensOut: 'Tokens out',
  cost: 'Estimated cost',
  total: 'Total',
  services: { asr: 'Speech recognition', llm: 'Text editing' },
}

export type CostsMessages = typeof en

const fr: CostsMessages = {
  title: 'Coûts',
  period: 'Période',
  periods: { week: 'Cette semaine', month: 'Ce mois-ci', lastMonth: 'Le mois dernier' },
  from: 'Du',
  to: 'Au',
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
  chart: 'Coût estimé par jour, en dollars américains. Jour par jour donne les nombres.',
  unit: 'Dollars américains',
  hint: 'Pointez une barre pour voir ses nombres',
  detail: (day, cost, uses) => `${day} : ${cost}, ${uses} utilisations`,
  oneDay: 'Données insuffisantes pour un graphique : moins de deux jours avec un coût.',
  byService: 'Par service',
  isDefault: 'Par défaut',
  disabled: 'Désactivé',
  recordings: 'Enregistrements',
  perHour: 'Coût estimé par heure d’audio',
  textEdits: 'Révisions',
  recorded: 'D’un enregistrement',
  otherLevel: 'Pour un autre niveau',
  unmeasuredNote:
    'Une révision interrompue ou échouée a pu être facturée, mais le service ne dit pas combien. Elle compte comme une utilisation sans coût connu : le coût réel peut donc être plus élevé.',
  eachDay: 'Jour par jour',
  emptyKind: 'Ce type de service n’a pas été utilisé pendant cette période.',
  unpricedNote: 'Son modèle n’avait pas de prix sur le serveur au moment de l’utilisation.',
  free: 'Part gratuite utilisée',
  none: 'Aucune',
  of: (used, limit) => `${used} sur ${limit}`,
  hours: (n) => `${n} h`,
  freeHours: (limit, used) =>
    `Le forfait gratuit comprend ${limit} de reconnaissance en direct, comptées ici par mois. Envoyées ce mois-ci : ${used}. Le coût estimé ne les déduit pas.`,
  freeCredit: (limit, used) =>
    `Un nouveau compte reçoit ${limit} de crédits, une seule fois. Coût estimé jusqu’ici : ${used}. Le coût estimé ne les déduit pas.`,
  freeNone: 'Ce service n’offre ni forfait gratuit ni crédits gratuits.',
  freeOpenAI:
    'Ce modèle n’est pas dans le forfait gratuit. OpenAI n’offre des jetons qu’aux organisations qui partagent leurs données avec elle : ici, les textes des participants.',
  covered: (cost) => `Jusqu’à ${cost} peut être gratuit`,
  coveredNote:
    'Ce que les parts gratuites des services couvriraient ce mois-ci, si les comptes y ont encore droit. Le coût ci-dessus ne les déduit pas.',
  day: 'Jour',
  service: 'Service',
  guests: 'Par des visiteurs',
  cut: 'Interrompues ou échouées',
  minutes: 'Minutes d’audio',
  tokensIn: 'Jetons en entrée',
  tokensOut: 'Jetons en sortie',
  cost: 'Coût estimé',
  total: 'Total',
  services: { asr: 'Reconnaissance vocale', llm: 'Révision de texte' },
}

const pt: CostsMessages = {
  title: 'Custos',
  period: 'Período',
  periods: { week: 'Esta semana', month: 'Este mês', lastMonth: 'Mês passado' },
  from: 'De',
  to: 'Até',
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
  chart: 'Custo estimado por dia, em dólares americanos. Dia a dia tem os números.',
  unit: 'Dólares americanos',
  hint: 'Aponte uma barra para ver os números',
  detail: (day, cost, uses) => `${day}: ${cost}, ${uses} usos`,
  oneDay: 'Dados insuficientes para um gráfico: menos de dois dias com custo.',
  byService: 'Por serviço',
  isDefault: 'Padrão',
  disabled: 'Desativado',
  recordings: 'Gravações',
  perHour: 'Custo estimado por hora de áudio',
  textEdits: 'Edições',
  recorded: 'De uma gravação',
  otherLevel: 'De outro nível',
  unmeasuredNote:
    'Uma edição interrompida ou que falhou pode ter sido cobrada, mas o serviço não diz quanto. Ela conta como uso sem custo conhecido, então o custo real pode ser maior.',
  eachDay: 'Dia a dia',
  emptyKind: 'Este tipo de serviço não foi usado neste período.',
  unpricedNote: 'O modelo não tinha preço no servidor quando foi usado.',
  free: 'Uso gratuito',
  none: 'Não tem',
  of: (used, limit) => `${used} de ${limit}`,
  hours: (n) => `${n} h`,
  freeHours: (limit, used) =>
    `O plano gratuito tem ${limit} de reconhecimento ao vivo, contadas aqui por mês. Enviadas neste mês: ${used}. O custo estimado não desconta isso.`,
  freeCredit: (limit, used) =>
    `Uma conta nova ganha ${limit} em créditos, uma vez só. Custo estimado até agora: ${used}. O custo estimado não desconta isso.`,
  freeNone: 'Este serviço não tem plano gratuito nem créditos grátis.',
  freeOpenAI:
    'Este modelo não entra no plano gratuito. A OpenAI só dá tokens grátis a organizações que compartilham os dados com ela, o que aqui seriam os textos dos participantes.',
  covered: (cost) => `Até ${cost} pode ser grátis`,
  coveredNote:
    'O que o uso gratuito dos serviços cobriria neste mês, se as contas ainda tiverem direito. O custo acima não desconta isso.',
  day: 'Dia',
  service: 'Serviço',
  guests: 'De visitantes',
  cut: 'Interrompidas ou com falha',
  minutes: 'Minutos de áudio',
  tokensIn: 'Tokens de entrada',
  tokensOut: 'Tokens de saída',
  cost: 'Custo estimado',
  total: 'Total',
  services: { asr: 'Reconhecimento de fala', llm: 'Edição de texto' },
}

export const COSTS: Record<Locale, CostsMessages> = { en, fr, pt }

export function useCostsT(): CostsMessages {
  return COSTS[useContext(LocaleContext)]
}
