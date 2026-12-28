import { useContext } from 'react'
import { LocaleContext, type Locale } from '../../../app/i18n'

// Texts of the export of the study.

const en = {
  open: 'Export',
  close: 'Close the export',
  title: 'Files to download',
  intro:
    'The study as CSV files, for Excel, R or SPSS, with the filters of this page. Participants appear only by code. Each download goes into the access log. docs/data-dictionary.md explains every column.',
  separator: 'Made for',
  comma: 'Excel in English, R, SPSS: comma between columns, 0.5',
  semicolon: 'Excel in French or Portuguese: semicolon between columns, 0,5',
  texts: 'Include titles, transcripts and texts',
  warning:
    'Texts can contain the name of the participant or of other people, even though the file only has codes. Without them, the files have numbers and dates only.',
  file: 'File',
  rows: 'Rows',
  download: 'Download',
  downloadOf: (file: string) => `Download ${file}`,
  preparing: (file: string) => `Preparing ${file}. A large file can take a minute.`,
  done: (file: string) => `${file}: downloaded.`,
  failed: (file: string) =>
    `${file} could not be downloaded whole, so nothing was saved. Try again.`,
  tables: {
    documents: { name: 'Documents', what: 'One row per document: dates, recordings, duration.' },
    recordings: {
      name: 'Recordings',
      what: 'One row per recording: level, duration, models and how long they took.',
    },
    measures: {
      name: 'Measures',
      what: 'One row per recording and level: words kept, removed and added, sentences, hesitations.',
    },
    events: { name: 'Events', what: 'One row per usage event: what was done and when.' },
  },
  log: {
    rows: (n: string) => `${n} rows`,
    texts: 'with texts',
    noTexts: 'without texts',
  },
}

export type ExportMessages = typeof en

const fr: ExportMessages = {
  open: 'Exporter',
  close: 'Fermer l’exportation',
  title: 'Fichiers à télécharger',
  intro:
    'L’étude en fichiers CSV, pour Excel, R ou SPSS, avec les filtres de cette page. Les participants n’apparaissent que par leur code. Chaque téléchargement figure dans le registre des accès. docs/data-dictionary.md explique chaque colonne.',
  separator: 'Prévu pour',
  comma: 'Excel en anglais, R, SPSS : virgule entre les colonnes, 0.5',
  semicolon: 'Excel en français ou en portugais : point-virgule entre les colonnes, 0,5',
  texts: 'Inclure les titres, les transcriptions et les textes',
  warning:
    'Les textes peuvent contenir le nom du participant ou d’autres personnes, même si le fichier n’a que des codes. Sans eux, les fichiers ne contiennent que des nombres et des dates.',
  file: 'Fichier',
  rows: 'Lignes',
  download: 'Télécharger',
  downloadOf: (file) => `Télécharger ${file}`,
  preparing: (file) => `Préparation de ${file}. Un grand fichier peut prendre une minute.`,
  done: (file) => `${file} : téléchargé.`,
  failed: (file) =>
    `${file} n’a pas pu être téléchargé en entier, donc rien n’a été enregistré. Réessayez.`,
  tables: {
    documents: {
      name: 'Documents',
      what: 'Une ligne par document : dates, enregistrements, durée.',
    },
    recordings: {
      name: 'Enregistrements',
      what: 'Une ligne par enregistrement : niveau, durée, modèles et leur temps de réponse.',
    },
    measures: {
      name: 'Mesures',
      what: 'Une ligne par enregistrement et par niveau : mots gardés, sortis et entrés, phrases, hésitations.',
    },
    events: {
      name: 'Événements',
      what: 'Une ligne par événement d’utilisation : ce qui a été fait et quand.',
    },
  },
  log: {
    rows: (n) => `${n} lignes`,
    texts: 'avec les textes',
    noTexts: 'sans les textes',
  },
}

const pt: ExportMessages = {
  open: 'Exportar',
  close: 'Fechar a exportação',
  title: 'Arquivos para baixar',
  intro:
    'O estudo em arquivos CSV, para Excel, R ou SPSS, com os filtros desta página. Os participantes aparecem só pelo código. Cada download vai para o registro de acessos. docs/data-dictionary.md explica cada coluna.',
  separator: 'Feito para',
  comma: 'Excel em inglês, R, SPSS: vírgula entre as colunas, 0.5',
  semicolon: 'Excel em francês ou português: ponto e vírgula entre as colunas, 0,5',
  texts: 'Incluir títulos, transcrições e textos',
  warning:
    'Os textos podem conter o nome do participante ou de outras pessoas, mesmo que o arquivo só tenha códigos. Sem eles, os arquivos têm só números e datas.',
  file: 'Arquivo',
  rows: 'Linhas',
  download: 'Baixar',
  downloadOf: (file) => `Baixar ${file}`,
  preparing: (file) => `Preparando ${file}. Um arquivo grande pode levar um minuto.`,
  done: (file) => `${file}: baixado.`,
  failed: (file) => `${file} não pôde ser baixado inteiro, então nada foi salvo. Tente de novo.`,
  tables: {
    documents: { name: 'Documentos', what: 'Uma linha por documento: datas, gravações, duração.' },
    recordings: {
      name: 'Gravações',
      what: 'Uma linha por gravação: nível, duração, modelos e quanto demoraram.',
    },
    measures: {
      name: 'Medidas',
      what: 'Uma linha por gravação e nível: palavras que ficaram, saíram e entraram, frases, hesitações.',
    },
    events: { name: 'Eventos', what: 'Uma linha por evento de uso: o que foi feito e quando.' },
  },
  log: {
    rows: (n) => `${n} linhas`,
    texts: 'com os textos',
    noTexts: 'sem os textos',
  },
}

export const EXPORTS: Record<Locale, ExportMessages> = { en, fr, pt }

export function useExportT(): ExportMessages {
  return EXPORTS[useContext(LocaleContext)]
}
