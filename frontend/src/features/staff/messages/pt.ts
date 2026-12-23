import type { StaffMessages } from './en'

export const pt: StaffMessages = {
  title: 'Pesquisa',
  tabsLabel: 'Área da pesquisa',
  tabs: {
    overview: 'Visão geral',
    participants: 'Participantes',
    documents: 'Documentos',
    trash: 'Lixeira',
    team: 'Equipe',
    log: 'Registro de acessos',
    access: 'Seu acesso',
  },

  common: {
    loading: 'Carregando…',
    failed: 'Não foi possível carregar. Verifique a conexão e tente de novo.',
    missing: 'Isto não existe ou não está mais disponível.',
    retry: 'Tentar de novo',
    cancel: 'Cancelar',
    timeZone: (zone) => `Horários no seu fuso: ${zone}.`,
  },

  team: {
    members: 'Membros',
    name: 'Nome',
    role: 'Papel',
    actions: 'Ações',
    you: '(você)',
    noName: 'Sem nome',
    roleOf: (name) => `Papel de ${name}`,
    changeRole: 'Mudar papel',
    roleConfirm: (name, role) => `Mudar ${name} para ${role}? Vale na hora.`,
    remove: 'Remover',
    removeName: (name) => `Remover ${name}`,
    removeConfirm: (name) =>
      `Remover ${name} da equipe? A pessoa volta a ser participante: fica com os documentos dela, que passam a contar nos dados do estudo.`,
    lastAdmin:
      'Esta é a única pessoa na administração. Dê esse papel a outra pessoa antes e tente de novo.',
    changeFailed: 'Não foi possível fazer isso. Tente de novo.',
    invite: 'Convidar alguém',
    inviteIntro:
      'Cria um link que vale uma vez. Envie você mesmo: o WriteAloud não manda e-mail. Quem abrir entra na conta e confirma.',
    inviteName: 'Nome para reconhecer a pessoa',
    inviteNameExample: 'Assistente de pesquisa 1',
    validFor: 'Vale por',
    days: (n) => (n === 1 ? '1 dia' : `${n} dias`),
    makeLink: 'Criar link',
    linkFor: (name) => `Link do convite para ${name}`,
    linkOnce:
      'Copie agora: ele não aparece de novo. Quem tiver o link pode usá-lo, então envie só para essa pessoa.',
    copyLink: 'Copiar link',
    copied: 'Copiado',
    copyFailed: 'Não foi possível copiar. Selecione o link e copie.',
    pending: 'Convites pendentes',
    noInvites: 'Nenhum convite pendente.',
    invitedBy: 'Quem convidou',
    expires: 'Vale até',
    expired: 'Vencido',
    cancelInvite: 'Cancelar convite',
    cancelInviteOf: (name) => `Cancelar o convite de ${name}`,
  },

  log: {
    title: 'Registro de acessos',
    intro:
      'O que a equipe fez com os dados e os papéis das pessoas. Nada aqui pode ser mudado nem apagado, e nunca guarda o que um texto dizia.',
    filter: 'Mostrar',
    all: 'Tudo',
    when: 'Quando',
    who: 'Quem',
    what: 'O quê',
    about: 'Sobre',
    byHand: 'Linha de comando',
    noName: 'Sem nome',
    empty: 'Nada ainda.',
    newer: 'Mais recentes',
    older: 'Mais antigos',
    fromTo: (from, to) => `${from} → ${to}`,
    actions: {
      invite_created: 'Criou um convite',
      invite_cancelled: 'Cancelou um convite',
      invite_accepted: 'Entrou na equipe',
      role_changed: 'Mudou um papel',
      document_opened: 'Abriu um texto',
      document_recovered: 'Recuperou um documento',
      data_exported: 'Exportou dados',
    },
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
