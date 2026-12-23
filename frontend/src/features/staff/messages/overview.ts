import { useContext } from 'react'
import { LocaleContext, type Locale } from '../../../app/i18n'

// Texts of the study's overview.

const en = {
  title: 'Overview',
  intro:
    'The study at a glance. Documents in the trash and people on the team do not count. How each number is made is in docs/analysis-measures.md.',
  empty: 'Nothing was recorded with these filters.',
  few: 'Not enough data',
  totals: {
    participants: 'Participants who recorded',
    documents: 'Documents',
    recordings: 'Recordings',
    minutes: 'Minutes spoken',
  },
  use: {
    byDay: 'Use per day',
    byWeek: 'Use per week',
    note: (recordings: string, people: string) =>
      `${recordings} recordings by ${people} participants.`,
    chart: (title: string) => `${title}: number of recordings. The table below has the numbers.`,
    hint: 'Point at a bar for its numbers',
    oneDay: 'Not enough data for a chart: recordings on one day only, or in one week.',
    table: 'Show as a table',
    day: 'Day',
    weekOf: 'Week starting',
    week: (day: string) => `Week of ${day}`,
    people: 'Participants',
    detail: (day: string, recordings: string, people: string, minutes: string) =>
      `${day}: ${recordings} recordings, ${people} participants, ${minutes} min`,
  },
  levels: {
    title: 'Use of each level',
    note: 'How many recordings have a text at each level now. One recording can have all three.',
    chart: 'Recordings with a text at each level. The table below has the numbers.',
    unit: 'Recordings',
    level: 'Level',
    versions: 'Have a text',
    recorded: 'Recorded at it',
  },
  kept: {
    title: 'Words kept by the AI',
    note: 'Of each participant’s words, the share still there after editing; then the median of the participants. So someone who recorded a lot weighs the same as someone who recorded little. The band is the middle half of the participants.',
    chart: 'Median share of words kept, by level. The table below has the numbers.',
    unit: 'Words kept, %',
    counting: (n: string) => `Still counting the words of ${n} texts. These numbers will change.`,
    sample: 'Participants',
    median: 'Median',
    low: '1st quartile',
    high: '3rd quartile',
  },
  editing: {
    title: 'How long the AI took to edit',
    note: 'By recording, at the level it was recorded at: the median and, at the end of the band, the time 95% of recordings stayed under. Medians need 3 recordings, the 95% needs 20.',
    slowest: 'Documents by slowest edit',
    chart: 'Editing time by level: median and 95th percentile. The table below has the numbers.',
    unit: 'Seconds',
    sample: 'Recordings',
    median: 'Median',
    p95: '95th percentile',
  },
  outcomes: {
    stopped: 'Stopped',
    limit: 'Time limit',
    cancelled: 'Cancelled',
    failed: 'Failed',
    disconnected: 'Disconnected',
  },
  outcomeNote:
    'From the usage events of signed-in participants, so it counts recordings that were not saved too, and nothing from before events were turned on.',
  ended: {
    title: 'How recordings ended',
    byLevel: 'With a level chosen, only recordings saved in a document count here.',
    none: 'No usage events with these filters.',
    chart: 'Recordings by how they ended. The table below has the numbers.',
    unit: 'Recordings',
    how: 'Ended',
    times: 'Recordings',
    share: (total: string) => `Of ${total}`,
  },
  dictations: {
    back: 'Overview',
    title: 'How recordings ended',
    outcome: 'Ended',
    any: 'Any way',
    ended: 'Time',
    level: 'Level',
    document: 'Document',
    unsaved: 'Not saved',
    openOf: (code: string, time: string) => `Open the document of ${code}, recorded ${time}`,
    empty: 'No recordings match these filters.',
  },
}

export type OverviewMessages = typeof en

