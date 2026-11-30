// French strings (vous). Terms follow the app's French glossary (docs/i18n/glossary-fr.md).
// Keep this file and en.ts in step: every key exists in both.
import type en from './en';

const GITHUB = 'https://github.com/TheIcarusWings/MyPrepstock';
const OFF = 'https://fr.openfoodfacts.org';

/** French typography: a narrow no-break space before ; : ! ? and inside « », a no-break space before units. */
function typo<T>(v: T): T {
  if (typeof v === 'string') {
    return v
      .replace(/ ([:;?!»%])/g, ' $1')
      .replace(/« /g, '« ')
      .replace(/(\d) (L|kcal|kg|g|mg|h|%)(?![\p{L}])/gu, '$1 $2') as T;
  }
  if (Array.isArray(v)) return v.map(typo) as T;
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, typo(x)])) as T;
  return v;
}

const fr: typeof en = typo({
  code: 'fr',
  htmlLang: 'fr',
  ogLocale: 'fr_FR',
  name: 'Français',
  short: 'FR',
  sp: ' ',

  meta: {
    title: 'MyPrepstock : sachez combien de temps dureront vos réserves',
    description:
      'Un inventaire gratuit pour vos provisions d’urgence : garde-manger longue durée, eau stockée, carburant, médicaments et sacs d’urgence. Rappels de rotation et jours d’autonomie. Entièrement hors ligne, sans compte, et votre inventaire ne nous est jamais envoyé.',
    ogAlt: 'MyPrepstock. Autonomie de 5 jours : l’eau manque en premier.',
  },

  a11y: {
    skip: 'Aller au contenu',
    home: 'Accueil MyPrepstock',
    mainNav: 'Principale',
    footerNav: 'Pied de page',
    theme: 'Thème de couleur',
    themeToLight: 'Passer au thème clair',
    themeToDark: 'Passer au thème sombre',
    language: 'Langue',
    menu: 'Menu',
  },

  nav: {
    how: 'Comment ça marche',
    readiness: 'Préparation',
    privacy: 'Confidentialité',
    open: 'Open source',
    faq: 'FAQ',
    follow: 'Suivre sur GitHub',
  },

  where: {
    label: 'Où sont les réserves',
    home: 'À la maison',
    bag: 'Sac d’urgence',
    note: 'Deux endroits, un seul inventaire : ce qui est rangé à la maison et ce qui est dans le sac près de la porte.',
  },

  hero: {
    eyebrow: 'Inventaire pour la préparation',
    title: 'Sachez combien de temps dureront vos réserves.',
    lead:
      'MyPrepstock est un inventaire pour un garde-manger longue durée, de l’eau stockée, du carburant, des médicaments, des piles et des sacs d’urgence. Il suit ce que vous avez, où cela se trouve et quand le renouveler, et calcule votre autonomie en jours. Entièrement hors ligne. Sans compte. Votre inventaire n’est jamais envoyé à nous ni à aucun de nos serveurs.',
    cta: 'Suivre sur GitHub',
    cta2: 'Voir comment ça marche',
    soon: 'Bientôt sur l’App Store et Zapstore.',
    free: 'Gratuit · open source · hors ligne',
    demoTitle: 'Essayez : touchez un article',
    demoHint: 'Touchez un équipement et regardez l’accueil. Chacun montre comment l’application le suit.',
    reset: 'Recommencer',
    scanned: 'Enregistré',
    announceAdded: 'Ajouté : {name}, {qty}. Autonomie de {days} jours.',
    announceReset: 'Étagère remise au stock de départ.',
    tagEmpty: 'Touchez un article pour voir sa fiche',
    tagLabels: ['Qté', 'Lieu', 'Date', 'Compte pour'],
  },

  // Strings shown inside the app mockups. They follow the app's French copy.
  app: {
    dashboard: 'Accueil',
    offline: 'Hors ligne',
    household: '2 adultes, 1 enfant, 1 chien · objectif de 7 jours',
    overall: 'Préparation globale',
    coveredFor: 'Autonomie de',
    days: 'jours',
    day: 'jour',
    dayForms: { one: 'jour', few: 'jours', many: 'jours', other: 'jours' },
    ofTarget: 'sur votre objectif de 7 jours',
    waterFirst: 'L’eau manque en premier. La nourriture tiendrait {n} jours.',
    foodFirst: 'La nourriture manque en premier. L’eau tiendrait {n} jours.',
    coverage: 'Autonomie',
    water: 'Eau',
    food: 'Alimentation',
    dogFood: 'Nourriture pour chiens',
    dogDetail: '3 kg à 250 g par jour',
    essentials: 'Indispensables',
    essentialsDetail: 'Liste de 8 articles',
    targetMet: 'Votre objectif de 7 jours est atteint.',
    metShort: 'objectif atteint',
    of: 'sur',
    shortFmt: 'manque {amount}',
    notYet: 'Non ajouté',
    added: 'Ajouté',
    tabs: ['Accueil', 'Inventaire', 'Scanner', 'Dates', 'Réglages'],
    waterFormula: '3 personnes × 3 L + 1 chien × 1 L = 10 L par jour',
    foodFormula: '2 adultes × 2 000 + 1 enfant × 1 400 = 5 400 kcal par jour',
    scan: 'Scanner',
    cameraPreview: 'Aperçu de l’appareil photo',
    pointAt: 'Visez le code-barres sur l’emballage',
    readAuto: 'Il est lu automatiquement. Inutile de toucher l’écran.',
    scanOffline:
      'Le scan fonctionne hors ligne. Les produits déjà scannés se remplissent depuis ce téléphone. Un nouveau produit peut être nommé à la main et complété plus tard.',
    enterManually: 'Saisir le code-barres',
    addItem: 'Ajouter un article',
    productChip: 'Eau minérale 1,5 L',
    expiryQ: 'Quand périme-t-il ?',
    expiryHint: 'Touchez un mois. Le jour correspond à la fin de ce mois.',
    quick: [
      ['+6 mois', 'mai 2027'],
      ['+1 an', 'nov. 2027'],
      ['+2 ans', 'nov. 2028'],
    ],
    months: ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'],
    noExpiry: 'Sans péremption',
    exactDate: 'Date exacte',
    expiryChip: 'nov. 2027',
    qtyQ: 'Combien ?',
    qtyHint: 'Comptez ce que vous rangez maintenant.',
    bottles: 'bouteilles',
    changeUnit: 'Changer d’unité',
    qtyNote: '12 bouteilles = 18 L, soit environ 1,8 jour d’eau pour votre foyer.',
    done: 'Terminé',
    usualPlace: 'Va dans le garage, le lieu habituel de ce produit.',
    expiring: 'Dates limites',
    expiringSub: '8 lots à traiter d’ici 90 jours',
    byUrgency: 'Par urgence',
    oldestFirst: 'Le plus ancien d’abord',
    grpExpired: 'Périmés',
    grp7: 'Sous 7 jours',
    grp30: 'Sous 30 jours',
    grp90: 'Sous 90 jours',
    rows: {
      paracetamol: ['Paracétamol 500 mg', '20 comprimés · Salle de bain', 'il y a 24 jours', '31 oct. 2026'],
      milk: ['Lait UHT demi-écrémé 1 L', '2 briques · Garde-manger', '4 jours', '28 nov. 2026'],
      biscuits: ['Biscuits Petit-Beurre 200 g', '1 paquet · Garde-manger', '6 jours', '30 nov. 2026'],
      jerrican: ['Jerrican 10 L (rempli maison)', '2 récipients · 20 L · Garage', 'Renouveler dans 18 jours', '12 déc. 2026'],
      bars: ['Barres de céréales', '6 barres · Garde-manger', '21 jours', '15 déc. 2026'],
      pasta: ['Spaghetti 500 g', '2 paquets sur 5 · Garde-manger', '37 jours', '31 déc. 2026'],
      peach: ['Pêches au sirop 820 g', '1 boîte sur 3 · Garde-manger', '68 jours', '31 janv. 2027'],
    },
  },
  // Items on the hero rack. Water and food add up to the dashboard: 52,5 L and 32 480 kcal.
  items: {
    water: { name: 'Eau en bouteille 1,5 L', qty: '15 bouteilles', short: 'Eau en bouteille', place: 'Garde-manger', date: 'À consommer avant mars 2027', counts: '+22,5 L d’eau' },
    jerrican: { name: 'Jerrican 10 L, rempli maison', qty: '3 récipients', short: 'Jerricans', place: 'Garage', date: 'À renouveler avant le 12 déc. 2026', counts: '+30 L d’eau' },
    cans: { name: 'Conserves', qty: '20 boîtes', short: 'Conserves', place: 'Garde-manger', date: 'La plus ancienne : janv. 2027', counts: '+14 000 kcal' },
    buckets: { name: 'Riz et haricots, seaux scellés', qty: '5 kg', short: 'Seaux de nourriture', place: 'Cave', date: 'À consommer avant juin 2030', counts: '+18 480 kcal' },
    aid: { name: 'Trousse de premiers secours', qty: '1 trousse', short: 'Trousse de secours', place: 'Placard de l’entrée', date: 'À vérifier avant févr. 2027', counts: 'Indispensable, déjà compté' },
    radio: { name: 'Radio à manivelle et lampe frontale', qty: '1 radio, 1 lampe, 8 piles AA', short: 'Radio et lampe', place: 'Sac d’urgence', date: 'Piles : août 2029', counts: 'Indispensable : radio à piles' },
    stove: { name: 'Réchaud de camping et gaz', qty: '1 réchaud, 4 cartouches', short: 'Réchaud et gaz', place: 'Garage', date: 'Sans péremption', counts: 'Indispensable, déjà compté' },
    bag: { name: 'Sac d’urgence', qty: '1 sac, 23 articles', short: 'Sac d’urgence', place: 'Entrée', date: 'À revoir tous les 6 mois', counts: 'Indispensable : contient le sifflet' },
    dog: { name: 'Nourriture pour chiens 3 kg', qty: '1 sac', short: 'Nourriture chien', place: 'Garage', date: 'À consommer avant févr. 2027', counts: '12 jours pour le chien' },
  },

  problem: {
    kicker: 'Le problème',
    title: 'Un stock que vous ne pouvez pas compter n’est qu’une supposition.',
    lead: 'Un nouveau carton est poussé devant un ancien. Un an plus tard, la date et la quantité ne sont qu’une supposition.',
    points: [
      {
        title: 'La rotation se relâche',
        body: 'Premier entré, premier sorti fonctionne jusqu’à ce qu’un nouveau carton soit poussé devant un ancien. Les boîtes du fond périment, et vous les trouvez quand cela ne sert plus à rien.',
      },
      {
        title: 'Les jours d’autonomie sont une estimation approximative',
        body: 'Est-ce 30 jours d’eau pour quatre personnes et un chien, ou onze ? Des étagères pleines rassurent. Seul le calcul dit combien de temps cela tient.',
      },
      {
        title: 'Les tableurs se périment, les applis cloud bavardent',
        body: 'Un tableur est juste le jour où vous l’écrivez. Une appli d’inventaire dans le cloud est pire : elle met une liste de ce que vous stockez, et où, sur le serveur de quelqu’un d’autre.',
      },
    ],
    rackAlt: 'Une étagère en acier avec de l’eau en bouteille, des jerricans et un sac à dos en haut ; des conserves, un réchaud de camping, des cartouches de gaz et des seaux de nourriture au milieu ; une trousse de premiers secours, une radio, une lampe frontale, un porte-bloc et un sac de nourriture pour chiens en bas.',
  },

  how: {
    kicker: 'Comment ça marche',
    title: 'Enregistrer un carton prend quelques secondes.',
    lead: 'Une question à la fois, pendant que vous rangez. Pas de formulaires à remplir, et pas besoin de réseau.',
    steps: [
      {
        n: '1',
        title: 'Scannez le code-barres',
        body: 'Pointez l’appareil photo sur l’emballage. Le nom du produit est recherché pour vous, et tout ce que vous avez déjà scanné est reconnu sans connexion.',
        note: 'Pas de code-barres ? Nommez-le à la main.',
      },
      {
        n: '2',
        title: 'Touchez le mois de péremption',
        body: 'La plupart des étiquettes n’indiquent qu’un mois et une année, un seul toucher suffit donc. Les dates exactes existent pour les médicaments, et « Sans péremption » pour ce qui se conserve.',
        note: 'Pour l’eau remplie maison, c’est la date de remplissage qui est demandée.',
      },
      {
        n: '3',
        title: 'Indiquez la quantité',
        body: 'Comptez ce que vous rangez. Vous voyez tout de suite ce que cela vaut pour votre foyer : 12 bouteilles, environ 1,8 jour d’eau.',
        note: 'Il va au lieu habituel du produit. Changez-le quand vous voulez.',
      },
    ],
    stepLabel: 'Étape',
  },

  ready: {
    kicker: 'Jours d’autonomie',
    title: 'Les jours d’autonomie, face à l’objectif que vous fixez.',
    lead: 'Indiquez votre foyer et votre objectif : 72 heures, deux semaines, 30 jours, 90 jours. MyPrepstock calcule l’eau et la nourriture dont vous avez besoin par jour, combien de temps vos réserves tiendraient et ce qui manque en premier.',
    coveredFor: 'Autonomie de',
    days: 'jours',
    day: 'jour',
    dayForms: { one: 'jour', few: 'jours', many: 'jours', other: 'jours' },
    target: 'sur un objectif de {n} jours',
    calcTitle: 'Faites vos propres calculs',
    calcHint: 'Rien de ce que vous saisissez ici n’est enregistré ni envoyé nulle part.',
    adults: 'Adultes',
    children: 'Enfants',
    dogs: 'Chiens',
    fewer: 'Un de moins : {label}',
    more: 'Un de plus : {label}',
    targetLabel: 'Objectif',
    targets: [['3', '72 h'], ['14', '14 jours'], ['30', '30 jours'], ['90', '90 jours']],
    waterStored: 'Eau stockée',
    foodStored: 'Nourriture stockée',
    water: 'Eau',
    food: 'Alimentation',
    perDayFmt: '{v} par jour',
    shortByFmt: 'manque {v}',
    surplus: 'objectif atteint',
    waterFirst: 'L’eau manque en premier.',
    foodFirst: 'La nourriture manque en premier.',
    both: 'L’eau et la nourriture manquent en même temps.',
    met: 'Objectif atteint.',
    tankLabel: 'Réservoir d’eau : rempli à {pct} % de l’objectif',
    gapsTitle: 'Il liste aussi ce qui manque',
    gaps: [
      ['Ajoutez 17,5 L d’eau', 'Par exemple 12 bouteilles de 1,5 L'],
      ['Ajoutez 5 320 kcal de nourriture', 'Environ un jour de plus pour votre foyer'],
      ['2 indispensables manquants', 'Radio à piles · Sifflet'],
    ],
    defaults:
      'Valeurs par défaut : 3 L d’eau par personne et 1 L par chien et par jour, 2 000 kcal par adulte et 1 400 par enfant. Chaque valeur peut être modifiée. Les articles sans volume ni valeur énergétique sont listés comme « non comptabilisés », jamais devinés.',
  },

  rotate: {
    kicker: 'Rotation et rappels',
    title: 'Le plus ancien d’abord, sans liste papier.',
    lead: 'Chaque lot porte sa propre date et son lieu, et un toucher trie la liste pour que le plus ancien stock sorte en premier. L’eau scellée suit la date de l’étiquette ; les récipients que vous avez remplis vous-même reviennent tous les 6 mois pour être renouvelés. Les rappels sont programmés sur l’appareil, ils n’ont donc pas besoin de réseau.',
    ladderTitle: 'Trois rappels, puis un signalement clair',
    ladder: [
      { badge: '90 jours', title: 'Il est temps de prévoir un remplacement', cls: 'b90' },
      { badge: '30 jours', title: 'À utiliser ou à échanger ce mois-ci', cls: 'b30' },
      { badge: '7 jours', title: 'À utiliser cette semaine', cls: 'b7' },
      { badge: 'Périmé', title: 'Signalé clairement, jamais caché', cls: 'bx' },
    ],
    notifApp: 'MyPrepstock',
    notifTime: '09:00',
    notifTitle: '2 articles à utiliser cette semaine',
    notifBody: 'Le lait UHT demi-écrémé 1 L et les biscuits Petit-Beurre 200 g périment dans moins de 7 jours.',
  },

  privacy: {
    kicker: 'Hors ligne, privé, à vous',
    title: 'L’inventaire reste sur cet appareil.',
    lead: 'Un inventaire de vos provisions n’est pas quelque chose à confier à un service cloud. MyPrepstock n’a ni compte ni serveur : toute la liste vit sur votre appareil et fonctionne sans aucune connexion.',
    cards: [
      { title: 'Fonctionne quand le réseau est coupé', body: 'L’inventaire, l’accueil, le scan de codes-barres, la liste des dates limites et les rappels tournent tous sur l’appareil. Pas besoin de réseau, le jour J ou un autre jour.' },
      { title: 'Pas de compte, pas de serveur', body: 'Pas d’inscription, pas d’adresse e-mail, pas de mot de passe, pas de serveur de synchronisation. Nous ne recevons jamais l’inventaire, nous n’avons donc aucune liste à remettre.' },
      { title: 'Aucun suivi', body: 'Pas d’analyse, pas de SDK publicitaire, pas de rapport de plantage qui rappelle la maison. Il en va de même pour ce site.' },
    ],
    ledgerTitle: 'Ce qui quitte votre appareil',
    ledgerOn: 'Une seule requête, pour un code-barres que ce téléphone n’a pas encore vu (répétée seulement après des mois). Le numéro et la langue de l’application partent vers Open Food Facts, avec votre adresse IP et les données techniques habituelles d’une requête web. L’inventaire, non.',
    ledgerOff: 'Rien du tout.',
    rows: [
      ['Votre inventaire et les quantités', 'Reste sur l’appareil'],
      ['Lieux de stockage', 'Reste sur l’appareil'],
      ['Taille du foyer et objectifs', 'Reste sur l’appareil'],
      ['Fichiers d’export et feuille imprimée', 'Créés par vous, envoyés seulement là où vous les envoyez'],
      ['Copie de sécurité automatique', 'Dans le stockage privé de l’application. Sur iPhone, elle fait partie de votre propre sauvegarde d’appareil, si vous en utilisez une'],
    ],
    lookupRow: 'Numéro de code-barres',
    lookupOn: 'Envoyé à Open Food Facts avec la langue, le nom et la version de l’application, votre adresse IP et les données techniques habituelles d’une requête web, pour trouver le nom du produit',
    lookupOff: 'Non envoyé. Nommez les produits à la main',
    switchLabel: 'Recherche de produit',
    switchHint: 'Le même interrupteur se trouve dans les réglages de l’application.',
    more: 'Lire la politique de confidentialité',
  },

  open: {
    kicker: 'Open source',
    title: 'Open source à la sortie. Sans Google.',
    lead: 'Vous ne devriez pas avoir à croire une promesse de confidentialité sur parole. MyPrepstock sera publié sous licence GPL-3.0 à sa sortie, de sorte que chacun pourra lire le code, le compiler et vérifier ce qu’il fait. Le dépôt n’est pas encore public.',
    points: [
      { title: 'GPL-3.0', body: 'Le code source sera publié sous GPL-3.0 et restera libre. Une permission supplémentaire autorise la distribution dans les boutiques d’applications.' },
      { title: 'Android sans Google', body: 'La version Android n’a besoin ni des Play Services, ni de Firebase, ni des notifications push de Google. Elle est conçue pour fonctionner sur des systèmes comme GrapheneOS, CalyxOS et LineageOS.' },
      { title: 'Zapstore', body: 'Les versions Android sont signées et distribuées via Nostr par Zapstore.' },
      { title: 'Gratuit', body: 'Pas de publicité, pas d’abonnement, pas de compte.' },
    ],
    platformsTitle: 'Où elle fonctionnera',
    platforms: [
      { name: 'iPhone', where: 'App Store', status: 'Bientôt disponible' },
      { name: 'Android', where: 'Zapstore', status: 'Bientôt disponible' },
      { name: 'Web', where: 'Application web installable', status: 'Bientôt disponible' },
    ],
    cta: 'Lire le code sur GitHub',
  },

  extras: {
    kicker: 'Conçu pour une vraie réserve',
    title: 'Un inventaire papier et un fichier d’export.',
    items: [
      { title: 'Un inventaire papier', body: 'Imprimez tout l’inventaire sous forme de feuille PDF propre pour la porte de la réserve ou le sac d’urgence. Il fonctionne quand plus aucun appareil ne marche.' },
      { title: 'Export vers vos propres fichiers', body: 'Enregistrez tout dans un fichier que vous contrôlez : clé USB, disque chiffré, là où vous avez confiance. Importez-le sur un autre appareil.' },
    ],
  },

  faq: {
    kicker: 'Questions',
    title: 'Bon à savoir',
    items: [
      {
        q: 'Quand pourrai-je l’avoir ?',
        a: 'MyPrepstock est encore en développement et n’est pas sorti. Il arrive sur l’App Store pour iPhone et sur Zapstore pour Android, avec une application web installable. Cette page indiquera la date de sortie.',
      },
      {
        q: 'Combien coûtera-t-il ?',
        a: 'Rien pour l’utiliser. Pas de publicité, pas d’abonnement et pas de compte. Le code sera publié en open source à la sortie.',
      },
      {
        q: 'Fonctionne-t-il sans aucun internet ?',
        a: 'Oui. Consulter et modifier votre inventaire, scanner des codes-barres, l’accueil, la liste des dates limites et les rappels fonctionnent hors ligne. Seule la recherche du nom d’un code-barres jamais scanné demande une connexion, et vous pouvez saisir le nom à la place.',
      },
      {
        q: 'Quelles données quittent mon téléphone ?',
        a: 'Le code-barres d’un produit que ce téléphone n’a pas encore vu, envoyé à Open Food Facts avec la langue, le nom et la version de l’application, votre adresse IP et les données techniques habituelles d’une requête web. Vous pouvez le désactiver et saisir le nom. L’inventaire, les quantités et les lieux ne font pas partie de cette requête. Sur iPhone, votre propre sauvegarde d’appareil peut quand même inclure les données de l’application si vous avez activé la sauvegarde.',
      },
      {
        q: 'Y a-t-il une synchronisation ou une sauvegarde cloud ?',
        a: 'Il n’y a ni synchronisation ni serveur de notre part. L’application garde une copie de sécurité automatique dans son propre stockage privé. Sur iPhone, cette copie est incluse dans votre propre sauvegarde d’appareil (iCloud ou ordinateur) si vous en avez activé une ; sur Android, elle ne circule que par un transfert direct d’appareil à appareil vers un nouveau téléphone, jamais vers Google Drive ni vers une sauvegarde cloud. Pour une sauvegarde portable que vous contrôlez, exportez un fichier. Un inventaire papier imprimable sert de dernier recours.',
      },
      {
        q: 'Puis-je fixer un objectif de 30 ou 90 jours ?',
        a: 'Oui. L’objectif est un nombre de jours que vous choisissez, et l’accueil montre votre autonomie par rapport à lui, avec ce qui manque.',
      },
      {
        q: 'Comment les « jours d’autonomie » sont-ils calculés ?',
        a: 'À partir de votre foyer. L’eau nécessaire par jour est le nombre de personnes × litres par personne, plus les animaux. La nourriture est comptée en kilocalories par adulte et par enfant. Votre autonomie est la plus faible des deux, et l’application indique laquelle manque en premier. Les articles sans volume ni valeur énergétique sont listés comme « non comptabilisés » plutôt que devinés.',
      },
      {
        q: 'Peut-il suivre autre chose que la nourriture ?',
        a: 'Oui : carburant, piles, médicaments, premiers secours, fournitures pour animaux et tout ce que vous gardez, chacun avec une quantité, un lieu, des notes et une date facultative. Seuls l’eau et la nourriture comptent dans les jours d’autonomie ; le reste alimente la liste des indispensables et les rappels.',
      },
      {
        q: 'Fonctionne-t-il sur GrapheneOS ou d’autres téléphones sans Google ?',
        a: 'C’est une exigence de conception. La version Android n’utilise pas Google Play Services, et les rappels sont des notifications locales plutôt que des notifications push de Google.',
      },
    ],
  },

  final: {
    title: 'Vos réserves, comptées et à jour.',
    lead: 'Bientôt sur l’App Store et Zapstore.',
    cta: 'Suivre sur GitHub',
    cta2: 'Des questions ? Voir l’assistance',
  },

  footer: {
    tagline: 'Vos provisions d’urgence, comptées, renouvelées et prêtes. Hors ligne.',
    project: 'Projet',
    help: 'Aide',
    legal: 'Mentions légales',
    github: 'GitHub',
    issues: 'Signaler un problème',
    support: 'Assistance',
    contact: 'Contact',
    privacy: 'Politique de confidentialité',
    licence: 'Licence (GPL-3.0)',
    off: `Les noms de produits viennent d’<a href="${OFF}" rel="noopener">Open Food Facts</a>, disponible sous la <a href="https://opendatacommons.org/licenses/odbl/1-0/" rel="noopener">Open Database License</a>.`,
    free: 'MyPrepstock est gratuit, et son code sera publié sous GPL-3.0 à la sortie. Il n’y a ni publicité ni suivi, ni dans l’application ni sur ce site.',
    marks: 'App Store est une marque de service d’Apple Inc. MyPrepstock est un projet indépendant.',
    copyright: 'Contributeurs de MyPrepstock. Code qui sera publié sous GPL-3.0.',
  },

  legal: {
    updated: 'Dernière mise à jour',
    updatedDate: '27 novembre 2026',
    draft: 'Brouillon : cette politique doit être relue par le responsable du projet avant le lancement.',
    back: 'Retour à l’accueil',
  },

  privacyPage: {
    metaTitle: 'Politique de confidentialité · MyPrepstock',
    metaDescription:
      'MyPrepstock stocke votre inventaire uniquement sur votre appareil. Pas de compte, pas d’analyse, pas de cookies. La seule requête réseau facultative est une recherche de code-barres auprès d’Open Food Facts.',
    title: 'Politique de confidentialité',
    intro:
      'MyPrepstock est conçu pour que nous ne détenions pas vos données. Cette page explique, en langage simple, ce que font l’application et ce site.',
    summaryTitle: 'En bref',
    summary: [
      'L’application stocke votre inventaire sur votre appareil. Il n’y a ni compte ni serveur de notre part.',
      'Il n’y a ni analyse, ni publicité, ni traceur dans l’application ou sur ce site.',
      'La seule recherche que fait l’application envoie à Open Food Facts un numéro de code-barres, la langue, le nom et la version de l’application et les données techniques habituelles d’une requête web, et vous pouvez la désactiver.',
      'Ce site ne dépose aucun cookie.',
    ],
    sections: [
      {
        h: 'Qui est responsable',
        p: [
          'MyPrepstock est un projet indépendant, et son code sera publié en open source à la sortie. Pour toute question sur la confidentialité, écrivez à <a href="mailto:hello@myprepstock.com">hello@myprepstock.com</a>.',
        ],
      },
      {
        h: 'L’application',
        p: [
          '<strong>Vos données restent sur votre appareil.</strong> Les articles, les quantités, les lieux, les dates de péremption, la taille du foyer, les objectifs et les réglages sont enregistrés dans le stockage local de l’application sur votre téléphone ou navigateur. Nous ne les recevons pas et ne pouvons pas les voir.',
          '<strong>Pas de compte.</strong> L’application ne demande jamais de nom, d’adresse e-mail ni de mot de passe.',
          '<strong>Pas d’analyse.</strong> L’application ne contient aucun code d’analyse, de publicité ou de suivi, ni aucun SDK tiers qui envoie des données hors de l’appareil.',
          '<strong>Les notifications sont locales.</strong> Les rappels de péremption et de contrôle du kit sont programmés par l’application sur votre appareil. Ils ne passent pas par un serveur push.',
          '<strong>Appareil photo.</strong> L’appareil photo sert uniquement à lire les codes-barres et, quand vous le demandez, l’énergie et le poids d’une étiquette. Les images sont traitées sur l’appareil et ne sont ni enregistrées ni envoyées.',
          '<strong>Copie de sécurité et sauvegardes d’appareil.</strong> L’application garde une copie de sécurité automatique de votre inventaire dans son stockage privé. Sur iPhone, cette copie est incluse dans votre propre sauvegarde iPhone (iCloud ou ordinateur) si vous en avez activé une ; cette sauvegarde vous appartient et est gérée par Apple sous votre compte Apple, pas par nous. Sur Android, la copie ne circule que par un transfert direct d’appareil à appareil vers un nouveau téléphone. Elle n’est jamais envoyée vers Google Drive ni vers aucune autre sauvegarde cloud.',
          '<strong>Fichiers d’export.</strong> Lorsque vous exportez votre inventaire ou imprimez la feuille d’inventaire, le fichier est créé sur votre appareil et va uniquement là où vous l’envoyez avec la feuille de partage.',
        ],
      },
      {
        h: 'Recherche de code-barres (facultative)',
        p: [
          `Hormis le chargement des fichiers de l’application web elle-même (voir « L’application web » ci-dessous), c’est la seule requête réseau que fait l’application. Lorsque vous scannez un code-barres que l’application n’a pas encore vu, elle demande à <a href="${OFF}" rel="noopener">Open Food Facts</a> le nom du produit. Cette requête contient le numéro du code-barres, la langue, le nom et la version de l’application et la liste des informations produit demandées (dans les applications pour téléphone, le nom et la version figurent dans un identifiant qui indique aussi une adresse de contact générique). Comme toute requête internet, votre adresse IP et les données techniques habituelles parviennent à leurs serveurs ; dans l’application web, elles comprennent l’identifiant de votre navigateur et vos langues préférées. Elle ne contient rien sur votre foyer ou votre inventaire.`,
          'Les résultats sont enregistrés sur votre appareil, de sorte que le même produit n’est pas recherché à nouveau pendant des mois : un code-barres qu’Open Food Facts ne connaissait pas est réessayé après 30 jours, et un produit connu est actualisé quand ses informations enregistrées ont 180 jours.',
          'Vous pouvez désactiver la recherche de produits dans les réglages de l’application. Le scan fonctionne toujours, et vous nommez les nouveaux produits à la main.',
          '<strong>L’application web.</strong> Si vous utilisez MyPrepstock dans un navigateur, ses fichiers sont chargés depuis app.myprepstock.com, hébergé par Vercel Inc. Comme tout hébergeur, Vercel reçoit les données techniques de ces requêtes, comme votre adresse IP, le type de navigateur et l’heure, et conserve des journaux serveur pour la sécurité et la fiabilité. Votre inventaire n’y figure jamais. Les applications pour téléphone ne chargent rien d’autre depuis Vercel. Seule exception : les données de lecture de « Lire l’étiquette ». Sur Android, et sur un iPhone pour une langue d’étiquette que son lecteur intégré ne connaît pas, elles sont téléchargées une fois depuis app.myprepstock.com la première fois que vous lisez une étiquette. Ce téléchargement est une simple demande de fichiers et n’envoie rien sur vous ni sur votre inventaire.',
          'Open Food Facts est un projet indépendant à but non lucratif. Sa façon de traiter les requêtes est décrite dans sa <a href="https://world.openfoodfacts.org/privacy" rel="noopener">politique de confidentialité</a>.',
        ],
      },
      {
        h: 'Boutiques d’applications',
        p: [
          'Si vous installez l’application depuis l’Apple App Store ou Zapstore, la boutique traite votre téléchargement selon sa propre politique de confidentialité. Les pourboires facultatifs sur iOS sont traités par l’achat intégré d’Apple ; Apple gère le paiement et nous ne recevons aucune donnée de paiement.',
        ],
      },
      {
        h: 'Ce site',
        p: [
          '<strong>Pas de cookies, pas d’analyse.</strong> myprepstock.com ne dépose pas de cookies, n’utilise pas d’analyse et ne charge rien de tiers. Les polices et les scripts sont servis depuis ce site.',
          '<strong>Votre choix de thème.</strong> Si vous utilisez l’interrupteur clair/sombre, votre choix est mémorisé dans le stockage local de votre navigateur. Il ne quitte jamais votre navigateur.',
          '<strong>Hébergement.</strong> Le site est hébergé par Vercel Inc. Comme tout hébergeur, Vercel traite les données techniques nécessaires pour fournir les pages, comme votre adresse IP, le type de navigateur et l’heure de la requête, et conserve des journaux de serveur pour la sécurité et la fiabilité. Voir <a href="https://vercel.com/legal/privacy-policy" rel="noopener">la politique de confidentialité de Vercel</a>.',
          '<strong>Liens.</strong> Les liens vers Open Food Facts, le texte de la licence et les boutiques d’applications vous mènent vers des sites qui ont leurs propres politiques.',
        ],
      },
      {
        h: 'E-mail',
        p: [
          'Si vous nous écrivez, nous utilisons votre adresse et votre message uniquement pour répondre, et ne conservons la conversation que le temps nécessaire.',
        ],
      },
      {
        h: 'Vos droits',
        p: [
          'En vertu du RGPD, vous avez le droit d’accéder à vos données personnelles, de les rectifier ou de les effacer, de limiter leur traitement ou de vous y opposer, et de déposer une plainte auprès de votre autorité de protection des données (au Portugal, la CNPD). Comme votre inventaire ne quitte jamais votre appareil, vous le contrôlez directement : supprimer l’application, ou effacer ses données, supprime tout. Pour les données détenues par Vercel ou Open Food Facts, vous pouvez les contacter ou nous contacter à l’adresse ci-dessus.',
        ],
      },
      {
        h: 'Modifications',
        p: [
          'Si l’application reçoit à l’avenir une fonction facultative de synchronisation ou de sauvegarde, elle sera sur option et cette politique sera mise à jour avant sa sortie. L’historique de cette page sera public dans le dépôt du projet une fois le code publié.',
        ],
      },
    ],
  },

  supportPage: {
    metaTitle: 'Assistance · MyPrepstock',
    metaDescription: 'De l’aide pour MyPrepstock : questions fréquentes et comment contacter le projet.',
    title: 'Assistance',
    intro: 'MyPrepstock est un petit projet indépendant. Voici comment trouver des réponses et comment nous joindre.',
    contactTitle: 'Nous contacter',
    issuesTitle: 'Signaler un bogue ou proposer une idée',
    issuesBody: 'Les tickets GitHub sont le moyen le plus rapide. Précisez si vous êtes sur iPhone, Android ou le web, quelle version de l’application vous avez et ce que vous avez fait avant que le problème n’apparaisse.',
    issuesCta: 'Ouvrir les tickets GitHub',
    emailTitle: 'E-mail',
    emailBody: 'Vous préférez l’e-mail, ou vous avez une question sur la confidentialité ? Écrivez-nous. Les réponses peuvent prendre quelques jours.',
    faqTitle: 'Questions fréquentes',
    faq: [
      {
        q: 'L’application est-elle déjà disponible ?',
        a: 'Pas encore. Elle arrive sur l’App Store et Zapstore, avec une application web installable. Ce site indiquera la date de sortie.',
      },
      {
        q: 'Un code-barres n’a pas été reconnu. Que faire ?',
        a: 'Tous les produits ne sont pas dans Open Food Facts, et la recherche demande une connexion la première fois. Saisissez le nom à la main ; l’application s’en souvient pour la prochaine fois. Vous pouvez aussi ajouter le produit à Open Food Facts pour aider les autres.',
      },
      {
        q: 'Je ne reçois pas de rappels.',
        a: 'Vérifiez que les notifications sont autorisées pour MyPrepstock dans les réglages de votre téléphone, et que les rappels sont activés dans l’application sous Réglages → Rappels. Les rappels sont programmés sur l’appareil et n’ont pas besoin de connexion.',
      },
      {
        q: 'Comment passer à un nouveau téléphone ?',
        a: 'Utilisez Réglages → Exporter pour enregistrer un fichier, transférez-le sur le nouveau téléphone, puis utilisez Importer. Il n’y a ni compte ni copie sur un serveur, gardez donc un export en lieu sûr.',
      },
      {
        q: 'J’ai perdu mon téléphone. Pouvez-vous restaurer mon inventaire ?',
        a: 'Non. Nous n’avons jamais vos données, nous ne pouvons donc pas les restaurer. Si vous aviez une sauvegarde iPhone, la restaurer sur un nouvel iPhone ramène les données de l’application. Sinon, un fichier d’export est votre sauvegarde.',
      },
      {
        q: 'Comment puis-je aider ?',
        a: 'Pour l’instant, écrivez-nous pour des idées, des corrections ou des problèmes que vous repérez. Une fois le code publié, vous pourrez signaler des problèmes, aider à traduire et contribuer sur GitHub.',
      },
    ],
  },

  notFound: {
    title: 'Page introuvable',
    body: 'Cette page n’est pas sur l’étagère.',
    cta: 'Retour à l’accueil',
  },

  github: GITHUB,
});

export default fr;
