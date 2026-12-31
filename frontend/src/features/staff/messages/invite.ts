import { useContext } from 'react'
import { LocaleContext, type Locale } from '../../../app/i18n'

// Texts of the invitation screen, which people see before they are on the team.

export type InviteProblem =
  | 'invite_unknown'
  | 'invite_used'
  | 'invite_expired'
  | 'invite_cancelled'
  | 'already_on_team'
  | 'failed'

const en = {
  title: 'Join the research team',
  signInFirst:
    'You were invited to the WriteAloud research team. Sign in, or create an account, to see the invitation. Keep this tab open: the invitation waits here.',
  signIn: 'Sign in',
  createAccount: 'Create account',
  checking: 'Checking the invitation…',
  account: 'Account',
  role: 'Role',
  name: 'Name on the team',
  expires: 'Valid until',
  warningTitle: 'You stop counting as a participant',
  warning:
    'Everything you have written with this account, including earlier texts, leaves the study’s data. Your documents stay yours. If you take part in the study, use another account for the team.',
  teamAccount:
    'This account will be for the research team: what you write with it does not count in the study.',
  example:
    'This is an example invitation. Accept it as the person invited would: they join the example team, and your own account does not change.',
  accept: 'Accept and join',
  notNow: 'Not now',
  leave: 'Go to Write',
  retry: 'Try again',
  problems: {
    invite_unknown:
      'This invitation link is not complete or does not exist. Open the whole link again, or ask for a new one.',
    invite_used: 'This invitation was already used. Each link works once: ask for a new one.',
    invite_expired: 'This invitation has expired. Ask for a new one.',
    invite_cancelled: 'This invitation was cancelled. Ask whoever sent it.',
    already_on_team:
      'You are already on the team, so the invitation was not used. An administrator can change your role on the Team page.',
    failed: 'The invitation could not be checked. Check your connection and try again.',
  } satisfies Record<InviteProblem, string>,
}

export type InviteMessages = typeof en

const fr: InviteMessages = {
  title: 'Rejoindre l’équipe de recherche',
  signInFirst:
    'Vous êtes invité à rejoindre l’équipe de recherche de WriteAloud. Connectez-vous ou créez un compte pour voir l’invitation. Gardez cet onglet ouvert : l’invitation vous y attend.',
  signIn: 'Se connecter',
  createAccount: 'Créer un compte',
  checking: 'Vérification de l’invitation…',
  account: 'Compte',
  role: 'Rôle',
  name: 'Nom dans l’équipe',
  expires: 'Valable jusqu’au',
  warningTitle: 'Vous ne compterez plus comme participant',
  warning:
    'Tout ce que vous avez écrit avec ce compte, y compris vos anciens textes, sort des données de l’étude. Vos documents restent à vous. Si vous participez à l’étude, utilisez un autre compte pour l’équipe.',
  teamAccount:
    'Ce compte servira à l’équipe de recherche : ce que vous écrirez avec ne comptera pas dans l’étude.',
  example:
    'Ceci est une invitation d’exemple. Acceptez-la comme le ferait la personne invitée : elle rejoint l’équipe d’exemple, et votre compte ne change pas.',
  accept: 'Accepter et rejoindre',
  notNow: 'Pas maintenant',
  leave: 'Aller à Écrire',
  retry: 'Réessayer',
  problems: {
    invite_unknown:
      'Ce lien d’invitation est incomplet ou n’existe pas. Ouvrez de nouveau le lien entier, ou demandez-en un autre.',
    invite_used:
      'Cette invitation a déjà été utilisée. Chaque lien ne sert qu’une fois : demandez-en un autre.',
    invite_expired: 'Cette invitation a expiré. Demandez-en une autre.',
    invite_cancelled:
      'Cette invitation a été annulée. Adressez-vous à la personne qui l’a envoyée.',
    already_on_team:
      'Vous faites déjà partie de l’équipe ; l’invitation n’a pas été utilisée. L’administration peut changer votre rôle dans la page Équipe.',
    failed: 'L’invitation n’a pas pu être vérifiée. Vérifiez votre connexion et réessayez.',
  },
}

const pt: InviteMessages = {
  title: 'Entrar na equipe de pesquisa',
  signInFirst:
    'Você recebeu um convite para a equipe de pesquisa do WriteAloud. Entre na sua conta, ou crie uma, para ver o convite. Deixe esta aba aberta: o convite espera aqui.',
  signIn: 'Entrar',
  createAccount: 'Criar conta',
  checking: 'Verificando o convite…',
  account: 'Conta',
  role: 'Papel',
  name: 'Nome na equipe',
  expires: 'Vale até',
  warningTitle: 'Você deixa de contar como participante',
  warning:
    'Tudo o que você escreveu com esta conta, inclusive textos antigos, sai dos dados do estudo. Os documentos continuam seus. Se você participa do estudo, use outra conta para a equipe.',
  teamAccount:
    'Esta conta será da equipe de pesquisa: o que você escrever com ela não conta no estudo.',
  example:
    'Este é um convite de exemplo. Aceite como a pessoa convidada faria: ela entra na equipe de exemplo, e a sua conta não muda.',
  accept: 'Aceitar e entrar',
  notNow: 'Agora não',
  leave: 'Ir para Escrever',
  retry: 'Tentar de novo',
  problems: {
    invite_unknown:
      'Este link de convite está incompleto ou não existe. Abra o link inteiro de novo ou peça outro.',
    invite_used: 'Este convite já foi usado. Cada link vale uma vez: peça outro.',
    invite_expired: 'Este convite venceu. Peça outro.',
    invite_cancelled: 'Este convite foi cancelado. Fale com quem o enviou.',
    already_on_team:
      'Você já está na equipe, então o convite não foi usado. A administração pode mudar o seu papel na página Equipe.',
    failed: 'Não foi possível verificar o convite. Verifique a conexão e tente de novo.',
  },
}

export const INVITE: Record<Locale, InviteMessages> = { en, fr, pt }

export function useInviteT(): InviteMessages {
  return INVITE[useContext(LocaleContext)]
}