const fr: OverviewMessages = {
  title: 'Vue d’ensemble',
  intro:
    'L’étude en un coup d’œil. Les documents dans la corbeille et les personnes de l’équipe ne comptent pas. Le calcul de chaque nombre est expliqué dans docs/analysis-measures.md.',
  empty: 'Rien n’a été enregistré avec ces filtres.',
  few: 'Données insuffisantes',
  totals: {
    participants: 'Participants ayant enregistré',
    documents: 'Documents',
    recordings: 'Enregistrements',
    minutes: 'Minutes de parole',
  },
  use: {
    byDay: 'Utilisation par jour',
    byWeek: 'Utilisation par semaine',
    note: (recordings, people) => `${recordings} enregistrements de ${people} participants.`,
    chart: (title) =>
      `${title} : nombre d’enregistrements. Le tableau ci-dessous donne les nombres.`,
    hint: 'Pointez une barre pour voir ses nombres',
    oneDay:
      'Données insuffisantes pour un graphique : enregistrements sur un seul jour ou une seule semaine.',
    table: 'Afficher en tableau',
    day: 'Jour',
    weekOf: 'Semaine du',
    week: (day) => `Semaine du ${day}`,
    people: 'Participants',
    detail: (day, recordings, people, minutes) =>
      `${day} : ${recordings} enregistrements, ${people} participants, ${minutes} min`,
  },
  levels: {
    title: 'Utilisation de chaque niveau',
    note: 'Combien d’enregistrements ont un texte à chaque niveau maintenant. Un enregistrement peut avoir les trois.',
    chart:
      'Enregistrements ayant un texte à chaque niveau. Le tableau ci-dessous donne les nombres.',
    unit: 'Enregistrements',
    level: 'Niveau',
    versions: 'Ont un texte',
    recorded: 'Enregistrés à ce niveau',
  },
  kept: {
    title: 'Mots gardés par l’IA',
    note: 'Parmi les mots de chaque participant, la part encore présente après la révision ; puis la médiane des participants. Une personne qui a beaucoup enregistré pèse donc autant qu’une autre. La bande couvre la moitié centrale des participants.',
    chart: 'Part médiane des mots gardés, par niveau. Le tableau ci-dessous donne les nombres.',
    unit: 'Mots gardés, %',
    counting: (n) => `Comptage des mots de ${n} textes en cours. Ces nombres vont changer.`,
    sample: 'Participants',
    median: 'Médiane',
    low: '1er quartile',
    high: '3e quartile',
  },
  editing: {
    title: 'Temps de révision de l’IA',
    note: 'Par enregistrement, au niveau de l’enregistrement : la médiane et, au bout de la bande, le temps sous lequel restent 95 % des enregistrements. La médiane demande 3 enregistrements, les 95 % en demandent 20.',
    slowest: 'Documents selon la révision la plus lente',
    chart:
      'Temps de révision par niveau : médiane et 95e centile. Le tableau ci-dessous donne les nombres.',
    unit: 'Secondes',
    sample: 'Enregistrements',
    median: 'Médiane',
    p95: '95e centile',
  },
  outcomes: {
    stopped: 'Arrêté',
    limit: 'Limite de temps',
    cancelled: 'Annulé',
    failed: 'Échoué',
    disconnected: 'Déconnecté',
  },
  outcomeNote:
    'D’après les événements d’utilisation des participants connectés : les enregistrements non sauvegardés comptent aussi, mais rien d’avant l’activation des événements.',
  ended: {
    title: 'Comment les enregistrements se terminent',
    byLevel: 'Avec un niveau choisi, seuls comptent ici les enregistrements d’un document.',
    none: 'Aucun événement d’utilisation avec ces filtres.',
    chart: 'Enregistrements selon leur fin. Le tableau ci-dessous donne les nombres.',
    unit: 'Enregistrements',
    how: 'Fin',
    times: 'Enregistrements',
    share: (total) => `Sur ${total}`,
  },
  dictations: {
    back: 'Vue d’ensemble',
    title: 'Comment les enregistrements se terminent',
    outcome: 'Fin',
    any: 'Toutes',
    ended: 'Heure',
    level: 'Niveau',
    document: 'Document',
    unsaved: 'Non sauvegardé',
    openOf: (code, time) => `Ouvrir le document de ${code}, enregistré le ${time}`,
    empty: 'Aucun enregistrement ne correspond à ces filtres.',
  },
}

