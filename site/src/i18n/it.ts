// Italian strings (tu). Terms follow the app's Italian glossary (docs/i18n/glossary-it.md).
// Keep this file and en.ts in step: every key exists in both.
import type en from './en';

const GITHUB = 'https://github.com/TheIcarusWings/MyPrepstock';
const OFF = 'https://it.openfoodfacts.org';

const it: typeof en = {
  code: 'it',
  htmlLang: 'it',
  ogLocale: 'it_IT',
  name: 'Italiano',
  short: 'IT',
  sp: ' ',

  meta: {
    title: 'MyPrepstock: scopri quanto dureranno le tue scorte',
    description:
      'Un inventario gratuito per le scorte di emergenza: dispensa a lunga conservazione, acqua stoccata, carburante, farmaci e zaini di emergenza. Promemoria di rotazione e giorni di copertura. Completamente offline, senza account, e il tuo inventario non viene mai inviato a noi.',
    ogAlt: 'MyPrepstock. Copertura per 5 giorni: l’acqua finisce per prima.',
  },

  a11y: {
    skip: 'Vai al contenuto',
    home: 'Home di MyPrepstock',
    mainNav: 'Principale',
    footerNav: 'Piè di pagina',
    theme: 'Tema colori',
    themeToLight: 'Passa al tema chiaro',
    themeToDark: 'Passa al tema scuro',
    language: 'Lingua',
    menu: 'Menu',
  },

  nav: {
    how: 'Come funziona',
    readiness: 'Preparazione',
    privacy: 'Privacy',
    open: 'Open source',
    faq: 'Domande',
    follow: 'Segui su GitHub',
  },

  where: {
    label: 'Dove sono le scorte',
    home: 'A casa',
    bag: 'Zaino',
    note: 'Due luoghi, un solo inventario: ciò che è riposto in casa e ciò che è nello zaino accanto alla porta.',
  },

  hero: {
    eyebrow: 'Inventario per la preparazione',
    title: 'Scopri quanto dureranno le tue scorte.',
    lead:
      'MyPrepstock è un inventario per una dispensa a lunga conservazione, acqua stoccata, carburante, farmaci, pile e zaini di emergenza. Tiene traccia di ciò che hai, di dove si trova e di quando ruotarlo, e calcola i tuoi giorni di copertura. Completamente offline. Senza account. Il tuo inventario non viene mai inviato a noi né a nessun nostro server.',
    cta: 'Segui su GitHub',
    cta2: 'Scopri come funziona',
    soon: 'Presto su App Store e Zapstore.',
    free: 'Gratis · open source · offline',
    demoTitle: 'Provalo: tocca un articolo',
    demoHint: 'Tocca un pezzo dell’attrezzatura e guarda la panoramica. Ognuno mostra come l’app lo registra.',
    reset: 'Ricomincia',
    scanned: 'Registrato',
    announceAdded: 'Aggiunto: {name}, {qty}. Copertura per {days} giorni.',
    announceReset: 'Scaffale riportato alle scorte iniziali.',
    tagEmpty: 'Tocca un articolo per vedere la sua scheda',
    tagLabels: ['Qtà', 'Posizione', 'Data', 'Conta come'],
  },

  // Strings shown inside the app mockups. They follow the app's Italian copy.
  app: {
    dashboard: 'Panoramica',
    offline: 'Offline',
    household: '2 adulti, 1 bambino, 1 cane · obiettivo di 7 giorni',
    overall: 'Preparazione complessiva',
    coveredFor: 'Copertura per',
    days: 'giorni',
    day: 'giorno',
    dayForms: { one: 'giorno', few: 'giorni', many: 'giorni', other: 'giorni' },
    ofTarget: 'sul tuo obiettivo di 7 giorni',
    waterFirst: 'L’acqua finisce per prima. Il cibo durerebbe {n} giorni.',
    foodFirst: 'Il cibo finisce per primo. L’acqua durerebbe {n} giorni.',
    coverage: 'Copertura',
    water: 'Acqua',
    food: 'Cibo',
    dogFood: 'Cibo per cani',
    dogDetail: '3 kg a 250 g al giorno',
    essentials: 'Elementi essenziali',
    essentialsDetail: 'Lista di 8 articoli',
    targetMet: 'Il tuo obiettivo di 7 giorni è raggiunto.',
    metShort: 'obiettivo raggiunto',
    of: 'su',
    shortFmt: 'mancano {amount}',
    notYet: 'Non aggiunto',
    added: 'Aggiunto',
    tabs: ['Riepilogo', 'Inventario', 'Scansiona', 'Scadenze', 'Opzioni'],
    waterFormula: '3 persone × 3 L + 1 cane × 1 L = 10 L al giorno',
    foodFormula: '2 adulti × 2.000 + 1 bambino × 1.400 = 5.400 kcal al giorno',
    scan: 'Scansiona',
    cameraPreview: 'Anteprima della fotocamera',
    pointAt: 'Inquadra il codice a barre sulla confezione',
    readAuto: 'Viene letto in automatico. Non serve toccare.',
    scanOffline:
      'La scansione funziona offline. I prodotti che hai già scansionato si compilano da questo telefono. Uno nuovo si può chiamare a mano e completare dopo.',
    enterManually: 'Inserisci il codice a mano',
    addItem: 'Aggiungi articolo',
    productChip: 'Acqua minerale 1,5 L',
    expiryQ: 'Quando scade?',
    expiryHint: 'Tocca un mese. Il giorno viene fissato alla fine di quel mese.',
    quick: [
      ['+6 mesi', 'mag 2027'],
      ['+1 anno', 'nov 2027'],
      ['+2 anni', 'nov 2028'],
    ],
    months: ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'],
    noExpiry: 'Senza scadenza',
    exactDate: 'Data esatta',
    expiryChip: 'nov 2027',
    qtyQ: 'Quanti?',
    qtyHint: 'Conta ciò che stai mettendo via adesso.',
    bottles: 'bottiglie',
    changeUnit: 'Cambia unità',
    qtyNote: '12 bottiglie = 18 L, circa 1,8 giorni di acqua per la tua famiglia.',
    done: 'Fatto',
    usualPlace: 'Va in garage, la posizione abituale di questo prodotto.',
    expiring: 'In scadenza',
    expiringSub: '8 lotti da gestire nei prossimi 90 giorni',
    byUrgency: 'Per urgenza',
    oldestFirst: 'Usa prima il più vecchio',
    grpExpired: 'Scaduti',
    grp7: 'Entro 7 giorni',
    grp30: 'Entro 30 giorni',
    grp90: 'Entro 90 giorni',
    rows: {
      paracetamol: ['Paracetamolo 500 mg', '20 compresse · Bagno', '24 giorni fa', '31 ott 2026'],
      milk: ['Latte UHT parzialmente scremato 1 L', '2 confezioni · Dispensa', '4 giorni', '28 nov 2026'],
      biscuits: ['Biscotti Marie 200 g', '1 confezione · Dispensa', '6 giorni', '30 nov 2026'],
      jerrican: ['Tanica 10 L (riempita da te)', '2 contenitori · 20 L · Garage', 'Ricambio tra 18 giorni', '12 dic 2026'],
      bars: ['Barrette di cereali', '6 barrette · Dispensa', '21 giorni', '15 dic 2026'],
      pasta: ['Spaghetti 500 g', '2 confezioni su 5 · Dispensa', '37 giorni', '31 dic 2026'],
      peach: ['Pesche sciroppate 820 g', '1 lattina su 3 · Dispensa', '68 giorni', '31 gen 2027'],
    },
  },
  // Items on the hero rack. Water and food add up to the dashboard: 52,5 L and 32.480 kcal.
  items: {
    water: { name: 'Acqua in bottiglia 1,5 L', qty: '15 bottiglie', short: 'Acqua in bottiglia', place: 'Dispensa', date: 'Scade a mar 2027', counts: '+22,5 L di acqua' },
    jerrican: { name: 'Tanica 10 L, riempita da te', qty: '3 contenitori', short: 'Taniche', place: 'Garage', date: 'Ricambio entro il 12 dic 2026', counts: '+30 L di acqua' },
    cans: { name: 'Cibo in scatola', qty: '20 scatolette', short: 'Scatolette', place: 'Dispensa', date: 'La più vecchia: gen 2027', counts: '+14.000 kcal' },
    buckets: { name: 'Riso e fagioli, secchi sigillati', qty: '5 kg', short: 'Secchi di cibo', place: 'Cantina', date: 'Scade a giu 2030', counts: '+18.480 kcal' },
    aid: { name: 'Kit di primo soccorso', qty: '1 kit', short: 'Kit di primo soccorso', place: 'Armadio dell’ingresso', date: 'Controllare entro feb 2027', counts: 'Essenziale, già conteggiato' },
    radio: { name: 'Radio a manovella e lampada frontale', qty: '1 radio, 1 lampada, 8 pile AA', short: 'Radio e luce', place: 'Zaino di emergenza', date: 'Pile: ago 2029', counts: 'Essenziale: radio a pile' },
    stove: { name: 'Fornello da campeggio e gas', qty: '1 fornello, 4 bombolette', short: 'Fornello e gas', place: 'Garage', date: 'Senza scadenza', counts: 'Essenziale, già conteggiato' },
    bag: { name: 'Zaino di emergenza', qty: '1 zaino, 23 articoli', short: 'Zaino di emergenza', place: 'Ingresso', date: 'Rivedere ogni 6 mesi', counts: 'Essenziale: contiene il fischietto' },
    dog: { name: 'Cibo per cani 3 kg', qty: '1 sacco', short: 'Cibo per cani', place: 'Garage', date: 'Scade a feb 2027', counts: '12 giorni per il cane' },
  },

  problem: {
    kicker: 'Il problema',
    title: 'Una scorta che non puoi contare è un’ipotesi.',
    lead: 'Una scatola nuova viene spinta davanti a una vecchia. Un anno dopo, data e quantità sono un’ipotesi.',
    points: [
      {
        title: 'La rotazione si trascura',
        body: 'Il primo a entrare è il primo a uscire, finché una scatola nuova non viene spinta davanti a una vecchia. Le scatolette in fondo scadono, e le trovi quando ormai non serve più.',
      },
      {
        title: 'I giorni di copertura sono una stima a occhio',
        body: 'Sono 30 giorni di acqua per quattro persone e un cane, o undici? Gli scaffali pieni rassicurano. Solo l’aritmetica dice quanto durano.',
      },
      {
        title: 'I fogli di calcolo restano indietro, le app cloud parlano',
        body: 'Un foglio di calcolo è giusto il giorno in cui lo scrivi. Un’app di inventario nel cloud è peggio: mette una lista di ciò che conservi, e di dove, sul server di qualcun altro.',
      },
    ],
    rackAlt: 'Uno scaffale in acciaio con acqua in bottiglia, taniche e uno zaino in alto; scatolette, un fornello da campeggio, bombolette di gas e secchi di cibo al centro; un kit di primo soccorso, una radio, una lampada frontale, una cartellina e un sacco di cibo per cani in basso.',
  },

  how: {
    kicker: 'Come funziona',
    title: 'Registrare una scatola richiede pochi secondi.',
    lead: 'Una domanda alla volta, mentre sistemi le scorte. Nessun modulo da compilare e nessun segnale necessario.',
    steps: [
      {
        n: '1',
        title: 'Scansiona il codice a barre',
        body: 'Punta la fotocamera sulla confezione. Il nome del prodotto viene cercato per te, e ciò che hai già scansionato viene riconosciuto anche senza connessione.',
        note: 'Niente codice a barre? Dagli un nome a mano.',
      },
      {
        n: '2',
        title: 'Tocca il mese di scadenza',
        body: 'La maggior parte delle etichette indica solo mese e anno, quindi basta un tocco. Le date esatte ci sono per i farmaci, e «Senza scadenza» per ciò che si conserva.',
        note: 'Per l’acqua riempita da te viene chiesta invece la data di riempimento.',
      },
      {
        n: '3',
        title: 'Indica quanti sono',
        body: 'Conta ciò che metti via. Vedi subito quanto vale per la tua famiglia: 12 bottiglie, circa 1,8 giorni di acqua.',
        note: 'Va nella posizione abituale del prodotto. Cambiala quando vuoi.',
      },
    ],
    stepLabel: 'Passo',
  },

  ready: {
    kicker: 'Giorni di copertura',
    title: 'Giorni di copertura, rispetto all’obiettivo che scegli.',
    lead: 'Imposta la tua famiglia e il tuo obiettivo: 72 ore, due settimane, 30 giorni, 90 giorni. MyPrepstock calcola l’acqua e il cibo che ti servono al giorno, quanto durerebbero le tue scorte e quale finisce per prima.',
    coveredFor: 'Copertura per',
    days: 'giorni',
    day: 'giorno',
    dayForms: { one: 'giorno', few: 'giorni', many: 'giorni', other: 'giorni' },
    target: 'su un obiettivo di {n} giorni',
    calcTitle: 'Fai i tuoi calcoli',
    calcHint: 'Nulla di ciò che inserisci qui viene salvato o inviato da qualche parte.',
    adults: 'Adulti',
    children: 'Bambini',
    dogs: 'Cani',
    fewer: 'Uno in meno: {label}',
    more: 'Uno in più: {label}',
    targetLabel: 'Obiettivo',
    targets: [['3', '72 h'], ['14', '14 giorni'], ['30', '30 giorni'], ['90', '90 giorni']],
    waterStored: 'Acqua stoccata',
    foodStored: 'Cibo stoccato',
    water: 'Acqua',
    food: 'Cibo',
    perDayFmt: '{v} al giorno',
    shortByFmt: 'mancano {v}',
    surplus: 'obiettivo raggiunto',
    waterFirst: 'L’acqua finisce per prima.',
    foodFirst: 'Il cibo finisce per primo.',
    both: 'Acqua e cibo finiscono insieme.',
    met: 'Obiettivo raggiunto.',
    tankLabel: 'Serbatoio dell’acqua: riempito al {pct} % dell’obiettivo',
    gapsTitle: 'Elenca anche le lacune',
    gaps: [
      ['Aggiungi 17,5 L di acqua', 'Per esempio 12 bottiglie da 1,5 L'],
      ['Aggiungi 5.320 kcal di cibo', 'Circa un giorno in più per la tua famiglia'],
      ['2 elementi essenziali mancanti', 'Radio a pile · Fischietto'],
    ],
    defaults:
      'Valori predefiniti: 3 L di acqua a persona e 1 L a cane al giorno, 2.000 kcal per adulto e 1.400 per bambino. Ogni cifra puoi cambiarla. Gli articoli senza volume o valore energetico sono elencati come «non conteggiati», mai stimati.',
  },

  rotate: {
    kicker: 'Rotazione e promemoria',
    title: 'Prima il più vecchio, senza lista di carta.',
    lead: 'Ogni lotto ha la propria data e la propria posizione, e un tocco ordina la lista in modo che la scorta più vecchia sia la prossima a uscire. L’acqua sigillata segue la data riportata sull’etichetta; i contenitori che hai riempito da te tornano ogni 6 mesi per il ricambio. I promemoria sono programmati sul dispositivo, quindi non servono rete.',
    ladderTitle: 'Tre promemoria, poi un segnale chiaro',
    ladder: [
      { badge: '90 giorni', title: 'È ora di pianificare la sostituzione', cls: 'b90' },
      { badge: '30 giorni', title: 'Usalo o cambialo questo mese', cls: 'b30' },
      { badge: '7 giorni', title: 'Usalo questa settimana', cls: 'b7' },
      { badge: 'Scaduto', title: 'Segnato chiaramente, mai nascosto', cls: 'bx' },
    ],
    notifApp: 'MyPrepstock',
    notifTime: '09:00',
    notifTitle: '2 articoli da usare questa settimana',
    notifBody: 'Il latte UHT parzialmente scremato 1 L e i biscotti Marie 200 g scadono entro 7 giorni.',
  },

  privacy: {
    kicker: 'Offline, privato, tuo',
    title: 'L’inventario resta su questo dispositivo.',
    lead: 'Un inventario delle tue scorte non è qualcosa da consegnare a un servizio cloud. MyPrepstock non ha account né server: tutta la lista vive sul tuo dispositivo e funziona senza alcuna connessione.',
    cards: [
      { title: 'Funziona anche senza rete', body: 'Inventario, panoramica, scansione dei codici a barre, lista delle scadenze e promemoria funzionano tutti sul dispositivo. Nessun segnale necessario, il giorno dell’emergenza o in qualsiasi altro.' },
      { title: 'Nessun account, nessun server', body: 'Nessuna registrazione, nessun indirizzo email, nessuna password, nessun server di sincronizzazione. Non riceviamo mai l’inventario, quindi non abbiamo nessuna lista da consegnare.' },
      { title: 'Nessun tracciamento', body: 'Nessuna analisi, nessun SDK pubblicitario, nessun rapporto di crash che chiami a casa. Lo stesso vale per questo sito.' },
    ],
    ledgerTitle: 'Cosa lascia il tuo dispositivo',
    ledgerOn: 'Una richiesta, per un codice a barre che questo telefono non ha ancora visto (ripetuta solo dopo mesi). Il numero e la lingua dell’app vanno a Open Food Facts, con il tuo indirizzo IP e i normali dati tecnici di una richiesta web. L’inventario no.',
    ledgerOff: 'Assolutamente nulla.',
    rows: [
      ['Il tuo inventario e le quantità', 'Resta sul dispositivo'],
      ['Posizioni di stoccaggio', 'Resta sul dispositivo'],
      ['Dimensione della famiglia e obiettivi', 'Resta sul dispositivo'],
      ['File di esportazione e foglio stampato', 'Creati da te, inviati solo dove li invii tu'],
      ['Copia di sicurezza automatica', 'Nell’archiviazione privata dell’app. Su iPhone fa parte del backup del tuo dispositivo, se ne usi uno'],
    ],
    lookupRow: 'Numero del codice a barre',
    lookupOn: 'Inviato a Open Food Facts con la lingua, il nome e la versione dell’app, il tuo indirizzo IP e i normali dati tecnici di una richiesta web, per trovare il nome del prodotto',
    lookupOff: 'Non inviato. Dai un nome ai prodotti a mano',
    switchLabel: 'Ricerca prodotti',
    switchHint: 'Lo stesso interruttore è nelle impostazioni dell’app.',
    more: 'Leggi l’informativa sulla privacy',
  },

  open: {
    kicker: 'Open source',
    title: 'Open source al rilascio. Nessun Google richiesto.',
    lead: 'Non dovresti dover credere a una promessa sulla privacy sulla parola. MyPrepstock sarà pubblicato con licenza GPL-3.0 al rilascio, così chiunque potrà leggere il codice, compilarlo e verificare cosa fa. Il repository non è ancora pubblico.',
    points: [
      { title: 'GPL-3.0', body: 'Il codice sorgente sarà pubblicato con GPL-3.0 e resterà libero. Un permesso aggiuntivo consente la distribuzione negli app store.' },
      { title: 'Android senza Google', body: 'La versione Android non richiede Play Services, Firebase né notifiche push di Google. È pensata per funzionare su sistemi come GrapheneOS, CalyxOS e LineageOS.' },
      { title: 'Zapstore', body: 'Le versioni Android sono firmate e distribuite tramite Nostr con Zapstore.' },
      { title: 'Gratuita', body: 'Nessuna pubblicità, nessun abbonamento, nessun account.' },
    ],
    platformsTitle: 'Dove funzionerà',
    platforms: [
      { name: 'iPhone', where: 'App Store', status: 'In arrivo' },
      { name: 'Android', where: 'Zapstore', status: 'In arrivo' },
      { name: 'Web', where: 'App web installabile', status: 'In arrivo' },
    ],
    cta: 'Leggi il codice su GitHub',
  },

  extras: {
    kicker: 'Pensata per un vero magazzino',
    title: 'Un inventario cartaceo e un file di esportazione.',
    items: [
      { title: 'Un inventario cartaceo', body: 'Stampa l’intero inventario come un foglio PDF pulito da appendere alla porta del magazzino o attaccare allo zaino di emergenza. Funziona quando nessun dispositivo funziona.' },
      { title: 'Esporta nei tuoi file', body: 'Salva tutto in un file che controlli tu: chiavetta USB, disco cifrato, dove ti fidi. Importalo su un altro dispositivo.' },
    ],
  },

  faq: {
    kicker: 'Domande',
    title: 'Da sapere',
    items: [
      {
        q: 'Quando potrò averla?',
        a: 'MyPrepstock è ancora in sviluppo e non è stata rilasciata. Arriverà su App Store per iPhone e su Zapstore per Android, insieme a un’app web installabile. Questa pagina dirà quando sarà disponibile.',
      },
      {
        q: 'Quanto costerà?',
        a: 'Niente per usarla. Nessuna pubblicità, nessun abbonamento e nessun account. Il codice sarà pubblicato come open source al rilascio.',
      },
      {
        q: 'Funziona senza alcun accesso a internet?',
        a: 'Sì. Consultare e modificare l’inventario, scansionare i codici a barre, la panoramica, la lista delle scadenze e i promemoria funzionano offline. Solo la ricerca del nome per un codice a barre mai scansionato richiede una connessione, e puoi digitare il nome al suo posto.',
      },
      {
        q: 'Quali dati lasciano il mio telefono?',
        a: 'Il codice a barre di un prodotto che questo telefono non ha ancora visto, inviato a Open Food Facts con la lingua, il nome e la versione dell’app, il tuo indirizzo IP e i normali dati tecnici di una richiesta web. Puoi disattivarlo e digitare il nome. L’inventario, le quantità e le posizioni non fanno parte di quella richiesta. Su iPhone, il backup del tuo dispositivo può comunque includere i dati dell’app se hai attivato il backup.',
      },
      {
        q: 'C’è la sincronizzazione o il backup nel cloud?',
        a: 'Non c’è sincronizzazione né un server nostro. L’app conserva una copia di sicurezza automatica nella propria archiviazione privata. Su iPhone quella copia è inclusa nel backup del tuo dispositivo (iCloud o un computer) se ne hai attivato uno; su Android si sposta solo con un trasferimento diretto da dispositivo a dispositivo verso un nuovo telefono, mai su Google Drive né su alcun backup cloud. Per un backup portatile che controlli tu, esporta un file. Un inventario cartaceo stampabile è l’ultima risorsa.',
      },
      {
        q: 'Posso impostare un obiettivo di 30 o 90 giorni?',
        a: 'Sì. L’obiettivo è un numero di giorni che scegli tu, e la panoramica mostra la tua copertura rispetto a esso, con le lacune elencate.',
      },
      {
        q: 'Come vengono calcolati i «giorni di copertura»?',
        a: 'A partire dalla tua famiglia. L’acqua necessaria al giorno è persone × litri a persona, più gli animali. Il cibo si conta in chilocalorie per adulto e per bambino. La tua copertura è la più bassa delle due, e l’app dice quale finisce per prima. Gli articoli senza volume o valore energetico sono elencati come «non conteggiati» anziché stimati.',
      },
      {
        q: 'Può tenere traccia di cose che non sono cibo?',
        a: 'Sì: carburante, pile, farmaci, primo soccorso, articoli per animali e qualsiasi altra cosa tu conservi, ciascuno con una quantità, una posizione, note e una data facoltativa. Solo acqua e cibo contano per i giorni di copertura; il resto alimenta la lista degli elementi essenziali e i promemoria.',
      },
      {
        q: 'Funziona su GrapheneOS o su altri telefoni senza Google?',
        a: 'È un requisito di progetto. La versione Android non usa Google Play Services, e i promemoria sono notifiche locali anziché notifiche push di Google.',
      },
    ],
  },

  final: {
    title: 'Le tue scorte, contate e in data.',
    lead: 'Presto su App Store e Zapstore.',
    cta: 'Segui su GitHub',
    cta2: 'Domande? Vai al supporto',
  },

  footer: {
    tagline: 'Le tue scorte di emergenza, contate, ruotate e pronte. Offline.',
    project: 'Progetto',
    help: 'Aiuto',
    legal: 'Note legali',
    github: 'GitHub',
    issues: 'Segnala un problema',
    support: 'Supporto',
    contact: 'Contatti',
    privacy: 'Informativa sulla privacy',
    licence: 'Licenza (GPL-3.0)',
    off: `I nomi dei prodotti provengono da <a href="${OFF}" rel="noopener">Open Food Facts</a>, disponibile con la <a href="https://opendatacommons.org/licenses/odbl/1-0/" rel="noopener">Open Database License</a>.`,
    free: 'MyPrepstock è gratuita, e il suo codice sarà pubblicato con GPL-3.0 al rilascio. Non ci sono pubblicità né tracciamento, né nell’app né su questo sito.',
    marks: 'App Store è un marchio di servizio di Apple Inc. MyPrepstock è un progetto indipendente.',
    copyright: 'Collaboratori di MyPrepstock. Codice che sarà rilasciato con GPL-3.0.',
  },

  legal: {
    updated: 'Ultimo aggiornamento',
    updatedDate: '27 novembre 2026',
    draft: 'Bozza: questa informativa deve essere rivista dal responsabile del progetto prima del lancio.',
    back: 'Torna alla home',
  },

  privacyPage: {
    metaTitle: 'Informativa sulla privacy · MyPrepstock',
    metaDescription:
      'MyPrepstock conserva il tuo inventario solo sul tuo dispositivo. Nessun account, nessuna analisi, nessun cookie. L’unica richiesta di rete facoltativa è una ricerca di codice a barre su Open Food Facts.',
    title: 'Informativa sulla privacy',
    intro:
      'MyPrepstock è costruita in modo che non conserviamo i tuoi dati. Questa pagina spiega, con parole semplici, cosa fanno l’app e questo sito.',
    summaryTitle: 'In breve',
    summary: [
      'L’app conserva il tuo inventario sul tuo dispositivo. Non c’è alcun account né server nostro.',
      'Non ci sono analisi, pubblicità né tracker nell’app o su questo sito.',
      'L’unica ricerca che fa l’app invia a Open Food Facts un numero di codice a barre, la lingua, il nome e la versione dell’app e i normali dati tecnici di una richiesta web, e puoi disattivarla.',
      'Questo sito non imposta cookie.',
    ],
    sections: [
      {
        h: 'Chi è responsabile',
        p: [
          'MyPrepstock è un progetto indipendente, e il suo codice sarà pubblicato come open source al rilascio. Per qualsiasi domanda sulla privacy, scrivi a <a href="mailto:hello@myprepstock.com">hello@myprepstock.com</a>.',
        ],
      },
      {
        h: 'L’app',
        p: [
          '<strong>I tuoi dati restano sul tuo dispositivo.</strong> Articoli, quantità, posizioni, date di scadenza, dimensione della famiglia, obiettivi e impostazioni sono salvati nell’archiviazione locale dell’app sul tuo telefono o browser. Non li riceviamo e non possiamo vederli.',
          '<strong>Nessun account.</strong> L’app non chiede mai un nome, un indirizzo email o una password.',
          '<strong>Nessuna analisi.</strong> L’app non contiene codice di analisi, pubblicità o tracciamento né SDK di terze parti che inviano dati fuori dal dispositivo.',
          '<strong>Le notifiche sono locali.</strong> I promemoria di scadenza e di revisione del kit sono programmati dall’app sul tuo dispositivo. Non passano da un server push.',
          '<strong>Fotocamera.</strong> La fotocamera serve solo a leggere i codici a barre e, quando lo chiedi, l’energia e il peso su un’etichetta. Le immagini sono elaborate sul dispositivo e non vengono salvate né inviate.',
          '<strong>Copia di sicurezza e backup del dispositivo.</strong> L’app conserva una copia di sicurezza automatica del tuo inventario nella propria archiviazione privata. Su iPhone quella copia è inclusa nel tuo backup dell’iPhone (iCloud o un computer) se ne hai attivato uno; quel backup è tuo ed è gestito da Apple con il tuo account Apple, non da noi. Su Android la copia si sposta solo con un trasferimento diretto da dispositivo a dispositivo verso un nuovo telefono. Non viene mai inviata a Google Drive né a nessun altro backup cloud.',
          '<strong>File di esportazione.</strong> Quando esporti il tuo inventario o stampi il foglio dell’inventario, il file viene creato sul tuo dispositivo e va solo dove lo invii con il foglio di condivisione.',
        ],
      },
      {
        h: 'Ricerca del codice a barre (facoltativa)',
        p: [
          `A parte il caricamento dei file dell’app web stessa (vedi «L’app web» più sotto), questa è l’unica richiesta di rete che fa l’app. Quando scansioni un codice a barre che l’app non ha mai visto, chiede il nome del prodotto a <a href="${OFF}" rel="noopener">Open Food Facts</a>. Quella richiesta contiene il numero del codice a barre, la lingua, il nome e la versione dell’app e l’elenco dei dati del prodotto richiesti (nelle app per telefono, nome e versione viaggiano in un identificatore che indica anche un indirizzo di contatto generico). Come qualsiasi richiesta internet, il tuo indirizzo IP e i normali dati tecnici arrivano ai loro server; nell’app web comprendono l’identificatore del tuo browser e le tue lingue preferite. Non contiene nulla sulla tua famiglia o sul tuo inventario.`,
          'I risultati sono salvati sul tuo dispositivo, così lo stesso prodotto non viene cercato di nuovo per mesi: un codice a barre che Open Food Facts non conosceva viene riprovato dopo 30 giorni, e un prodotto noto viene aggiornato quando i dati salvati hanno 180 giorni.',
          'Puoi disattivare la ricerca dei prodotti nelle impostazioni dell’app. La scansione funziona comunque, e dai un nome ai nuovi prodotti a mano.',
          '<strong>L’app web.</strong> Se usi MyPrepstock in un browser, i suoi file vengono caricati da app.myprepstock.com, ospitato da Vercel Inc. Come ogni servizio di hosting, Vercel riceve i dati tecnici di quelle richieste, come il tuo indirizzo IP, il tipo di browser e l’ora, e conserva i log del server per sicurezza e affidabilità. Il tuo inventario non è mai lì dentro. Le app per telefono non caricano nient’altro da Vercel. L’unica eccezione sono i dati di lettura di «Leggi l’etichetta»: su Android, e su un iPhone per una lingua dell’etichetta che il suo lettore integrato non conosce, vengono scaricati una volta da app.myprepstock.com la prima volta che leggi un’etichetta. Quel download è una semplice richiesta di file e non invia nulla su di te o sul tuo inventario.',
          'Open Food Facts è un progetto indipendente senza scopo di lucro. Il modo in cui tratta le richieste è descritto nella sua <a href="https://world.openfoodfacts.org/privacy" rel="noopener">informativa sulla privacy</a>.',
        ],
      },
      {
        h: 'App store',
        p: [
          'Se installi l’app dall’Apple App Store o da Zapstore, lo store elabora il tuo download secondo la propria informativa sulla privacy. Le mance facoltative su iOS sono elaborate dall’acquisto in-app di Apple; Apple gestisce il pagamento e noi non riceviamo alcun dato di pagamento.',
        ],
      },
      {
        h: 'Questo sito',
        p: [
          '<strong>Nessun cookie, nessuna analisi.</strong> myprepstock.com non imposta cookie, non usa analisi e non carica nulla da terzi. Font e script sono serviti da questo sito.',
          '<strong>La tua scelta del tema.</strong> Se usi l’interruttore chiaro/scuro, la tua scelta viene ricordata nell’archiviazione locale del tuo browser. Non lascia mai il tuo browser.',
          '<strong>Hosting.</strong> Il sito è ospitato da Vercel Inc. Come qualsiasi host web, Vercel elabora i dati tecnici necessari a consegnare le pagine, come il tuo indirizzo IP, il tipo di browser e l’ora della richiesta, e conserva log del server per sicurezza e affidabilità. Vedi <a href="https://vercel.com/legal/privacy-policy" rel="noopener">l’informativa sulla privacy di Vercel</a>.',
          '<strong>Link.</strong> I link a Open Food Facts, al testo della licenza e agli app store ti portano su siti con le proprie politiche.',
        ],
      },
      {
        h: 'Email',
        p: [
          'Se ci scrivi, usiamo il tuo indirizzo e il tuo messaggio solo per rispondere, e conserviamo la conversazione solo per il tempo necessario.',
        ],
      },
      {
        h: 'I tuoi diritti',
        p: [
          'Ai sensi del GDPR hai il diritto di accedere ai dati personali, di correggerli o cancellarli, di limitarne il trattamento o opporti a esso, e di presentare reclamo alla tua autorità per la protezione dei dati (in Portogallo, la CNPD). Poiché il tuo inventario non lascia mai il tuo dispositivo, lo controlli direttamente: eliminare l’app, o cancellarne i dati, rimuove tutto. Per i dati conservati da Vercel o Open Food Facts, puoi contattare loro o noi all’indirizzo sopra.',
        ],
      },
      {
        h: 'Modifiche',
        p: [
          'Se in futuro l’app avrà una funzione facoltativa di sincronizzazione o backup, sarà su richiesta e questa informativa sarà aggiornata prima del rilascio. La cronologia di questa pagina sarà pubblica nel repository del progetto una volta pubblicato il codice.',
        ],
      },
    ],
  },

  supportPage: {
    metaTitle: 'Supporto · MyPrepstock',
    metaDescription: 'Aiuto per MyPrepstock: domande frequenti e come contattare il progetto.',
    title: 'Supporto',
    intro: 'MyPrepstock è un piccolo progetto indipendente. Ecco come trovare risposte e come contattarci.',
    contactTitle: 'Mettiti in contatto',
    issuesTitle: 'Segnala un bug o proponi un’idea',
    issuesBody: 'Le issue di GitHub sono il modo più rapido. Indica se usi iPhone, Android o il web, quale versione dell’app hai e cosa hai fatto prima che comparisse il problema.',
    issuesCta: 'Apri le issue su GitHub',
    emailTitle: 'Email',
    emailBody: 'Preferisci l’email, o hai una domanda sulla privacy? Scrivici. Le risposte possono richiedere qualche giorno.',
    faqTitle: 'Domande frequenti',
    faq: [
      {
        q: 'L’app è già disponibile?',
        a: 'Non ancora. Arriverà su App Store e Zapstore, con un’app web installabile. Questo sito dirà quando sarà disponibile.',
      },
      {
        q: 'Un codice a barre non è stato riconosciuto. E ora?',
        a: 'Non tutti i prodotti sono su Open Food Facts, e la ricerca richiede una connessione la prima volta. Digita il nome a mano; l’app lo ricorda per la volta successiva. Puoi anche aggiungere il prodotto a Open Food Facts per aiutare gli altri.',
      },
      {
        q: 'Non ricevo i promemoria.',
        a: 'Controlla che le notifiche siano consentite per MyPrepstock nelle impostazioni del telefono e che i promemoria siano attivi nell’app in Impostazioni → Promemoria. I promemoria sono programmati sul dispositivo e non richiedono connessione.',
      },
      {
        q: 'Come passo a un nuovo telefono?',
        a: 'Usa Impostazioni → Esporta per salvare un file, spostalo sul nuovo telefono, poi usa Importa. Non c’è alcun account né copia su un server, quindi conserva un’esportazione in un posto sicuro.',
      },
      {
        q: 'Ho perso il telefono. Potete ripristinare il mio inventario?',
        a: 'No. Non abbiamo mai i tuoi dati, quindi non possiamo ripristinarli. Se avevi un backup dell’iPhone, ripristinarlo su un nuovo iPhone riporta i dati dell’app. Altrimenti, il tuo backup è un file di esportazione.',
      },
      {
        q: 'Come posso aiutare?',
        a: 'Per ora, scrivici con idee, correzioni o problemi che noti. Una volta pubblicato il codice, potrai segnalare problemi, aiutare a tradurre e contribuire su GitHub.',
      },
    ],
  },

  notFound: {
    title: 'Pagina non trovata',
    body: 'Quella pagina non è sullo scaffale.',
    cta: 'Torna alla home',
  },

  github: GITHUB,
};

export default it;
