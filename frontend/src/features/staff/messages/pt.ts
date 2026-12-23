import type { StaffMessages } from './en'

export const pt: StaffMessages = {
  title: 'Pesquisa',
  tabsLabel: 'Área da pesquisa',
  tabs: {
    access: 'Seu acesso',
  },

  access: {
    intro: 'O que a sua conta pode fazer. A administração pode mudar o seu papel; vale na hora.',
    role: 'Seu papel',
    permissions: {
      choose_providers:
        'Escolher os serviços de reconhecimento de fala e de edição, em Configurações',
      view_participants: 'Ver textos, uso e análises dos participantes, por código',
      export_data: 'Exportar dados em CSV',
      manage_groups: 'Criar grupos do estudo',
      view_costs: 'Ver quanto custam os serviços',
      manage_team: 'Convidar pessoas para a equipe e mudar papéis',
      view_access_log: 'Ver quem abriu ou exportou o quê',
      recover_documents: 'Recuperar documentos apagados',
    },
    allowed: 'Você pode',
    notAllowed: 'Só a administração',
  },
}
