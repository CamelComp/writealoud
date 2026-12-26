import { useContext } from 'react'
import { LocaleContext, type Locale } from '../../../app/i18n'
import type { Role } from '../access'

// The few texts of the staff area that every page loads. The rest comes with the area itself
// (messages/index.ts).

const en = {
  nav: 'Research',
  roles: {
    participant: 'Participant',
    researcher: 'Researcher',
    admin: 'Administrator',
    developer: 'Developer',
  } satisfies Record<Role, string>,
  roleLabel: 'Role',
  loading: 'One moment…',
  notAvailable: 'This page is not available',
  notAvailableBody: 'The address may be wrong, or your account may not have access to it.',
  backToWrite: 'Go to Write',
  failed: 'This page could not be opened. Check your connection and reload the page.',
}

export type GateMessages = typeof en

const fr: GateMessages = {
  nav: 'Recherche',
  roles: {
    participant: 'Participant',
    researcher: 'Recherche',
    admin: 'Administration',
    developer: 'Développement',
  },
  roleLabel: 'Rôle',
  loading: 'Un instant…',
  notAvailable: 'Cette page n’est pas disponible',
  notAvailableBody:
    'L’adresse est peut-être incorrecte, ou votre compte n’y a peut-être pas accès.',
  backToWrite: 'Aller à Écrire',
  failed: 'Cette page n’a pas pu être ouverte. Vérifiez votre connexion et rechargez la page.',
}

const pt: GateMessages = {
  nav: 'Pesquisa',
  roles: {
    participant: 'Participante',
    researcher: 'Pesquisa',
    admin: 'Administração',
    developer: 'Desenvolvimento',
  },
  roleLabel: 'Papel',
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
