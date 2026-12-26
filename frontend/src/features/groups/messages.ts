import { useContext } from 'react'
import { LocaleContext, type Locale } from '../../app/i18n'

// Texts of the study group in the profile panel. In their own file, like the staff area's.

const en = {
  title: 'Study group',
  none: 'You are not in a study group. If the research team gave you a code, enter it here.',
  current: (group: string) => `You are in “${group}”.`,
  another: 'I have a code for another group',
  code: 'Group code',
  next: 'Continue',
  wait: 'One moment…',
  confirm: (group: string) => `Join “${group}”?`,
  meaning:
    'The research team will count what you record from now on in this group. It gives nobody more access to your texts, and nothing changes on your screen.',
  leaves: (group: string) => `You will leave “${group}”.`,
  already: (group: string) => `You are already in “${group}”.`,
  join: 'Join',
  cancel: 'Cancel',
  joined: (group: string) => `Done. You are in “${group}”.`,
  refused: 'This code does not work. Check it with the person who gave it to you.',
  tooMany: 'Too many tries. Wait an hour and try again.',
  failed: 'It did not work. Check your connection and try again.',
}

export type GroupMessages = typeof en

const fr: GroupMessages = {
  title: 'Groupe d’étude',
  none: 'Vous n’êtes dans aucun groupe d’étude. Si l’équipe de recherche vous a donné un code, entrez-le ici.',
  current: (group) => `Vous êtes dans « ${group} ».`,
  another: 'J’ai le code d’un autre groupe',
  code: 'Code du groupe',
  next: 'Continuer',
  wait: 'Un instant…',
  confirm: (group) => `Rejoindre « ${group} » ?`,
  meaning:
    'L’équipe de recherche comptera dans ce groupe ce que vous enregistrez à partir de maintenant. Cela ne donne à personne plus d’accès à vos textes, et rien ne change à l’écran.',
  leaves: (group) => `Vous quitterez « ${group} ».`,
  already: (group) => `Vous êtes déjà dans « ${group} ».`,
  join: 'Rejoindre',
  cancel: 'Annuler',
  joined: (group) => `C’est fait. Vous êtes dans « ${group} ».`,
  refused: 'Ce code ne fonctionne pas. Vérifiez-le avec la personne qui vous l’a donné.',
  tooMany: 'Trop d’essais. Attendez une heure et réessayez.',
  failed: 'Cela n’a pas fonctionné. Vérifiez votre connexion et réessayez.',
}

const pt: GroupMessages = {
  title: 'Grupo do estudo',
  none: 'Você não está em nenhum grupo do estudo. Se a equipe de pesquisa deu um código a você, digite aqui.',
  current: (group) => `Você está em “${group}”.`,
  another: 'Tenho o código de outro grupo',
  code: 'Código do grupo',
  next: 'Continuar',
  wait: 'Um momento…',
  confirm: (group) => `Entrar em “${group}”?`,
  meaning:
    'A equipe de pesquisa vai contar neste grupo o que você gravar a partir de agora. Ninguém ganha mais acesso aos seus textos, e nada muda na sua tela.',
  leaves: (group) => `Você vai sair de “${group}”.`,
  already: (group) => `Você já está em “${group}”.`,
  join: 'Entrar',
  cancel: 'Cancelar',
  joined: (group) => `Pronto. Você está em “${group}”.`,
  refused: 'Este código não funciona. Confira com quem o deu a você.',
  tooMany: 'Tentativas demais. Espere uma hora e tente de novo.',
  failed: 'Não deu certo. Confira sua conexão e tente de novo.',
}

export const GROUP: Record<Locale, GroupMessages> = { en, fr, pt }

export function useGroupT(): GroupMessages {
  return GROUP[useContext(LocaleContext)]
}
