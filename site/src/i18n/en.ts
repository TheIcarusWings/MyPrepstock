// English strings. Keep this file and pt.ts in step: every key exists in both.
const GITHUB = 'https://github.com/TheIcarusWings/MyPrepstock';
const OFF = 'https://world.openfoodfacts.org';

export default {
  code: 'en',
  htmlLang: 'en',
  ogLocale: 'en_GB',
  otherLabel: 'Português',
  otherShort: 'PT',
  thisShort: 'EN',

  meta: {
    title: 'MyPrepstock: know how long your household is covered',
    description:
      'A free, open-source app for household emergency supplies. Track food, water and medicine, get expiry reminders and see how many days you are covered for. Offline, private, no account.',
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

  hero: {
    eyebrow: 'Household emergency supplies',
    title: 'Know how long your household is covered.',
    lead:
      'MyPrepstock keeps track of the food, water, medicine and batteries you keep for emergencies: what you have, where it is and when it expires. It works offline, with no account.',
    cta: 'Follow on GitHub',
    cta2: 'See how it works',
    soon: 'Coming soon to the App Store and Zapstore.',
    free: 'Free and open source',
    demoTitle: 'Try it: scan the shelf',
    demoHint: 'Tap an item on the shelf, or pick one here, and watch the days add up.',
    reset: 'Start again',
    shelfAlt: 'A tidy shelf with bottled water, jerricans, tins, pasta, a first aid kit, a lantern and a bag of dog food.',
    sceneLabel: 'Interactive shelf. Each item can also be scanned with the buttons below.',
    scanned: 'Scanned',
    announceAdded: 'Added: {name}, {qty}. Covered for {days} days.',
    announceReset: 'Shelf reset. Nothing counted yet.',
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
    ofTarget: 'of your 7-day target',
    waterFirst: 'Water runs out first. Food would last {n} days.',
    foodFirst: 'Food runs out first. Water would last {n} days.',
    nothing: 'Nothing counted yet. Scan something to begin.',
    coverage: 'Coverage',
    water: 'Water',
    food: 'Food',
    dogFood: 'Dog food',
    dogDetail: '3 kg at 250 g a day',
    essentials: 'Essentials',
    essentialsDetail: 'First aid kit, lantern',
    of: 'of',
    short: 'short',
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
    productChip: 'Água mineral 1.5 L',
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
      milk: ['Leite UHT meio-gordo 1 L', '2 cartons · Pantry', '4 days', '28 Nov 2026'],
      biscuits: ['Bolachas Maria 200 g', '1 pack · Pantry', '6 days', '30 Nov 2026'],
      jerrican: ['Jerrican 10 L (self-filled)', '2 containers · 20 L · Garage', 'Refill 18 days', '12 Dec 2026'],
      bars: ['Barras de cereais', '6 bars · Pantry', '21 days', '15 Dec 2026'],
      pasta: ['Esparguete 500 g', '2 of 5 packs · Pantry', '37 days', '31 Dec 2026'],
      peach: ['Pêssego em calda 820 g', '1 of 3 cans · Pantry', '68 days', '31 Jan 2027'],
    },
  },

  // Items on the hero shelf. Quantities add up to the approved dashboard: 52.5 L and 32,480 kcal.
  items: {
    water: { name: 'Mineral water 1.5 L', qty: '15 bottles', short: 'Bottled water' },
    jerrican: { name: 'Jerrican 10 L, self-filled', qty: '3 containers', short: 'Jerricans' },
    cans: { name: 'Tinned food', qty: '20 tins', short: 'Tins' },
    pasta: { name: 'Pasta and rice', qty: '5 kg', short: 'Pasta and rice' },
    aid: { name: 'First aid kit', qty: '1 kit', short: 'First aid kit' },
    light: { name: 'Lantern and batteries', qty: '1 lantern, 8 batteries', short: 'Lantern' },
    dog: { name: 'Dog food 3 kg', qty: '1 bag', short: 'Dog food' },
  },

  problem: {
    kicker: 'The problem',
    title: 'Most emergency kits are a cupboard and a guess.',
    lead: 'You bought the water and the tins. Then life carried on, and the shelf stopped being looked at.',
    points: [
      {
        title: 'Things expire quietly',
        body: 'The tin at the back went out of date last spring. Nobody noticed, because nobody looks until the day they need it.',
      },
      {
        title: '“Enough” is hard to judge',
        body: 'Is that enough water for four people and a dog? For three days, or for seven? A shelf does not say.',
      },
      {
        title: 'Lists go stale',
        body: 'A spreadsheet is right on the day you write it. It drifts the first time someone borrows a pack of pasta.',
      },
    ],
    ledgerTitle: 'Back of the cupboard',
    ledger: [
      ['Tinned peaches', 'Expired 7 months ago'],
      ['Paracetamol', 'Expired 24 days ago'],
      ['Water, 6 bottles', 'Days of cover: unknown'],
      ['AA batteries', 'Bought in… 2021?'],
    ],
    resolve: 'MyPrepstock turns the cupboard into a short, honest answer.',
  },

  how: {
    kicker: 'How it works',
    title: 'One question at a time.',
    lead: 'Adding something takes a few taps while you are putting the shopping away. No forms to fill in.',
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
    kicker: 'The readiness dashboard',
    title: 'One number for the whole household.',
    lead: 'Tell MyPrepstock who lives with you. It works out the water and food you would need each day, then shows how long your stock would last and what runs out first.',
    coveredFor: 'Covered for',
    days: 'days',
    day: 'day',
    target: 'of a 7-day target',
    calcTitle: 'Try a different household',
    calcHint: 'Same stock on the shelf: 52.5 L of water and 32,480 kcal of food.',
    adults: 'Adults',
    children: 'Children',
    dogs: 'Dogs',
    fewer: 'One fewer: {label}',
    more: 'One more: {label}',
    water: 'Water',
    food: 'Food',
    perDay: 'a day',
    waterFirst: 'Water runs out first.',
    foodFirst: 'Food runs out first.',
    both: 'Water and food run out together.',
    met: 'The 7-day target is met.',
    gapsTitle: 'It also shows the gaps',
    gaps: [
      ['Add 17.5 L of water', 'For example 12 bottles of 1.5 L'],
      ['Add 5,320 kcal of food', 'About one more day for your household'],
      ['2 essentials missing', 'Battery radio · Whistle'],
    ],
    defaults:
      'Defaults: 3 L of water per person and 1 L per dog each day, 2,000 kcal per adult and 1,400 per child. You can change every one of them.',
  },

  rotate: {
    kicker: 'Rotation and reminders',
    title: 'Use it before it expires. Replace it before you need it.',
    lead: 'Every batch has its own date. MyPrepstock tells you in good time, so things get eaten rather than thrown away.',
    ladderTitle: 'Three reminders, then a clear flag',
    ladder: [
      { badge: '90 days', title: 'Time to plan a replacement', cls: 'b90' },
      { badge: '30 days', title: 'Use it or swap it this month', cls: 'b30' },
      { badge: '7 days', title: 'Use it this week', cls: 'b7' },
      { badge: 'Expired', title: 'Marked clearly, never hidden', cls: 'bx' },
    ],
    cards: [
      {
        title: 'Water has two clocks',
        body: 'Sealed bottles follow the date on the label. Containers you filled yourself are counted from the fill date and come round for a refill every 6 months.',
      },
      {
        title: 'A kit review twice a year',
        body: 'Every six months, a short checklist: quantities, dates, water and batteries. Ten minutes, then it is done until next time.',
      },
      {
        title: 'Reminders that stay on the phone',
        body: 'Notifications are scheduled on your device. No server sends them, so they arrive with or without a connection.',
      },
    ],
    notifApp: 'MyPrepstock',
    notifTime: '09:00',
    notifTitle: '2 items to use this week',
    notifBody: 'Leite UHT meio-gordo 1 L and Bolachas Maria 200 g expire within 7 days.',
  },

  privacy: {
    kicker: 'Offline and private by design',
    title: 'Your inventory is nobody else’s business.',
    lead: 'There is no account and no server holding your list. Everything is stored on your phone and works without a connection.',
    cards: [
      { title: 'Works offline', body: 'Inventory, dashboard, scanning, the expiring list and reminders all work with no internet. Useful on the day the network is down.' },
      { title: 'No account', body: 'No sign-up, no email address, no password. Open the app and start scanning.' },
      { title: 'No tracking', body: 'No analytics, no advertising SDKs, no crash reporters phoning home. The same is true of this website.' },
    ],
    ledgerTitle: 'What leaves your device',
    ledgerOn: 'One thing, and only when you scan a new barcode.',
    ledgerOff: 'Nothing at all.',
    rows: [
      ['Your inventory and quantities', 'Stays on the device'],
      ['Household size and targets', 'Stays on the device'],
      ['Expiry dates and reminders', 'Stays on the device'],
      ['Export files', 'Created by you, kept where you put them'],
    ],
    lookupRow: 'Barcode number',
    lookupOn: 'Sent to Open Food Facts to find the product name',
    lookupOff: 'Not sent. Name products by hand',
    switchLabel: 'Product lookup',
    switchHint: 'The same switch is in the app’s settings.',
    more: 'Read the privacy policy',
  },

  open: {
    kicker: 'Open source',
    title: 'Free, open source and friendly to de-Googled phones.',
    lead: 'MyPrepstock is published under the GPL-3.0 licence. Anyone can read the code, check what it does and help improve it. It is paid for by voluntary donations, never by your data.',
    points: [
      { title: 'GPL-3.0', body: 'The source stays free. An extra permission allows app-store distribution.' },
      { title: 'No Google services', body: 'The Android build needs no Play Services, no Firebase and no Google push.' },
      { title: 'Zapstore', body: 'Android releases are signed and distributed over Nostr through Zapstore.' },
      { title: 'Donations, not ads', body: 'No adverts, no subscriptions. Tips are optional.' },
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
    kicker: 'Also in version 1',
    title: 'The small things a real cupboard needs.',
    items: [
      { title: 'Places and batches', body: 'Pantry, garage, go-bag. The same product can sit in several places with different dates.' },
      { title: 'Export and import', body: 'Save everything to a file you control and bring it back on another phone.' },
      { title: 'Printable inventory sheet', body: 'A clean PDF for the inside of the cupboard door, for when the phone is flat.' },
      { title: 'Pets count too', body: 'Dogs and cats get their own water and food targets.' },
    ],
  },

  looks: {
    kicker: 'Languages and themes',
    title: 'In English e em português. Light and dark.',
    lead: 'The app follows your phone’s language and appearance, or you can set them yourself. This page does the same: try the switches at the top.',
    captionA: 'English · Light',
    captionB: 'Português · Escuro',
  },

  faq: {
    kicker: 'Questions',
    title: 'Good to know',
    items: [
      {
        q: 'When can I get it?',
        a: 'MyPrepstock is still in development and has not been released. It is coming to the App Store for iPhone and to Zapstore for Android, with an installable web app alongside. Follow the project on GitHub to hear when it is out.',
      },
      {
        q: 'What will it cost?',
        a: 'Nothing. The app is free, with no adverts and no subscription. If it is useful to you, you will be able to leave an optional tip.',
      },
      {
        q: 'Do I need an account?',
        a: 'No. There is no sign-up of any kind. Your inventory is stored on your device.',
      },
      {
        q: 'Does it work without internet?',
        a: 'Yes. Viewing and editing your inventory, scanning barcodes, the dashboard, the expiring list and reminders all work offline. Only the name lookup for a barcode you have never scanned needs a connection, and you can type the name instead.',
      },
      {
        q: 'What data leaves my phone?',
        a: 'Only the barcode number of a product you scan, which is sent to Open Food Facts to look up its name. You can turn that off in settings. Nothing else is sent anywhere.',
      },
      {
        q: 'How is “days covered” worked out?',
        a: 'From your household. Water needed per day is people × litres per person, plus pets. Food is counted in kilocalories per adult and per child. Your cover is the lower of the two, and the app names which one runs out first. Items with no volume or energy value are listed as “not counted” rather than guessed.',
      },
      {
        q: 'Can I move my data to another phone?',
        a: 'Yes, with export and import: the app writes a file, you move it however you like, and import it on the other device. There is no cloud sync in version 1.',
      },
      {
        q: 'Is this an app for “preppers”?',
        a: 'It is for ordinary households. Many civil protection authorities suggest keeping a few days of water, food and essentials at home. MyPrepstock helps you do that calmly and keep it up to date.',
      },
    ],
  },

  final: {
    title: 'A few days of supplies, kept in order.',
    lead: 'Coming soon to the App Store and Zapstore. Follow the project to know when it is ready.',
    cta: 'Follow on GitHub',
    cta2: 'Questions? See support',
  },

  footer: {
    tagline: 'Household emergency supplies, ready when you need them.',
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
    donate: 'MyPrepstock is free and supported by voluntary donations. There are no adverts and no tracking, in the app or on this site.',
    marks: 'App Store is a service mark of Apple Inc. MyPrepstock is an independent project.',
    copyright: 'MyPrepstock contributors. Code under GPL-3.0.',
  },

  legal: {
    updated: 'Last updated',
    updatedDate: '24 November 2026',
    draft: 'Draft: this policy must be reviewed by the project owner before launch.',
    back: 'Back to the home page',
  },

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
      'The only data the app can send is a barcode number, to Open Food Facts, and you can turn that off.',
      'This website sets no cookies.',
    ],
    sections: [
      {
        h: 'Who is responsible',
        p: [
          'MyPrepstock is an open-source project. For any question about privacy, write to <a href="mailto:hello@myprepstock.com">hello@myprepstock.com</a>.',
        ],
      },
      {
        h: 'The app',
        p: [
          '<strong>Your data stays on your device.</strong> Items, quantities, locations, expiry dates, household size, targets and settings are saved in the app’s local storage on your phone or browser. We do not receive them and cannot see them.',
          '<strong>No account.</strong> The app never asks for a name, an email address or a password.',
          '<strong>No analytics.</strong> The app contains no analytics, advertising or tracking code and no third-party SDKs that send data off the device.',
          '<strong>Notifications are local.</strong> Expiry and kit-review reminders are scheduled by the app on your device. They do not pass through a push server.',
          '<strong>Camera.</strong> The camera is used only to read barcodes. Images are processed on the device and are not stored or sent.',
          '<strong>Export files.</strong> When you export your inventory or print the inventory sheet, the file is created on your device. Where it goes next is up to you.',
        ],
      },
      {
        h: 'Barcode lookup (optional)',
        p: [
          `When you scan a barcode the app has not seen before, it asks <a href="${OFF}" rel="noopener">Open Food Facts</a> for the product’s name. That request contains the barcode number and, as with any internet request, your IP address and a generic app identifier reach their servers. It contains nothing about you, your household or your inventory.`,
          'Results are saved on your device, so the same product is not looked up twice.',
          'You can turn product lookup off in the app’s settings. Scanning still works, and you name new products by hand.',
          'Open Food Facts is an independent non-profit project. Its handling of requests is described in its <a href="https://world.openfoodfacts.org/privacy" rel="noopener">privacy policy</a>.',
        ],
      },
      {
        h: 'App stores',
        p: [
          'If you install the app from the Apple App Store or Zapstore, the store processes your download under its own privacy policy. Optional tips on iOS are handled by Apple’s In-App Purchase; we do not receive your payment details.',
        ],
      },
      {
        h: 'This website',
        p: [
          '<strong>No cookies, no analytics.</strong> myprepstock.com does not set cookies, does not use analytics and loads nothing from third parties. Fonts and scripts are served from this site.',
          '<strong>Your theme choice.</strong> If you use the light/dark switch, your choice is remembered in your browser’s local storage. It never leaves your browser.',
          '<strong>Hosting.</strong> The site is hosted by Vercel Inc. Like any web host, Vercel processes technical data needed to deliver pages, such as your IP address, browser type and the time of the request, and keeps server logs for security and reliability. See <a href="https://vercel.com/legal/privacy-policy" rel="noopener">Vercel’s privacy policy</a>.',
          '<strong>Links.</strong> Links to GitHub, Open Food Facts and the app stores take you to sites with their own policies.',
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
          'Under the GDPR you have the right to access, correct or erase personal data, to restrict or object to its processing, and to complain to your data protection authority (in Portugal, the CNPD). Because your inventory never leaves your device, you control it directly: deleting the app, or clearing its data, removes everything. For data held by Vercel or Open Food Facts, you can contact them or us at the address above.',
        ],
      },
      {
        h: 'Changes',
        p: [
          'If the app gains an optional sync or backup feature in the future, it will be opt-in and this policy will be updated before it ships. The history of this page is public in the project’s repository.',
        ],
      },
    ],
  },

  supportPage: {
    metaTitle: 'Support · MyPrepstock',
    metaDescription: 'Help with MyPrepstock: common questions, how to report a problem on GitHub and how to contact the project.',
    title: 'Support',
    intro: 'MyPrepstock is a small open-source project. Here is how to find answers and how to reach us.',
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
        a: 'Not yet. It is coming to the App Store and Zapstore, with an installable web app. Follow the GitHub repository for release news.',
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
        a: 'Use Settings → Export to save a file, move it to the new phone, then use Import. There is no account or cloud copy, so keep an export somewhere safe.',
      },
      {
        q: 'I lost my phone. Can you restore my inventory?',
        a: 'No. We never have your data, so we cannot restore it. An export file is your backup.',
      },
      {
        q: 'How can I support the project?',
        a: 'Report problems, suggest improvements, help translate or contribute code on GitHub. A way to leave an optional tip will be available when the app is released.',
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
