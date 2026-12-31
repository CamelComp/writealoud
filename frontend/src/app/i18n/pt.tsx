import type { Messages } from './en'

// Brazilian Portuguese.

export const pt: Messages = {
  skipToContent: 'Pular para o conteúdo',

  header: {
    home: 'WriteAloud, página inicial',
    nav: 'Principal',
    write: 'Escrever',
    documents: 'Documentos',
    profile: 'Perfil',
  },

  profile: {
    title: 'Perfil',
    close: 'Fechar',
    signedOut: 'Você não está conectado.',
    soon: 'As contas chegam em breve. Até lá, o seu texto fica neste navegador.',
    signIn: 'Entrar',
    createAccount: 'Criar conta',
    documents: 'Meus documentos',
    guest:
      'Você pode usar o WriteAloud sem conta. Nada é salvo: copie ou baixe o seu texto antes de sair.',
    signedInAs: 'Você entrou como',
    signOut: 'Sair',
    signOutConfirm: 'Sair da conta? O que ainda não foi salvo será perdido.',
    version: (version) => `WriteAloud v${version}`,
  },

  auth: {
    email: 'E-mail',
    password: 'Senha',
    newPassword: 'Nova senha',
    passwordHint: 'Pelo menos 8 caracteres.',
    wait: 'Um momento…',
    forgot: 'Esqueceu a senha?',
    noAccount: 'Ainda não tem conta?',
    haveAccount: 'Já tem conta?',
    backToSignIn: 'Voltar para Entrar',
    askNewLink: 'Pedir um novo link',
    continueAsGuest: 'Continuar sem conta',
    checkEmail: 'Confira o seu e-mail',
    linkFailed: 'Esse link expirou ou já foi usado. Entre na conta ou peça um novo.',
    ended: 'Sua sessão terminou. Entre de novo.',
    confirmSent: (email) =>
      `Enviamos um link para ${email}. Abra-o para confirmar o seu endereço. Se você já tem conta, basta entrar.`,
    resetSent: (email) =>
      `Se ${email} tiver uma conta, um link para escolher uma nova senha está a caminho.`,
    modes: {
      'sign-in': {
        title: 'Entrar',
        intro: 'Use o e-mail e a senha da sua conta.',
        submit: 'Entrar',
      },
      'sign-up': {
        title: 'Criar conta',
        intro: 'Você só precisa de um e-mail e uma senha.',
        submit: 'Criar conta',
      },
      'forgot-password': {
        title: 'Esqueci a senha',
        intro: 'Vamos enviar um link para você escolher uma nova.',
        submit: 'Enviar link',
      },
      'new-password': {
        title: 'Nova senha',
        intro: 'Escolha uma nova senha para a sua conta.',
        submit: 'Salvar senha',
      },
    },
    problems: {
      missing: 'Preencha todos os campos.',
      invalid_credentials:
        'Esse e-mail e essa senha não combinam. Confira os dois e tente de novo.',
      email_not_confirmed: 'Confirme o seu e-mail primeiro: abra o link que enviamos.',
      email_taken: 'Esse e-mail já tem uma conta. Entre com ela.',
      email_invalid: 'Esse endereço de e-mail não parece correto.',
      weak_password: 'Escolha uma senha mais forte, com pelo menos 8 caracteres.',
      same_password: 'Escolha uma senha diferente da atual.',
      email_not_allowed:
        'Ainda não conseguimos enviar e-mails para esse endereço. Fale com a equipe do WriteAloud.',
      too_many_attempts: 'Tentativas demais. Espere um pouco e tente de novo.',
      signup_disabled: 'A criação de contas está fechada no momento.',
      session_missing: 'Esse link não vale mais. Peça um novo.',
      network: 'Não foi possível falar com o servidor. Confira a conexão e tente de novo.',
      unknown: 'Algo deu errado. Tente de novo.',
    },
  },

  documents: {
    title: 'Meus documentos',
    new: 'Novo documento',
    loading: 'Carregando seus documentos…',
    listFailed: 'Não deu para carregar seus documentos.',
    emptyTitle: 'Nenhum documento ainda.',
    emptyBody: 'Toque em Novo documento e depois no microfone. Tudo o que você ditar fica salvo.',
    untitled: 'Documento sem título',
    titleLabel: 'Título do documento',
    saveTitle: 'Salvar',
    rename: (name) => `Renomear ${name}`,
    delete: (name) => `Apagar ${name}`,
    deleteConfirm: (name) =>
      `Apagar “${name}”? Você não poderá recuperá-lo. A equipe do WriteAloud ainda pode restaurá-lo por 30 dias; depois, ele é apagado de vez.`,
    deleteYes: 'Apagar',
    deletedNotice: 'Documento apagado.',
    deleteFailed: 'Não deu para apagar o documento. Tente de novo.',
    renameFailed: 'Não deu para salvar o título.',
    meta: (date, recordings) =>
      `Alterado em ${date} · ${recordings === 1 ? '1 gravação' : `${recordings} gravações`}`,
    openNow: 'Aberto',
    blocked: {
      recording: 'Pare a gravação para abrir outro documento.',
      unsaved:
        'O texto da tela de escrita ainda não foi salvo. Salve ou limpe o texto para abrir outro documento.',
    },
    signInToOpen: 'Entre na sua conta para abrir este documento.',
    sessionEnded: 'Não está sendo salvo: sua sessão terminou.',
    limit:
      'Você tem 100 documentos, o máximo por conta, então este texto não está salvo. Apague um em Documentos e tente de novo.',
    unavailable: 'Não é possível salvar agora. Copie ou baixe seu texto antes de sair.',
    opening: 'Abrindo o documento…',
    notFound: 'Este documento não existe, ou não é seu.',
    loadFailed: 'Não deu para abrir o documento. Confira sua conexão e tente de novo.',
    backToList: 'Ir para meus documentos',
    saving: 'Salvando…',
    saved: 'Salvo',
    notSaved: 'Ainda não salvo, tentando de novo.',
    retryNow: 'Tentar agora',
    conflict:
      'Este documento foi alterado em outra aba ou aparelho. Para não sobrescrever essa alteração, o que você faz aqui não está mais sendo salvo. Copie ou baixe seu texto e recarregue.',
    reload: 'Recarregar a versão salva',
    deleted: 'Este documento foi apagado em outro lugar. Seu texto continua aqui.',
    saveAsNew: 'Salvar como novo documento',
  },

  settings: {
    languageLabel: 'Idioma do site',
    timeZoneLabel: 'Fuso horário',
    timeZones: { 'America/Toronto': 'Canadá (Toronto)', 'America/Sao_Paulo': 'Brasil (Brasília)' },
    testServices: 'Serviços de teste',
    testServicesIntro:
      'Só para desenvolvimento e para a equipe de pesquisa. Os participantes sempre usam os serviços padrão, para que todos num estudo usem os mesmos.',
    asr: 'Reconhecimento de fala',
    llm: 'Edição do texto',
    useDefaults: 'Usar os padrões',
    isDefault: '(padrão)',
    unavailable: 'indisponível',
    serverUnreachable: 'Servidor fora do ar',
    checking: 'Verificando o servidor…',
    online: (version) => `Servidor no ar (v${version})`,
    offline: (message) => `Servidor fora do ar (${message})`,
  },

  levels: {
    1: {
      name: 'Mínimo',
      hint: 'Corrige gramática e deslizes. Mantém suas frases.',
      detail:
        'Tira os "é…", palavras repetidas e autocorreções, corrige gramática e pontuação. Suas frases e a ordem delas continuam iguais.',
    },
    2: {
      name: 'Médio',
      hint: 'Também deixa as frases mais naturais.',
      detail:
        'Tudo do Mínimo, e ainda divide, junta ou reescreve frases para que soem naturais. A ordem das suas ideias continua igual.',
    },
    3: {
      name: 'Máximo',
      hint: 'Pode reorganizar e reescrever o texto.',
      detail:
        'Edita como um bom editor: pode reordenar e reescrever à vontade, sem acrescentar nem tirar informação.',
    },
  },

  levelPicker: {
    legend: 'Nível da IA',
    notYet: (level) => `Ainda não existe a versão ${level}.`,
    generate: (level) => `Gerar versão ${level}`,
    generateHint: 'Feita a partir do que você disse. As outras versões continuam como estão.',
    generating: (level) => `Escrevendo a versão ${level}…`,
    generateFailed: 'Não foi possível gerar esta versão.',
    retry: 'Tentar de novo',
  },

  write: {
    title: 'Escrever',
    stillRecording: (silence, stopsInS) => (
      <>
        <span className="font-semibold">Ainda gravando?</span> Não ouvimos nada há {silence}. A
        gravação para em <span className="tabular-nums">{stopsInS}</span> s.
      </>
    ),
    keepRecording: 'Continuar gravando',
    stoppedForSilence: (silence) =>
      `A gravação parou depois de ${silence} de silêncio. Seu texto foi mantido.`,
    duration: (seconds) =>
      seconds === 60
        ? 'um minuto'
        : seconds % 60 === 0
          ? `${seconds / 60} minutos`
          : `${seconds} segundos`,
  },

  dock: {
    clearConfirm: 'Limpar todo o texto?',
    clearConfirmYes: 'Limpar',
    cancel: 'Cancelar',
    undo: 'Desfazer',
    undoClear: 'Desfazer limpeza',
    undoRecording: 'Desfazer última gravação',
    clear: 'Limpar',
    copy: 'Copiar texto',
    copied: 'Copiado',
    copyFailed: 'Não deu para copiar. Selecione o texto e copie você mesmo.',
    download: 'Baixar .txt',
    downloadDocx: 'Baixar .docx',
    exportFailed: 'Não deu para gerar o arquivo .docx. Tente de novo ou baixe o .txt.',
    start: 'Começar a ditar',
    stop: 'Parar de ditar',
    discard: 'Descartar esta gravação',
    allowMicrophone: 'Permita o microfone se o navegador pedir',
    listening: 'Ouvindo',
    seconds: (n) => `${n} segundos`,
    finishing: 'Finalizando o texto…',
  },

  listen: {
    listen: 'Ouvir',
    controls: 'Leitura em voz alta',
    reading: 'Lendo em voz alta',
    paused: 'Pausado',
    progress: (n, total) => `Frase ${n} de ${total}`,
    pause: 'Pausar',
    resume: 'Continuar',
    stop: 'Parar leitura',
    speed: 'Velocidade',
    rate: (rate) => `${String(rate).replace('.', ',')}×`,
    failed:
      'O navegador não conseguiu ler o texto em voz alta. Tente de novo ou use outro navegador.',
    dismiss: 'Fechar',
  },

  panes: {
    said: 'O que você disse',
    edited: 'Texto editado',
    editedTab: 'Editado',
    tabs: 'Versões do texto',
    updated: '(atualizado)',
    yourText: 'Seu texto',
    byRecording: 'O que você disse e texto editado, por gravação',
    saidOf: (n) => `Gravação ${n}, o que você disse: `,
    editedOf: (n) => `Gravação ${n}, editado:`,
    emptySaid: 'Suas palavras exatas aparecem aqui enquanto você fala.',
    spoken: {
      en: 'Idioma falado: inglês',
      fr: 'Idioma falado: francês',
      pt: 'Idioma falado: português',
    },
    emptyTitle: 'Seu texto vai aparecer aqui.',
    emptyBody:
      'Escolha o quanto a IA pode mudar, aperte o microfone e fale. Faça pausas quando quiser.',
    dropped: 'A conexão caiu aqui, então este trecho pode não estar totalmente editado.',
    addMore: 'Aperte o microfone para acrescentar mais.',
    finishing: 'Finalizando o texto…',
    gettingReady: 'Preparando…',
    listening: 'Ouvindo…',
    listeningPending: 'Ouvindo… suas novas palavras serão editadas depois de uma pausa breve.',
  },

  errors: {
    bad_message: 'Algo deu errado na comunicação com o servidor. Tente de novo.',
    unsupported_protocol: 'Esta página está desatualizada. Recarregue e tente de novo.',
    unsupported_audio: 'Não foi possível processar o áudio do seu microfone.',
    unauthorized: 'Sua sessão expirou. Entre de novo.',
    forbidden: 'Este documento não está disponível.',
    save_failed:
      'Esta gravação ainda não foi salva. Ela continua na tela e será salva em instantes.',
    limit_exceeded: 'Você chegou ao tempo máximo de gravação. Seu texto até aqui está salvo.',
    asr_unavailable: 'O reconhecimento de fala não está respondendo. Tente de novo daqui a pouco.',
    llm_unavailable: 'A edição está atrasada; suas palavras continuam sendo transcritas.',
    internal: 'Algo deu errado do nosso lado. Tente de novo.',
    mic_blocked:
      'O acesso ao microfone foi bloqueado. Permita nas configurações do navegador para ditar.',
    mic_missing: 'Nenhum microfone foi encontrado.',
    mic_failed: 'Não foi possível ligar o microfone.',
    connection_lost: 'A conexão caiu. Seu texto até aqui está na tela.',
  },
}
