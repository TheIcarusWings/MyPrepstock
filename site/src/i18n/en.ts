// English strings. Keep this file and pt.ts in step: every key exists in both.
const GITHUB = 'https://github.com/TheIcarusWings/MyPrepstock';
const OFF = 'https://world.openfoodfacts.org';

export default {
  code: 'en',
  htmlLang: 'en',
  ogLocale: 'en_GB',
  name: 'English',
  short: 'EN',
  // Joins a number and its day word: a space, or nothing in Japanese and Chinese.
  sp: ' ',

  meta: {
    title: 'MyPrepstock: know how long your stores will last',
    description:
      'A free inventory for emergency supplies: deep pantry, stored water, fuel, meds and go-bags. Rotation reminders and days of cover. Fully offline, no account, and your inventory is never sent to us.',
    ogAlt: 'MyPrepstock. Covered for 5 days: water runs out first.',
  },

  a11y: {
    skip: 'Skip to content',
    home: 'MyPrepstock home',
    mainNav: 'Main',
    footerNav: 'Footer',
    theme: 'Colour theme',
    themeToLight: 'Switch to light theme',
    themeToDark: 'Switch to dark theme',
    language: 'Language',
    menu: 'Menu',
  },

  nav: {
    how: 'How it works',
    readiness: 'Readiness',
    privacy: 'Privacy',
    open: 'Open source',
    faq: 'FAQ',
    follow: 'Follow on GitHub',
  },

  // The switch between the two landing pages: the same inventory, seen at home or in the go-bag.
  where: {
    label: 'Where the supplies are',
    home: 'At home',
    bag: 'Go-bag',
    note: 'Two places, one inventory: what is stored at home and what is packed in the bag by the door.',
  },

  hero: {
    eyebrow: 'Inventory for preparedness',
    title: 'Know how long your stores will last.',
    lead:
      'MyPrepstock is an inventory for a deep pantry, stored water, fuel, meds, batteries and go-bags. It tracks what you have, where it is and when to rotate it, and works out your days of cover. Fully offline. No account. Your inventory is never sent to us or to any server of ours.',
    cta: 'Follow on GitHub',
    cta2: 'See how it works',
    soon: 'Coming soon to the App Store and Zapstore.',
    free: 'Free · open source · offline',
    demoTitle: 'Try it: tap an item',
    demoHint: 'Tap a piece of gear and watch the dashboard. Each one shows how the app tracks it.',
    reset: 'Start again',
    scanned: 'Logged',
    announceAdded: 'Added: {name}, {qty}. Covered for {days} days.',
    announceReset: 'Rack reset to the starting stock.',
    tagEmpty: 'Tap an item to see its record',
    tagLabels: ['Qty', 'Place', 'Date', 'Counts as'],
  },

  // Strings shown inside the app mockups. They follow the approved app copy.
  app: {
    dashboard: 'Dashboard',
    offline: 'Offline',
    household: '2 adults, 1 child, 1 dog · 7-day target',
    overall: 'Overall readiness',
    coveredFor: 'Covered for',
    days: 'days',
    day: 'day',
    dayForms: { one: 'day', few: 'days', many: 'days', other: 'days' },
    ofTarget: 'of your 7-day target',
    waterFirst: 'Water runs out first. Food would last {n} days.',
    foodFirst: 'Food runs out first. Water would last {n} days.',
    coverage: 'Coverage',
    water: 'Water',
    food: 'Food',
    dogFood: 'Dog food',
    dogDetail: '3 kg at 250 g a day',
    essentials: 'Essentials',
    essentialsDetail: 'Checklist of 8 items',
    targetMet: 'Your 7-day target is met.',
    metShort: 'target met',
    of: 'of',
    shortFmt: '{amount} short',
    notYet: 'Not added',
    added: 'Added',
    tabs: ['Dashboard', 'Inventory', 'Scan', 'Expiring', 'Settings'],
    waterFormula: '3 people × 3 L + 1 dog × 1 L = 10 L a day',
    foodFormula: '2 adults × 2,000 + 1 child × 1,400 = 5,400 kcal a day',
    scan: 'Scan',
    cameraPreview: 'Live camera preview',
    pointAt: 'Point at the barcode on the pack',
    readAuto: 'It is read automatically. No need to tap.',
    scanOffline:
      'Scanning works offline. Products you have scanned before fill in from this phone. A new one can be named by hand and completed later.',
    enterManually: 'Enter barcode manually',
    addItem: 'Add item',
    productChip: 'Mineral water 1.5 L',
    expiryQ: 'When does it expire?',
    expiryHint: 'Tap a month. The day is set to the end of that month.',
    quick: [
      ['+6 mo', 'May 2027'],
      ['+1 yr', 'Nov 2027'],
      ['+2 yr', 'Nov 2028'],
    ],
    months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    noExpiry: 'No expiry',
    exactDate: 'Exact date',
    expiryChip: 'Nov 2027',
    qtyQ: 'How many?',
    qtyHint: 'Count what you are putting away now.',
    bottles: 'bottles',
    changeUnit: 'Change unit',
    qtyNote: '12 bottles = 18 L, about 1.8 days of water for your household.',
    done: 'Done',
    usualPlace: 'Goes to the Garage, the usual place for this product.',
    expiring: 'Expiring',
    expiringSub: '8 batches to act on in the next 90 days',
    byUrgency: 'By urgency',
    oldestFirst: 'Use oldest first',
    grpExpired: 'Expired',
    grp7: 'Within 7 days',
    grp30: 'Within 30 days',
    grp90: 'Within 90 days',
    rows: {
      paracetamol: ['Paracetamol 500 mg', '20 tablets · Bathroom', '24 days ago', '31 Oct 2026'],
      milk: ['UHT semi-skimmed milk 1 L', '2 cartons · Pantry', '4 days', '28 Nov 2026'],
      biscuits: ['Marie biscuits 200 g', '1 pack · Pantry', '6 days', '30 Nov 2026'],
      jerrican: ['Jerrican 10 L (self-filled)', '2 containers · 20 L · Garage', 'Refill 18 days', '12 Dec 2026'],
      bars: ['Cereal bars', '6 bars · Pantry', '21 days', '15 Dec 2026'],
      pasta: ['Spaghetti 500 g', '2 of 5 packs · Pantry', '37 days', '31 Dec 2026'],
      peach: ['Peaches in syrup 820 g', '1 of 3 cans · Pantry', '68 days', '31 Jan 2027'],
    },
  },
  // Items on the hero rack. Water and food add up to the approved dashboard: 52.5 L and 32,480 kcal.
  items: {
    water: { name: 'Bottled water 1.5 L', qty: '15 bottles', short: 'Bottled water', place: 'Pantry', date: 'Best before Mar 2027', counts: '+22.5 L water' },
    jerrican: { name: 'Jerrican 10 L, self-filled', qty: '3 containers', short: 'Jerricans', place: 'Garage', date: 'Refill by 12 Dec 2026', counts: '+30 L water' },
    cans: { name: 'Tinned food', qty: '20 tins', short: 'Tins', place: 'Pantry', date: 'Oldest: Jan 2027', counts: '+14,000 kcal' },
    buckets: { name: 'Rice and beans, sealed buckets', qty: '5 kg', short: 'Food buckets', place: 'Cellar', date: 'Best before Jun 2030', counts: '+18,480 kcal' },
    aid: { name: 'First aid kit', qty: '1 kit', short: 'First aid kit', place: 'Hall cupboard', date: 'Check by Feb 2027', counts: 'Essential, already counted' },
    radio: { name: 'Crank radio and headlamp', qty: '1 radio, 1 headlamp, 8 AA', short: 'Radio and light', place: 'Go-bag', date: 'Batteries: Aug 2029', counts: 'Essential: battery radio' },
    stove: { name: 'Camping stove and gas', qty: '1 stove, 4 canisters', short: 'Stove and gas', place: 'Garage', date: 'No expiry', counts: 'Essential, already counted' },
    bag: { name: 'Go-bag', qty: '1 bag, 23 items', short: 'Go-bag', place: 'Hallway', date: 'Review every 6 months', counts: 'Essential: holds the whistle' },
    dog: { name: 'Dog food 3 kg', qty: '1 bag', short: 'Dog food', place: 'Garage', date: 'Best before Feb 2027', counts: '12 days for the dog' },
  },

  problem: {
    kicker: 'The problem',
    title: 'A stockpile you cannot count is a guess.',
    lead: 'A new case gets pushed in front of an old one. A year later, the date and the count are a guess.',
    points: [
      {
        title: 'Rotation slips',
        body: 'First in, first out works until a new case gets pushed in front of an old one. The tins at the back age out, and you find them when it no longer helps.',
      },
      {
        title: 'Days of cover are a rough guess',
        body: 'Is that 30 days of water for four people and a dog, or eleven? Shelves full of containers look reassuring. Only arithmetic says how long they last.',
      },
      {
        title: 'Spreadsheets drift, cloud apps talk',
        body: 'A spreadsheet is right on the day you write it. A cloud inventory app is worse: it puts a list of what you store, and where, on someone else’s server.',
      },
    ],
    rackAlt: 'A steel storage rack with bottled water, jerricans and a backpack on top; tins, a camping stove, gas canisters and food buckets in the middle; a first aid kit, radio, headlamp, clipboard and a bag of dog food below.',
  },

  how: {
    kicker: 'How it works',
    title: 'Logging a case takes seconds.',
    lead: 'One question at a time, while you are putting stock away. No forms to fill in, and no signal needed.',
    steps: [
      {
        n: '1',
        title: 'Scan the barcode',
        body: 'Point the camera at the pack. The product name is looked up for you, and anything you have scanned before is recognised without a connection.',
        note: 'No barcode? Name it by hand.',
      },
      {
        n: '2',
        title: 'Tap the expiry month',
        body: 'Most labels only give a month and a year, so one tap is enough. Exact dates are there for medicines, and “No expiry” for the things that keep.',
        note: 'Self-filled water asks for the fill date instead.',
      },
      {
        n: '3',
        title: 'Say how many',
        body: 'Count what you are putting away. You see straight away what it is worth to your household: 12 bottles, about 1.8 days of water.',
        note: 'It goes to the product’s usual place. Change it any time.',
      },
    ],
    stepLabel: 'Step',
  },

  ready: {
    kicker: 'Days of cover',
    title: 'Days of cover, against the target you set.',
    lead: 'Set your household and your target: 72 hours, two weeks, 30 days, 90 days. MyPrepstock works out the water and food you need per day, how long your stores would last and which runs out first.',
    coveredFor: 'Covered for',
    days: 'days',
    day: 'day',
    dayForms: { one: 'day', few: 'days', many: 'days', other: 'days' },
    target: 'of a {n}-day target',
    calcTitle: 'Run your own numbers',
    calcHint: 'Nothing you enter here is stored or sent anywhere.',
    adults: 'Adults',
    children: 'Children',
    dogs: 'Dogs',
    fewer: 'One fewer: {label}',
    more: 'One more: {label}',
    targetLabel: 'Target',
    targets: [['3', '72 h'], ['14', '14 days'], ['30', '30 days'], ['90', '90 days']],
    waterStored: 'Water stored',
    foodStored: 'Food stored',
    water: 'Water',
    food: 'Food',
    perDayFmt: '{v} a day',
    shortByFmt: 'short by {v}',
    surplus: 'target met',
    waterFirst: 'Water runs out first.',
    foodFirst: 'Food runs out first.',
    both: 'Water and food run out together.',
    met: 'Target met.',
    tankLabel: 'Water tank: filled to {pct} % of the target',
    gapsTitle: 'It lists the gaps, too',
    gaps: [
      ['Add 17.5 L of water', 'For example 12 bottles of 1.5 L'],
      ['Add 5,320 kcal of food', 'About one more day for your household'],
      ['2 essentials missing', 'Battery radio · Whistle'],
    ],
    defaults:
      'Defaults: 3 L of water per person and 1 L per dog each day, 2,000 kcal per adult and 1,400 per child. Every figure is yours to change. Items with no volume or energy value are listed as “not counted”, never guessed.',
  },

  rotate: {
    kicker: 'Rotation and reminders',
    title: 'Oldest first, without a paper list.',
    lead: 'Every batch carries its own date and place, and one tap sorts the list so the oldest stock is next out. Sealed water follows the label date; containers you filled yourself come round for a refill every 6 months. Reminders are scheduled on the device, so they need no network.',
    ladderTitle: 'Three reminders, then a clear flag',
    ladder: [
      { badge: '90 days', title: 'Time to plan a replacement', cls: 'b90' },
      { badge: '30 days', title: 'Use it or swap it this month', cls: 'b30' },
      { badge: '7 days', title: 'Use it this week', cls: 'b7' },
      { badge: 'Expired', title: 'Marked clearly, never hidden', cls: 'bx' },
    ],
    notifApp: 'MyPrepstock',
    notifTime: '09:00',
    notifTitle: '2 items to use this week',
    notifBody: 'UHT semi-skimmed milk 1 L and Marie biscuits 200 g expire within 7 days.',
  },

  privacy: {
    kicker: 'Offline, private, yours',
    title: 'The inventory stays on this device.',
    lead: 'An inventory of your supplies is not something to hand to a cloud service. MyPrepstock has no account and no server: the whole list lives on your device and works with no connection at all.',
    cards: [
      { title: 'Works with the grid down', body: 'Inventory, dashboard, barcode scanning, the expiring list and reminders all run on the device. No signal needed, on the day or any other.' },
      { title: 'No account, no server', body: 'No sign-up, no email address, no password, no sync server. We never receive the inventory, so we have no list to hand over.' },
      { title: 'No tracking', body: 'No analytics, no advertising SDKs, no crash reporters phoning home. The same goes for this website.' },
    ],
    ledgerTitle: 'What leaves your device',
    ledgerOn: 'One request, for a barcode this phone has not seen (repeated only after months). The number and the app’s language go to Open Food Facts, with your IP address and the usual technical data of a web request. The inventory does not.',
    ledgerOff: 'Nothing at all.',
    rows: [
      ['Your inventory and quantities', 'Stays on the device'],
      ['Storage locations', 'Stays on the device'],
      ['Household size and targets', 'Stays on the device'],
      ['Export files and the printed sheet', 'Created by you, sent only where you send them'],
      ['Automatic safety copy', 'In the app’s private storage. On iPhone it is part of your own device backup, if you use one'],
    ],
    lookupRow: 'Barcode number',
    lookupOn: 'Sent to Open Food Facts with the app’s language, name and version, your IP address and the usual technical data of a web request, to find the product name',
    lookupOff: 'Not sent. Name products by hand',
    switchLabel: 'Product lookup',
    switchHint: 'The same switch is in the app’s settings.',
    more: 'Read the privacy policy',
  },

  open: {
    kicker: 'Open source',
    title: 'Open source at release. No Google required.',
    lead: 'You should not have to take a privacy claim on trust. MyPrepstock will be published under the GPL-3.0 licence when it is released, so anyone will be able to read the code, build it and check what it does. The repository is not public yet.',
    points: [
      { title: 'GPL-3.0', body: 'The source will be published under GPL-3.0 and stay free. An extra permission allows app-store distribution.' },
      { title: 'De-Googled Android', body: 'The Android build needs no Play Services, no Firebase and no Google push. It is built to run on systems such as GrapheneOS, CalyxOS and LineageOS.' },
      { title: 'Zapstore', body: 'Android releases are signed and distributed over Nostr through Zapstore.' },
      { title: 'Free to use', body: 'No adverts, no subscription, no account.' },
    ],
    platformsTitle: 'Where it will run',
    platforms: [
      { name: 'iPhone', where: 'App Store', status: 'Coming soon' },
      { name: 'Android', where: 'Zapstore', status: 'Coming soon' },
      { name: 'Web', where: 'Installable web app', status: 'Coming soon' },
    ],
    cta: 'Read the code on GitHub',
  },

  extras: {
    kicker: 'Built for a real store room',
    title: 'A paper inventory and an export file.',
    items: [
      { title: 'A paper inventory', body: 'Print the whole inventory as a clean PDF sheet for the store-room door or the go-bag. It works when no device does.' },
      { title: 'Export to your own files', body: 'Save everything to a file you control: USB stick, encrypted drive, wherever you trust. Import it on another device.' },
    ],
  },

  faq: {
    kicker: 'Questions',
    title: 'Good to know',
    items: [
      {
        q: 'When can I get it?',
        a: 'MyPrepstock is still in development and has not been released. It is coming to the App Store for iPhone and to Zapstore for Android, with an installable web app alongside. This page will say when it is out.',
      },
      {
        q: 'What will it cost?',
        a: 'Nothing to use. No adverts, no subscription and no account. The code will be published as open source at release.',
      },
      {
        q: 'Does it work with no internet at all?',
        a: 'Yes. Viewing and editing your inventory, scanning barcodes, the dashboard, the expiring list and reminders all work offline. Only the name lookup for a barcode you have never scanned needs a connection, and you can type the name instead.',
      },
      {
        q: 'What data leaves my phone?',
        a: 'The barcode of a product this phone has not seen, sent to Open Food Facts with the app’s language, name and version, your IP address and the usual technical data of a web request. You can turn that off and type the name. The inventory, quantities and locations are not in that request. On iPhone, your own device backup can still include the app’s data if you have backup switched on.',
      },
      {
        q: 'Is there cloud sync or backup?',
        a: 'There is no sync and no server of ours. The app keeps an automatic safety copy in its own private storage. On iPhone that copy is included in your own device backup (iCloud or a computer) if you have one switched on; on Android it moves only by direct device-to-device transfer to a new phone, never to Google Drive or any cloud backup. For a portable backup you control, export a file. A printable paper inventory is there as a last resort.',
      },
      {
        q: 'Can I set a 30-day or 90-day target?',
        a: 'Yes. The target is a number of days you choose, and the dashboard shows your cover against it, with the gaps listed.',
      },
      {
        q: 'How is “days of cover” worked out?',
        a: 'From your household. Water needed per day is people × litres per person, plus pets. Food is counted in kilocalories per adult and per child. Your cover is the lower of the two, and the app names which one runs out first. Items with no volume or energy value are listed as “not counted” rather than guessed.',
      },
      {
        q: 'Can it track things that are not food?',
        a: 'Yes: fuel, batteries, medicine, first aid, pet supplies and anything else you keep, each with a quantity, a place, notes and an optional date. Only water and food count towards days of cover; the rest feeds the essentials checklist and the reminders.',
      },
      {
        q: 'Does it run on GrapheneOS or other de-Googled phones?',
        a: 'That is a design requirement. The Android build uses no Google Play Services, and reminders are local notifications rather than Google push.',
      },
    ],
  },

  final: {
    title: 'Your stores, counted and in date.',
    lead: 'Coming soon to the App Store and Zapstore.',
    cta: 'Follow on GitHub',
    cta2: 'Questions? See support',
  },

  footer: {
    tagline: 'Your emergency supplies, counted, rotated and ready. Offline.',
    project: 'Project',
    help: 'Help',
    legal: 'Legal',
    github: 'GitHub',
    issues: 'Report an issue',
    support: 'Support',
    contact: 'Contact',
    privacy: 'Privacy policy',
    licence: 'Licence (GPL-3.0)',
    off: `Product names come from <a href="${OFF}" rel="noopener">Open Food Facts</a>, available under the <a href="https://opendatacommons.org/licenses/odbl/1-0/" rel="noopener">Open Database License</a>.`,
    free: 'MyPrepstock is free, and its code will be published under GPL-3.0 at release. There are no adverts and no tracking, in the app or on this site.',
    marks: 'App Store is a service mark of Apple Inc. MyPrepstock is an independent project.',
    copyright: 'MyPrepstock contributors. Code to be released under GPL-3.0.',
  },

  legal: {
    updated: 'Last updated',
    updatedDate: '1 December 2026',
    draft: 'Draft: this policy must be reviewed by the project owner before launch.',
    back: 'Back to the home page',
  },

  // TODO(owner): the hosting provider is named neutrally on purpose, so the text stays true before and after
  // the move from Vercel to the EU VPS (ADR-0011 D7). Once the move is done, decide whether to name the
  // provider and say "hosted in the EU", and update all 10 languages and the date of the policy.
  privacyPage: {
    metaTitle: 'Privacy policy · MyPrepstock',
    metaDescription:
      'MyPrepstock stores your inventory on your device only. No account, no analytics, no cookies. The only optional network request is a barcode lookup to Open Food Facts.',
    title: 'Privacy policy',
    intro:
      'MyPrepstock is built so that we do not hold your data. This page explains what the app and this website do, in plain language.',
    summaryTitle: 'In short',
    summary: [
      'The app stores your inventory on your device. There is no account and no server of ours.',
      'There are no analytics, adverts or trackers in the app or on this website.',
      'The only lookup the app makes sends a barcode number, the app’s language, name and version and the usual technical data of a web request to Open Food Facts, and you can turn it off.',
      'This website sets no cookies.',
    ],
    sections: [
      {
        h: 'Who is responsible',
        p: [
          'MyPrepstock is an independent project, and its code will be published as open source at release. For any question about privacy, write to <a href="mailto:hello@myprepstock.com">hello@myprepstock.com</a>.',
        ],
      },
      {
        h: 'The app',
        p: [
          '<strong>Your data stays on your device.</strong> Items, quantities, locations, expiry dates, household size, targets and settings are saved in the app’s local storage on your phone or browser. We do not receive them and cannot see them.',
          '<strong>No account.</strong> The app never asks for a name, an email address or a password.',
          '<strong>No analytics.</strong> The app contains no analytics, advertising or tracking code and no third-party SDKs that send data off the device.',
          '<strong>Notifications are local.</strong> Expiry and kit-review reminders are scheduled by the app on your device. They do not pass through a push server.',
          '<strong>Camera.</strong> The camera is used only to read barcodes and, when you ask, the energy and weight on a label. Images are processed on the device and are not stored or sent.',
          '<strong>Safety copy and device backups.</strong> The app keeps an automatic safety copy of your inventory in its private storage. On iPhone, that copy is included in your own iPhone backup (iCloud or a computer) if you have one enabled; that backup belongs to you and is handled by Apple under your Apple account, not by us. On Android, the copy is carried only by a direct device-to-device transfer to a new phone. It is never sent to Google Drive or any other cloud backup.',
          '<strong>Export files.</strong> When you export your inventory or print the inventory sheet, the file is created on your device and goes only where you send it with the share sheet.',
        ],
      },
      {
        h: 'Barcode lookup (optional)',
        p: [
          `Apart from loading the web app’s own files (see “The web app” below), this is the only network request the app makes. When you scan a barcode the app has not seen before, it asks <a href="${OFF}" rel="noopener">Open Food Facts</a> for the product’s name. That request contains the barcode number, the app’s language, name and version, and the list of product details wanted (in the phone apps the name and version travel in an identifier that also gives a generic contact address). As with any internet request, your IP address and the usual technical data of a web request reach their servers; in the web app these include your browser’s own identifier and preferred languages. It contains nothing about your household or your inventory.`,
          'Results are saved on your device, so the same product is not looked up again for months: a barcode Open Food Facts did not know is tried again after 30 days, and a known product is refreshed once its saved details are 180 days old.',
          'You can turn product lookup off in the app’s settings. Scanning still works, and you name new products by hand.',
          '<strong>The web app.</strong> If you use MyPrepstock in a browser, its files are loaded from app.myprepstock.com, which is served by our web hosting provider. Like any web host, the provider receives the technical data of those requests, such as your IP address, browser type and the time, and keeps server logs for security and reliability. Your inventory is never in them. The phone apps load nothing else from it. The one exception is the reading data for “Read from label”: on Android it is downloaded once from app.myprepstock.com the first time you read a label. That download is a plain file request and sends nothing about you or your inventory. On iPhone, labels are read by the phone’s built-in reader and nothing is downloaded.',
          'Open Food Facts is an independent non-profit project. Its handling of requests is described in its <a href="https://world.openfoodfacts.org/privacy" rel="noopener">privacy policy</a>.',
        ],
      },
      {
        h: 'App stores',
        p: [
          'If you install the app from the Apple App Store or Zapstore, the store processes your download under its own privacy policy. Optional tips on iOS are processed by Apple’s In-App Purchase; Apple handles the payment and we receive no payment details.',
        ],
      },
      {
        h: 'This website',
        p: [
          '<strong>No cookies, no analytics.</strong> myprepstock.com does not set cookies, does not use analytics and loads nothing from third parties. Fonts and scripts are served from this site.',
          '<strong>Your theme choice.</strong> If you use the light/dark switch, your choice is remembered in your browser’s local storage. It never leaves your browser.',
          '<strong>Hosting.</strong> The site is served by a web hosting provider. Like any web host, it processes technical data needed to deliver pages, such as your IP address, browser type and the time of the request, and keeps server logs for security and reliability.',
          '<strong>Links.</strong> Links to Open Food Facts, the licence text and the app stores take you to sites with their own policies.',
        ],
      },
      {
        h: 'Email',
        p: [
          'If you write to us, we use your address and message only to reply, and keep the conversation only as long as it is needed.',
        ],
      },
      {
        h: 'Your rights',
        p: [
          'Under the GDPR you have the right to access, correct or erase personal data, to restrict or object to its processing, and to complain to your data protection authority (in Portugal, the CNPD). Because your inventory never leaves your device, you control it directly: deleting the app, or clearing its data, removes everything. For data held by our hosting provider or Open Food Facts, you can contact them or us at the address above.',
        ],
      },
      {
        h: 'Changes',
        p: [
          'Optional paid sync is planned; this policy will be updated before it launches. The history of this page will be public in the project’s repository once the code is published.',
        ],
      },
    ],
  },

  supportPage: {
    metaTitle: 'Support · MyPrepstock',
    metaDescription: 'Help with MyPrepstock: common questions and how to contact the project.',
    title: 'Support',
    intro: 'MyPrepstock is a small independent project. Here is how to find answers and how to reach us.',
    contactTitle: 'Get in touch',
    issuesTitle: 'Report a bug or suggest an idea',
    issuesBody: 'GitHub issues are the quickest way. Please say whether you are on iPhone, Android or the web, which version of the app you have, and what you did before the problem appeared.',
    issuesCta: 'Open GitHub issues',
    emailTitle: 'Email',
    emailBody: 'Prefer email, or have a privacy question? Write to us. Replies can take a few days.',
    faqTitle: 'Common questions',
    faq: [
      {
        q: 'Is the app available yet?',
        a: 'Not yet. It is coming to the App Store and Zapstore, with an installable web app. This site will say when it is out.',
      },
      {
        q: 'A barcode was not recognised. What now?',
        a: 'Not every product is in Open Food Facts, and lookups need a connection the first time. Type the name by hand; the app remembers it for next time. You can also add the product to Open Food Facts to help others.',
      },
      {
        q: 'I am not getting reminders.',
        a: 'Check that notifications are allowed for MyPrepstock in your phone’s settings, and that reminders are switched on in the app under Settings → Reminders. Reminders are scheduled on the device and do not need a connection.',
      },
      {
        q: 'How do I move to a new phone?',
        a: 'Use Settings → Export to save a file, move it to the new phone, then use Import. There is no account and no server copy, so keep an export somewhere safe.',
      },
      {
        q: 'I lost my phone. Can you restore my inventory?',
        a: 'No. We never have your data, so we cannot restore it. If you had an iPhone backup, restoring it to a new iPhone brings the app’s data back. Otherwise, an export file is your backup.',
      },
      {
        q: 'How can I help?',
        a: 'For now, write to us with ideas, corrections or problems you spot. Once the code is published you will be able to report issues, help translate and contribute on GitHub.',
      },
    ],
  },

  notFound: {
    title: 'Page not found',
    body: 'That page is not on the shelf.',
    cta: 'Back to the home page',
  },

  github: GITHUB,
};
