import { useContext } from 'react'
import { LocaleContext, type Locale } from '../../../app/i18n'
import type { Role } from '../access'
import type { TabId } from '../tabs'

// The few texts of the staff area that every page loads. The rest comes with the area itself
// (messages/index.ts).

const en = {
  tabsLabel: 'Research area',
  tabs: {
    overview: 'Overview',
    participants: 'Participants',
    documents: 'Documents',
    services: 'Services',
    team: 'Team',
  } satisfies Record<TabId, string>,
  ownAccess: 'What you can do',
  roles: {
    participant: 'Participant',
    researcher: 'Researcher',
    admin: 'Administrator',
    developer: 'Developer',
  } satisfies Record<Role, string>,
  roleLabel: 'Role',
  viewAs: 'View as',
  viewIntro: 'Changes only what you see. The texts are always your own.',
  ownProfile: '(your profile)',
  views: {
    participant: 'User',
    researcher: 'Researcher',
    admin: 'Administrator',
    developer: 'Developer',
  } satisfies Record<Role, string>,
  viewing: 'Viewing as:',
  backTo: (name: string) => `Back to ${name}`,
  testServicesOn: 'test services on',
  recording: 'A recording is under way.',
  openRecording: 'Go to the recording',
  loading: 'One moment…',
  notAvailable: 'This page is not available',
  notAvailableBody: 'The address may be wrong, or your account may not have access to it.',
  backToWrite: 'Go to Write',
  failed: 'This page could not be opened. Check your connection and reload the page.',
}

export type GateMessages = typeof en

const fr: GateMessages = {
  tabsLabel: 'Espace de recherche',
  tabs: {
    overview: 'Vue d’ensemble',
    participants: 'Participants',
    documents: 'Documents',
    services: 'Services',
    team: 'Équipe',
  },
  ownAccess: 'Ce que vous pouvez faire',
  roles: {
    participant: 'Participant',
    researcher: 'Recherche',
    admin: 'Administration',
    developer: 'Développement',
  },
  roleLabel: 'Rôle',
  viewAs: 'Voir en tant que',
  viewIntro: 'Change seulement ce que vous voyez. Les textes sont toujours les vôtres.',
  ownProfile: '(votre profil)',
  views: {
    participant: 'Utilisateur',
    researcher: 'Recherche',
    admin: 'Administration',
    developer: 'Développement',
  },
  viewing: 'Vue :',
  backTo: (name: string) => `Revenir à ${name}`,
  testServicesOn: 'services de test actifs',
  recording: 'Un enregistrement est en cours.',
  openRecording: 'Aller à l’enregistrement',
  loading: 'Un instant…',
  notAvailable: 'Cette page n’est pas disponible',
  notAvailableBody:
    'L’adresse est peut-être incorrecte, ou votre compte n’y a peut-être pas accès.',
  backToWrite: 'Aller à Écrire',
  failed: 'Cette page n’a pas pu être ouverte. Vérifiez votre connexion et rechargez la page.',
}

const pt: GateMessages = {
  tabsLabel: 'Área da pesquisa',
  tabs: {
    overview: 'Visão geral',
    participants: 'Participantes',
    documents: 'Documentos',
    services: 'Serviços',
    team: 'Equipe',
  },
  ownAccess: 'O que você pode fazer',
  roles: {
    participant: 'Participante',
    researcher: 'Pesquisa',
    admin: 'Administração',
    developer: 'Desenvolvimento',
  },
  roleLabel: 'Papel',
  viewAs: 'Ver como',
  viewIntro: 'Muda só o que você vê. Os textos são sempre os seus.',
  ownProfile: '(seu perfil)',
  views: {
    participant: 'Usuário',
    researcher: 'Pesquisa',
    admin: 'Administração',
    developer: 'Desenvolvimento',
  },
  viewing: 'Vendo como:',
  backTo: (name: string) => `Voltar para ${name}`,
  testServicesOn: 'serviços de teste ligados',
  recording: 'Há uma gravação em andamento.',
  openRecording: 'Ir para a gravação',
  loading: 'Um momento…',
  notAvailable: 'Esta página não está disponível',
  notAvailableBody: 'O endereço pode estar errado, ou a sua conta pode não ter acesso a ela.',
  backToWrite: 'Ir para Escrever',
  failed: 'Não foi possível abrir esta página. Verifique a conexão e recarregue a página.',
}

export const GATE: Record<Locale, GateMessages> = { en, fr, pt }

export function useGateT(): GateMessages {
  return GATE[useContext(LocaleContext)]
}
