import type { StaffMessages } from './en'

export const fr: StaffMessages = {
  title: 'Recherche',
  tabsLabel: 'Espace de recherche',
  tabs: {
    overview: 'Vue d’ensemble',
    participants: 'Participants',
    documents: 'Documents',
    groups: 'Groupes',
    export: 'Exporter',
    trash: 'Corbeille',
    costs: 'Coûts',
    team: 'Équipe',
    log: 'Registre des accès',
    services: 'Services de test',
    access: 'Votre accès',
  },

  examples: {
    title: 'Données d’exemple',
    note: 'Une étude inventée, à consulter seulement. Rien ici ne vient d’un participant, et l’ouvrir ou la télécharger n’est pas consigné.',
    showReal: 'Afficher l’étude réelle',
    real: 'Étude réelle',
    show: 'Afficher les données d’exemple',
  },

  common: {
    loading: 'Chargement…',
    failed: 'Le chargement a échoué. Vérifiez votre connexion et réessayez.',
    missing: 'Cet élément n’existe pas ou n’est plus disponible.',
    retry: 'Réessayer',
    cancel: 'Annuler',
    timeZone: (zone) => `Heures affichées dans votre fuseau horaire : ${zone}.`,
  },

  team: {
    members: 'Membres',
    name: 'Nom',
    role: 'Rôle',
    actions: 'Actions',
    you: '(vous)',
    noName: 'Sans nom',
    roleOf: (name) => `Rôle de ${name}`,
    changeRole: 'Changer le rôle',
    roleConfirm: (name, role) =>
      `Donner à ${name} le rôle « ${role} » ? Le changement est immédiat.`,
    remove: 'Retirer',
    removeName: (name) => `Retirer ${name}`,
    removeConfirm: (name) =>
      `Retirer ${name} de l’équipe ? Cette personne redevient participante : elle garde ses documents, qui comptent alors dans les données de l’étude.`,
    lastAdmin:
      'C’est la seule personne à l’administration. Donnez d’abord ce rôle à quelqu’un d’autre, puis réessayez.',
    changeFailed: 'L’opération n’a pas abouti. Réessayez.',
    invite: 'Inviter quelqu’un',
    inviteIntro:
      'Crée un lien qui ne sert qu’une fois. Envoyez-le vous-même : WriteAloud n’envoie pas de courriel. La personne qui l’ouvre se connecte et confirme.',
    inviteName: 'Nom pour la reconnaître',
    inviteNameExample: 'Assistant de recherche 1',
    validFor: 'Valable',
    days: (n) => (n === 1 ? '1 jour' : `${n} jours`),
    makeLink: 'Créer le lien',
    linkFor: (name) => `Lien d’invitation pour ${name}`,
    linkOnce:
      'Copiez-le maintenant : il ne sera plus affiché. Toute personne qui l’a peut s’en servir ; ne l’envoyez qu’à elle.',
    copyLink: 'Copier le lien',
    copied: 'Copié',
    copyFailed: 'La copie a échoué. Sélectionnez le lien et copiez-le.',
    pending: 'Invitations en attente',
    noInvites: 'Aucune invitation en attente.',
    invitedBy: 'Invité par',
    expires: 'Valable jusqu’au',
    expired: 'Expirée',
    cancelInvite: 'Annuler l’invitation',
    cancelInviteOf: (name) => `Annuler l’invitation de ${name}`,
  },

  log: {
    title: 'Registre des accès',
    intro:
      'Ce que l’équipe a fait avec les données et les rôles. Les entrées ne peuvent être ni modifiées ni effacées, et ne contiennent jamais le contenu d’un texte.',
    filter: 'Afficher',
    all: 'Tout',
    when: 'Quand',
    who: 'Qui',
    what: 'Quoi',
    about: 'À propos de',
    byHand: 'Ligne de commande',
    noName: 'Sans nom',
    empty: 'Rien pour l’instant.',
    newer: 'Plus récent',
    older: 'Plus ancien',
    fromTo: (from, to) => `${from} → ${to}`,
    actions: {
      invite_created: 'A créé une invitation',
      invite_cancelled: 'A annulé une invitation',
      invite_accepted: 'A rejoint l’équipe',
      role_changed: 'A changé un rôle',
      document_opened: 'A ouvert un texte',
      document_recovered: 'A récupéré un document',
      data_exported: 'A exporté des données',
      participant_added: 'A ajouté un participant à un groupe',
      participant_removed: 'A retiré un participant d’un groupe',
    },
  },

  access: {
    intro:
      'Ce que votre compte permet de faire. L’administration peut changer votre rôle ; l’effet est immédiat.',
    role: 'Votre rôle',
    permissions: {
      choose_providers: 'Choisir les services de reconnaissance vocale et d’édition',
      view_participants:
        'Voir les textes, l’utilisation et les analyses des participants, par code',
      export_data: 'Exporter les données en CSV',
      manage_groups: 'Créer des groupes d’étude',
      view_costs: 'Voir le coût des services',
      manage_team: 'Inviter des personnes dans l’équipe et changer les rôles',
      view_access_log: 'Voir qui a ouvert ou exporté quoi',
      recover_documents: 'Récupérer des documents supprimés',
      see_examples: 'Voir les données d’exemple',
    },
    allowed: 'Vous pouvez',
    notAllowed: 'Réservé à l’administration',
  },
}
