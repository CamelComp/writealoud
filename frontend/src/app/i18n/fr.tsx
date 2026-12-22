import type { Messages } from './en'

// French. Before ? ! : ; French typography wants a non-breaking space (\u00a0).

export const fr: Messages = {
  skipToContent: 'Aller au contenu',

  header: {
    home: 'WriteAloud, aller à Écrire',
    nav: 'Principal',
    write: 'Écrire',
    settings: 'Paramètres',
    profile: 'Profil',
  },

  profile: {
    title: 'Profil',
    close: 'Fermer',
    signedOut: 'Vous n’êtes pas connecté.',
    soon: 'Les comptes arrivent bientôt. D’ici là, votre texte reste dans ce navigateur.',
    signIn: 'Se connecter',
    createAccount: 'Créer un compte',
    documents: 'Mes documents',
    guest:
      'Vous pouvez utiliser WriteAloud sans compte. Rien n’est enregistré\u00a0: copiez ou téléchargez votre texte avant de partir.',
    signedInAs: 'Connecté en tant que',
    signOut: 'Se déconnecter',
    signOutConfirm: 'Se déconnecter\u00a0? Le texte à l’écran sera effacé.',
    documentsSoon: 'Les documents enregistrés arrivent bientôt.',
    version: (version) => `WriteAloud v${version}`,
  },

  auth: {
    email: 'E-mail',
    password: 'Mot de passe',
    newPassword: 'Nouveau mot de passe',
    passwordHint: 'Au moins 8 caractères.',
    wait: 'Un instant…',
    forgot: 'Mot de passe oublié\u00a0?',
    noAccount: 'Pas encore de compte\u00a0?',
    haveAccount: 'Vous avez déjà un compte\u00a0?',
    backToSignIn: 'Retour à la connexion',
    askNewLink: 'Demander un nouveau lien',
    continueAsGuest: 'Continuer sans compte',
    checkEmail: 'Consultez vos e-mails',
    linkFailed: 'Ce lien a expiré ou a déjà été utilisé. Connectez-vous ou demandez-en un nouveau.',
    ended: 'Votre session est terminée. Reconnectez-vous.',
    confirmSent: (email) =>
      `Nous avons envoyé un lien à ${email}. Ouvrez-le pour confirmer votre adresse. Si vous avez déjà un compte, connectez-vous.`,
    resetSent: (email) =>
      `Si ${email} a un compte, un lien pour choisir un nouveau mot de passe est en route.`,
    modes: {
      'sign-in': {
        title: 'Se connecter',
        intro: 'Utilisez l’e-mail et le mot de passe de votre compte.',
        submit: 'Se connecter',
      },
      'sign-up': {
        title: 'Créer un compte',
        intro: 'Il suffit d’un e-mail et d’un mot de passe.',
        submit: 'Créer un compte',
      },
      'forgot-password': {
        title: 'Mot de passe oublié',
        intro: 'Nous vous enverrons un lien pour en choisir un nouveau.',
        submit: 'Envoyer le lien',
      },
      'new-password': {
        title: 'Nouveau mot de passe',
        intro: 'Choisissez un nouveau mot de passe pour votre compte.',
        submit: 'Enregistrer',
      },
    },
    problems: {
      missing: 'Remplissez tous les champs.',
      invalid_credentials:
        'Cet e-mail et ce mot de passe ne correspondent pas. Vérifiez-les et réessayez.',
      email_not_confirmed:
        'Confirmez d’abord votre e-mail\u00a0: ouvrez le lien que nous vous avons envoyé.',
      email_taken: 'Cet e-mail a déjà un compte. Connectez-vous.',
      email_invalid: 'Cette adresse e-mail ne semble pas correcte.',
      weak_password: 'Choisissez un mot de passe plus solide, d’au moins 8 caractères.',
      same_password: 'Choisissez un mot de passe différent de l’actuel.',
      email_not_allowed:
        'Nous ne pouvons pas encore envoyer d’e-mails à cette adresse. Contactez l’équipe WriteAloud.',
      too_many_attempts: 'Trop de tentatives. Attendez un peu et réessayez.',
      signup_disabled: 'La création de comptes est fermée pour le moment.',
      session_missing: 'Ce lien n’est plus valable. Demandez-en un nouveau.',
      network: 'Impossible de joindre le serveur. Vérifiez votre connexion et réessayez.',
      unknown: 'Un problème est survenu. Veuillez réessayer.',
    },
  },

  settings: {
    title: 'Paramètres',
    savedHere: 'Enregistré dans ce navigateur uniquement.',
    language: 'Langue',
    languageLabel: 'Langue du site',
    testServices: 'Services de test',
    testServicesIntro:
      'Réservé au développement et à l’équipe de recherche. Les participants utilisent toujours les services par défaut, pour que tous ceux d’une même étude aient les mêmes.',
    asr: 'Reconnaissance vocale',
    llm: 'Révision du texte',
    useDefaults: 'Revenir aux valeurs par défaut',
    isDefault: '(par défaut)',
    unavailable: 'indisponible',
    serverUnreachable: 'Serveur injoignable',
    checking: 'Vérification du serveur…',
    online: (version) => `Serveur en ligne (v${version})`,
    offline: (message) => `Serveur injoignable (${message})`,
  },

  levels: {
    1: {
      name: 'Minimal',
      hint: 'Corrige la grammaire et les lapsus. Garde vos phrases.',
      detail:
        'Supprime les «\u00a0euh\u00a0», les mots répétés et les reprises, corrige la grammaire et la ponctuation. Vos phrases et leur ordre restent les mêmes.',
    },
    2: {
      name: 'Moyen',
      hint: 'Rend aussi les phrases plus naturelles.',
      detail:
        'Tout ce que fait Minimal, plus couper, joindre ou reformuler les phrases pour qu’elles se lisent naturellement. L’ordre de vos idées reste le même.',
    },
    3: {
      name: 'Maximal',
      hint: 'Peut réorganiser et réécrire le texte.',
      detail:
        'Révise comme un bon éditeur\u00a0: peut réordonner et réécrire librement, sans ajouter ni retirer d’information.',
    },
  },

  levelPicker: {
    legend: 'Niveau de l’IA',
    notYet: (level) => `La version ${level} n’existe pas encore.`,
    generate: (level) => `Générer la version ${level}`,
    generateHint: 'Faite à partir de ce que vous avez dit. Vos autres versions ne changent pas.',
    generating: (level) => `Rédaction de la version ${level}…`,
    generateFailed: 'Cette version n’a pas pu être générée.',
    retry: 'Réessayer',
  },

  write: {
    title: 'Écrire',
    stillRecording: (silence, stopsInS) => (
      <>
        <span className="font-semibold">Vous enregistrez toujours{'\u00a0'}?</span> Nous n’avons
        rien entendu depuis {silence}. L’enregistrement s’arrête dans{' '}
        <span className="tabular-nums">{stopsInS}</span>
        {'\u00a0'}s.
      </>
    ),
    keepRecording: 'Continuer l’enregistrement',
    stoppedForSilence: (silence) =>
      `Enregistrement arrêté après ${silence} de silence. Votre texte est conservé.`,
    duration: (seconds) =>
      seconds === 60
        ? 'une minute'
        : seconds % 60 === 0
          ? `${seconds / 60}\u00a0minutes`
          : `${seconds}\u00a0secondes`,
  },

  dock: {
    clearConfirm: 'Effacer tout le texte\u00a0?',
    clearConfirmYes: 'Effacer',
    cancel: 'Annuler',
    undo: 'Annuler',
    undoClear: 'Annuler l’effacement',
    undoRecording: 'Annuler le dernier enregistrement',
    clear: 'Effacer',
    copy: 'Copier le texte',
    copied: 'Copié',
    copyFailed: 'Impossible de copier. Sélectionnez le texte et copiez-le vous-même.',
    download: 'Télécharger en .txt',
    start: 'Commencer la dictée',
    stop: 'Arrêter la dictée',
    discard: 'Abandonner cet enregistrement',
    allowMicrophone: 'Autorisez le micro si votre navigateur le demande',
    listening: 'À l’écoute',
    seconds: (n) => `${n}\u00a0secondes`,
    finishing: 'Finalisation du texte…',
  },

  listen: {
    listen: 'Écouter',
    controls: 'Lecture à voix haute',
    reading: 'Lecture en cours',
    paused: 'En pause',
    progress: (n, total) => `Phrase ${n} sur ${total}`,
    pause: 'Pause',
    resume: 'Reprendre',
    stop: 'Arrêter la lecture',
    speed: 'Vitesse',
    rate: (rate) => `${String(rate).replace('.', ',')}×`,
    failed:
      'Votre navigateur n’a pas pu lire le texte à voix haute. Réessayez ou utilisez un autre navigateur.',
    dismiss: 'Fermer',
  },

  panes: {
    said: 'Ce que vous avez dit',
    edited: 'Texte révisé',
    editedTab: 'Révisé',
    tabs: 'Versions du texte',
    updated: '(mis à jour)',
    yourText: 'Votre texte',
    byRecording: 'Ce que vous avez dit et texte révisé, par enregistrement',
    saidOf: (n) => `Enregistrement ${n}, ce que vous avez dit\u00a0: `,
    editedOf: (n) => `Enregistrement ${n}, révisé\u00a0:`,
    emptySaid: 'Vos mots exacts s’affichent ici pendant que vous parlez.',
    emptyTitle: 'Votre texte apparaîtra ici.',
    emptyBody:
      'Choisissez à quel point l’IA peut modifier, appuyez sur le micro et parlez. Faites des pauses quand vous voulez.',
    dropped: 'La connexion a été coupée ici, ce passage n’est peut-être pas entièrement révisé.',
    addMore: 'Appuyez sur le micro pour ajouter du texte.',
    finishing: 'Finalisation du texte…',
    gettingReady: 'Préparation…',
    listening: 'À l’écoute…',
    listeningPending: 'À l’écoute… vos nouveaux mots seront révisés après une courte pause.',
  },

  errors: {
    bad_message: 'Un problème est survenu en communiquant avec le serveur. Veuillez réessayer.',
    unsupported_protocol: 'Cette page n’est plus à jour. Rechargez-la et réessayez.',
    unsupported_audio: 'L’audio de votre micro n’a pas pu être traité.',
    unauthorized: 'Votre session a expiré. Reconnectez-vous.',
    forbidden: 'Ce document n’est pas disponible.',
    limit_exceeded:
      'Vous avez atteint la durée maximale d’enregistrement. Votre texte actuel est conservé.',
    asr_unavailable: 'La reconnaissance vocale ne répond pas. Réessayez dans un instant.',
    llm_unavailable: 'La révision prend du retard\u00a0; vos mots sont toujours transcrits.',
    internal: 'Un problème est survenu de notre côté. Veuillez réessayer.',
    mic_blocked:
      'L’accès au micro a été bloqué. Autorisez-le dans les réglages du navigateur pour dicter.',
    mic_missing: 'Aucun micro n’a été trouvé.',
    mic_failed: 'Le micro n’a pas pu démarrer.',
    connection_lost: 'La connexion a été perdue. Votre texte jusqu’ici est affiché.',
  },
}
