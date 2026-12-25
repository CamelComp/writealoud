import type { StaffMessages } from './en'

export const fr: StaffMessages = {
  title: 'Recherche',
  tabsLabel: 'Espace de recherche',
  tabs: {
    access: 'Votre accès',
  },

  access: {
    intro:
      'Ce que votre compte permet de faire. L’administration peut changer votre rôle ; l’effet est immédiat.',
    role: 'Votre rôle',
    permissions: {
      choose_providers:
        'Choisir les services de reconnaissance vocale et d’édition, dans Paramètres',
      view_participants:
        'Voir les textes, l’utilisation et les analyses des participants, par code',
      export_data: 'Exporter les données en CSV',
      manage_groups: 'Créer des groupes d’étude',
      view_costs: 'Voir le coût des services',
      manage_team: 'Inviter des personnes dans l’équipe et changer les rôles',
      view_access_log: 'Voir qui a ouvert ou exporté quoi',
      recover_documents: 'Récupérer des documents supprimés',
    },
    allowed: 'Vous pouvez',
    notAllowed: 'Réservé à l’administration',
  },
}