const pt: OverviewMessages = {
  title: 'Visão geral',
  intro:
    'O estudo num relance. Documentos na lixeira e pessoas da equipe não contam. Como cada número é feito está em docs/analysis-measures.md.',
  empty: 'Nada foi gravado com estes filtros.',
  few: 'Dados insuficientes',
  totals: {
    participants: 'Participantes que gravaram',
    documents: 'Documentos',
    recordings: 'Gravações',
    minutes: 'Minutos falados',
  },
  use: {
    byDay: 'Uso por dia',
    byWeek: 'Uso por semana',
    note: (recordings, people) => `${recordings} gravações de ${people} participantes.`,
    chart: (title) => `${title}: número de gravações. A tabela abaixo tem os números.`,
    hint: 'Aponte uma barra para ver os números',
    oneDay: 'Dados insuficientes para um gráfico: gravações em um só dia ou uma só semana.',
    table: 'Mostrar como tabela',
    day: 'Dia',
    weekOf: 'Semana de',
    week: (day) => `Semana de ${day}`,
    people: 'Participantes',
    detail: (day, recordings, people, minutes) =>
      `${day}: ${recordings} gravações, ${people} participantes, ${minutes} min`,
  },
  levels: {
    title: 'Uso de cada nível',
    note: 'Quantas gravações têm texto em cada nível agora. Uma gravação pode ter os três.',
    chart: 'Gravações com texto em cada nível. A tabela abaixo tem os números.',
    unit: 'Gravações',
    level: 'Nível',
    versions: 'Têm texto',
    recorded: 'Gravadas nele',
  },
  kept: {
    title: 'Palavras mantidas pela IA',
    note: 'Das palavras de cada participante, a parte que continua depois da edição; depois, a mediana dos participantes. Assim, quem gravou muito pesa o mesmo que quem gravou pouco. A faixa é a metade central dos participantes.',
    chart: 'Mediana da parte de palavras mantidas, por nível. A tabela abaixo tem os números.',
    unit: 'Palavras mantidas, %',
    counting: (n) => `Ainda contando as palavras de ${n} textos. Estes números vão mudar.`,
    sample: 'Participantes',
    median: 'Mediana',
    low: '1º quartil',
    high: '3º quartil',
  },
  editing: {
    title: 'Quanto a IA demorou para editar',
    note: 'Por gravação, no nível em que foi gravada: a mediana e, no fim da faixa, o tempo abaixo do qual ficam 95% das gravações. A mediana precisa de 3 gravações; os 95%, de 20.',
    slowest: 'Documentos pela edição mais lenta',
    chart: 'Tempo de edição por nível: mediana e percentil 95. A tabela abaixo tem os números.',
    unit: 'Segundos',
    sample: 'Gravações',
    median: 'Mediana',
    p95: 'Percentil 95',
  },
  outcomes: {
    stopped: 'Parada',
    limit: 'Limite de tempo',
    cancelled: 'Cancelada',
    failed: 'Falhou',
    disconnected: 'Desconectada',
  },
  outcomeNote:
    'Vem dos eventos de uso dos participantes com conta: conta também gravações que não foram salvas, e nada de antes de os eventos serem ligados.',
  ended: {
    title: 'Como as gravações terminaram',
    byLevel: 'Com um nível escolhido, só contam aqui gravações salvas em um documento.',
    none: 'Nenhum evento de uso com estes filtros.',
    chart: 'Gravações por como terminaram. A tabela abaixo tem os números.',
    unit: 'Gravações',
    how: 'Término',
    times: 'Gravações',
    share: (total) => `De ${total}`,
  },
  dictations: {
    back: 'Visão geral',
    title: 'Como as gravações terminaram',
    outcome: 'Término',
    any: 'Qualquer um',
    ended: 'Horário',
    level: 'Nível',
    document: 'Documento',
    unsaved: 'Não salva',
    openOf: (code, time) => `Abrir o documento de ${code}, gravado em ${time}`,
    empty: 'Nenhuma gravação corresponde a estes filtros.',
  },
}

export const OVERVIEW: Record<Locale, OverviewMessages> = { en, fr, pt }

export function useOverviewT(): OverviewMessages {
  return OVERVIEW[useContext(LocaleContext)]
}
