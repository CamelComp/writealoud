import type { Messages } from './en'

// Brazilian Portuguese.

export const pt: Messages = {
  skipToContent: 'Pular para o conteúdo',

  header: {
    home: 'WriteAloud, ir para Escrever',
    nav: 'Principal',
    write: 'Escrever',
    settings: 'Configurações',
    help: 'Ajuda',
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
    version: (version) => `WriteAloud v${version}`,
  },

  settings: {
    title: 'Configurações',
    savedHere: 'Salvo só neste navegador.',
    language: 'Idioma',
    languageLabel: 'Idioma do site',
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

  help: {
    title: 'Como o WriteAloud funciona',
    steps: [
      'Escolha o quanto a IA pode mudar o seu texto.',
      <>
        Aperte o microfone vermelho (ou <kbd className="font-semibold">Alt</kbd> +{' '}
        <kbd className="font-semibold">R</kbd>) e fale naturalmente. Pode fazer pausas.
      </>,
      <>
        Suas palavras aparecem à esquerda, em <strong>O que você disse</strong>. Depois de cada
        pausa, a IA as ajeita à direita, em <strong>Texto editado</strong>.
      </>,
      'Aperte o microfone de novo para parar. Grave outra vez para acrescentar; o que você já escreveu continua como está.',
    ],
    levels: 'Os três níveis',
    promise:
      'Em nenhum nível a IA acrescenta ideias ou tira algo do que você disse. Seu áudio não é guardado.',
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
    start: 'Começar a ditar',
    stop: 'Parar de ditar',
    discard: 'Descartar esta gravação',
    allowMicrophone: 'Permita o microfone se o navegador pedir',
    listening: 'Ouvindo',
    seconds: (n) => `${n} segundos`,
    finishing: 'Finalizando o texto…',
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
