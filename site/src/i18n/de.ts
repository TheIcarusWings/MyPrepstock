// German strings (du). Terms follow the app's German glossary (docs/i18n/glossary-de.md).
// Keep this file and en.ts in step: every key exists in both.
import type en from './en';

const GITHUB = 'https://github.com/TheIcarusWings/MyPrepstock';
const OFF = 'https://de.openfoodfacts.org';

const de: typeof en = {
  code: 'de',
  htmlLang: 'de',
  ogLocale: 'de_DE',
  name: 'Deutsch',
  short: 'DE',
  sp: ' ',

  meta: {
    title: 'MyPrepstock: Wisse, wie lange dein Vorrat reicht',
    description:
      'Ein kostenloses Inventar für Notvorräte: Vorratskammer, gelagertes Wasser, Brennstoff, Medikamente und Notfallrucksäcke. Rotationserinnerungen und Tage, die dein Vorrat reicht. Komplett offline, ohne Konto, und dein Inventar wird nie an uns gesendet.',
    ogAlt: 'MyPrepstock. Reicht für 5 Tage: Das Wasser geht zuerst aus.',
  },

  a11y: {
    skip: 'Zum Inhalt springen',
    home: 'MyPrepstock Startseite',
    mainNav: 'Hauptnavigation',
    footerNav: 'Fußbereich',
    theme: 'Farbschema',
    themeToLight: 'Zum hellen Design wechseln',
    themeToDark: 'Zum dunklen Design wechseln',
    language: 'Sprache',
    menu: 'Menü',
  },

  nav: {
    how: 'So funktioniert es',
    readiness: 'Vorsorge',
    privacy: 'Datenschutz',
    open: 'Open Source',
    faq: 'FAQ',
    follow: 'Auf GitHub folgen',
  },

  where: {
    label: 'Wo die Vorräte sind',
    home: 'Zu Hause',
    bag: 'Notfallrucksack',
    note: 'Zwei Orte, ein Inventar: was zu Hause lagert und was im Rucksack an der Haustür gepackt ist.',
  },

  hero: {
    eyebrow: 'Inventar für die Vorsorge',
    title: 'Wisse, wie lange dein Vorrat reicht.',
    lead:
      'MyPrepstock ist ein Inventar für Vorratskammer, gelagertes Wasser, Brennstoff, Medikamente, Batterien und Notfallrucksäcke. Es hält fest, was du hast, wo es liegt und wann es rotiert werden sollte, und rechnet aus, für wie viele Tage dein Vorrat reicht. Komplett offline. Ohne Konto. Dein Inventar wird nie an uns oder an einen unserer Server gesendet.',
    cta: 'Auf GitHub folgen',
    cta2: 'So funktioniert es',
    soon: 'Bald im App Store und bei Zapstore.',
    free: 'Kostenlos · Open Source · offline',
    demoTitle: 'Probier es aus: Tippe auf einen Gegenstand',
    demoHint: 'Tippe auf ein Ausrüstungsteil und sieh dir die Übersicht an. Jedes zeigt, wie die App es erfasst.',
    reset: 'Von vorn beginnen',
    scanned: 'Erfasst',
    announceAdded: 'Hinzugefügt: {name}, {qty}. Reicht für {days} Tage.',
    announceReset: 'Regal auf den Ausgangsbestand zurückgesetzt.',
    tagEmpty: 'Tippe auf einen Gegenstand, um seinen Eintrag zu sehen',
    tagLabels: ['Menge', 'Ort', 'Datum', 'Zählt als'],
  },

  // Strings shown inside the app mockups. They follow the app's German copy.
  app: {
    dashboard: 'Übersicht',
    offline: 'Offline',
    household: '2 Erwachsene, 1 Kind, 1 Hund · 7-Tage-Ziel',
    overall: 'Gesamtversorgung',
    coveredFor: 'Reicht für',
    days: 'Tage',
    day: 'Tag',
    dayForms: { one: 'Tag', few: 'Tage', many: 'Tage', other: 'Tage' },
    ofTarget: 'deines 7-Tage-Ziels',
    waterFirst: 'Das Wasser geht zuerst aus. Lebensmittel würden {n} Tage reichen.',
    foodFirst: 'Die Lebensmittel gehen zuerst aus. Wasser würde {n} Tage reichen.',
    coverage: 'Abdeckung',
    water: 'Wasser',
    food: 'Lebensmittel',
    dogFood: 'Hundefutter',
    dogDetail: '3 kg bei 250 g am Tag',
    essentials: 'Basisartikel',
    essentialsDetail: 'Checkliste mit 8 Artikeln',
    targetMet: 'Dein 7-Tage-Ziel ist erreicht.',
    metShort: 'Ziel erreicht',
    of: 'von',
    shortFmt: '{amount} fehlen',
    notYet: 'Nicht hinzugefügt',
    added: 'Hinzugefügt',
    tabs: ['Übersicht', 'Vorrat', 'Scannen', 'Ablauf', 'Optionen'],
    waterFormula: '3 Personen × 3 L + 1 Hund × 1 L = 10 L pro Tag',
    foodFormula: '2 Erwachsene × 2.000 + 1 Kind × 1.400 = 5.400 kcal pro Tag',
    scan: 'Scannen',
    cameraPreview: 'Live-Kameravorschau',
    pointAt: 'Auf den Barcode der Packung richten',
    readAuto: 'Er wird automatisch gelesen. Kein Tippen nötig.',
    scanOffline:
      'Scannen funktioniert offline. Produkte, die du schon gescannt hast, werden von diesem Telefon ergänzt. Ein neues kannst du von Hand benennen und später vervollständigen.',
    enterManually: 'Barcode manuell eingeben',
    addItem: 'Artikel hinzufügen',
    productChip: 'Mineralwasser 1,5 L',
    expiryQ: 'Wann läuft es ab?',
    expiryHint: 'Tippe auf einen Monat (MHD). Als Tag gilt das Monatsende.',
    quick: [
      ['+6 Mon.', 'Mai 2027'],
      ['+1 Jahr', 'Nov 2027'],
      ['+2 Jahre', 'Nov 2028'],
    ],
    months: ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'],
    noExpiry: 'Ohne Ablauf',
    exactDate: 'Genaues Datum',
    expiryChip: 'Nov 2027',
    qtyQ: 'Wie viele?',
    qtyHint: 'Zähle, was du jetzt einlagerst.',
    bottles: 'Flaschen',
    changeUnit: 'Einheit ändern',
    qtyNote: '12 Flaschen = 18 L, etwa 1,8 Tage Wasser für deinen Haushalt.',
    done: 'Fertig',
    usualPlace: 'Kommt in die Garage, den üblichen Ort für dieses Produkt.',
    expiring: 'Bald ablaufend',
    expiringSub: '8 Chargen in den nächsten 90 Tagen fällig',
    byUrgency: 'Nach Dringlichkeit',
    oldestFirst: 'Älteste zuerst',
    grpExpired: 'Abgelaufen',
    grp7: 'Innerhalb von 7 Tagen',
    grp30: 'Innerhalb von 30 Tagen',
    grp90: 'Innerhalb von 90 Tagen',
    rows: {
      paracetamol: ['Paracetamol 500 mg', '20 Tabletten · Bad', 'vor 24 Tagen', '31.10.2026'],
      milk: ['H-Milch 1,5 % 1 L', '2 Packungen · Vorratskammer', '4 Tage', '28.11.2026'],
      biscuits: ['Butterkekse 200 g', '1 Packung · Vorratskammer', '6 Tage', '30.11.2026'],
      jerrican: ['Kanister 10 L (selbst abgefüllt)', '2 Behälter · 20 L · Garage', 'Erneuern in 18 Tagen', '12.12.2026'],
      bars: ['Müsliriegel', '6 Riegel · Vorratskammer', '21 Tage', '15.12.2026'],
      pasta: ['Spaghetti 500 g', '2 von 5 Packungen · Vorratskammer', '37 Tage', '31.12.2026'],
      peach: ['Pfirsiche in Sirup 820 g', '1 von 3 Dosen · Vorratskammer', '68 Tage', '31.01.2027'],
    },
  },
  // Items on the hero rack. Water and food add up to the dashboard: 52,5 L and 32.480 kcal.
  items: {
    water: { name: 'Flaschenwasser 1,5 L', qty: '15 Flaschen', short: 'Flaschen\u00adwasser', place: 'Vorratskammer', date: 'MHD Mär 2027', counts: '+22,5 L Wasser' },
    jerrican: { name: 'Kanister 10 L, selbst abgefüllt', qty: '3 Behälter', short: 'Kanister', place: 'Garage', date: 'Erneuern bis 12.12.2026', counts: '+30 L Wasser' },
    cans: { name: 'Konserven', qty: '20 Dosen', short: 'Konserven', place: 'Vorratskammer', date: 'Älteste: Jan 2027', counts: '+14.000 kcal' },
    buckets: { name: 'Reis und Bohnen, versiegelte Eimer', qty: '5 kg', short: 'Vorrats\u00adeimer', place: 'Keller', date: 'MHD Jun 2030', counts: '+18.480 kcal' },
    aid: { name: 'Erste-Hilfe-Set', qty: '1 Set', short: 'Erste-Hilfe-Set', place: 'Flurschrank', date: 'Prüfen bis Feb 2027', counts: 'Basisartikel, bereits eingerechnet' },
    radio: { name: 'Kurbelradio und Stirnlampe', qty: '1 Radio, 1 Stirnlampe, 8 AA', short: 'Radio und Licht', place: 'Notfallrucksack', date: 'Batterien: Aug 2029', counts: 'Basisartikel: Batterieradio' },
    stove: { name: 'Campingkocher und Gas', qty: '1 Kocher, 4 Kartuschen', short: 'Kocher und Gas', place: 'Garage', date: 'Ohne Ablauf', counts: 'Basisartikel, bereits eingerechnet' },
    bag: { name: 'Notfallrucksack', qty: '1 Rucksack, 23 Artikel', short: 'Notfall\u00adrucksack', place: 'Flur', date: 'Alle 6 Monate prüfen', counts: 'Basisartikel: enthält die Pfeife' },
    dog: { name: 'Hundefutter 3 kg', qty: '1 Sack', short: 'Hunde\u00adfutter', place: 'Garage', date: 'MHD Feb 2027', counts: '12 Tage für den Hund' },
  },

  problem: {
    kicker: 'Das Problem',
    title: 'Ein Vorrat, den du nicht zählen kannst, ist eine Vermutung.',
    lead: 'Ein neuer Karton wird vor einen alten geschoben. Ein Jahr später sind Datum und Menge nur noch geraten.',
    points: [
      {
        title: 'Die Rotation rutscht',
        body: 'Was zuerst reinkommt, geht zuerst raus – bis ein neuer Karton vor einen alten geschoben wird. Die Dosen hinten laufen ab, und du findest sie, wenn es nichts mehr nützt.',
      },
      {
        title: 'Die Tage, die der Vorrat reicht, sind nur grob geschätzt',
        body: 'Sind das 30 Tage Wasser für vier Personen und einen Hund, oder elf? Volle Regale wirken beruhigend. Nur Rechnen sagt dir, wie lange sie reichen.',
      },
      {
        title: 'Tabellen veralten, Cloud-Apps plaudern',
        body: 'Eine Tabelle stimmt an dem Tag, an dem du sie schreibst. Eine Cloud-Inventar-App ist schlimmer: Sie legt eine Liste dessen, was du lagerst und wo, auf dem Server von jemand anderem ab.',
      },
    ],
    rackAlt: 'Ein Stahlregal mit Flaschenwasser, Kanistern und einem Rucksack oben; Konserven, einem Campingkocher, Gaskartuschen und Vorratseimern in der Mitte; einem Erste-Hilfe-Set, Radio, Stirnlampe, Klemmbrett und einem Sack Hundefutter unten.',
  },

  how: {
    kicker: 'So funktioniert es',
    title: 'Einen Karton zu erfassen dauert Sekunden.',
    lead: 'Eine Frage nach der anderen, während du den Vorrat einlagerst. Keine Formulare, und kein Empfang nötig.',
    steps: [
      {
        n: '1',
        title: 'Barcode scannen',
        body: 'Richte die Kamera auf die Packung. Der Produktname wird für dich nachgeschlagen, und alles, was du schon gescannt hast, wird auch ohne Verbindung erkannt.',
        note: 'Kein Barcode? Benenne es von Hand.',
      },
      {
        n: '2',
        title: 'Ablaufmonat antippen',
        body: 'Die meisten Etiketten nennen nur Monat und Jahr, ein Tipp genügt also. Genaue Daten gibt es für Medikamente, und „Ohne Ablauf“ für Dinge, die sich halten.',
        note: 'Bei selbst abgefülltem Wasser wird stattdessen nach dem Abfülldatum gefragt.',
      },
      {
        n: '3',
        title: 'Menge angeben',
        body: 'Zähle, was du einlagerst. Du siehst sofort, was es für deinen Haushalt wert ist: 12 Flaschen, etwa 1,8 Tage Wasser.',
        note: 'Es kommt an den üblichen Ort des Produkts. Du kannst das jederzeit ändern.',
      },
    ],
    stepLabel: 'Schritt',
  },

  ready: {
    kicker: 'Tage, die es reicht',
    title: 'Tage, die es reicht, gemessen an deinem Ziel.',
    lead: 'Lege deinen Haushalt und dein Ziel fest: 72 Stunden, zwei Wochen, 30 Tage, 90 Tage. MyPrepstock rechnet aus, wie viel Wasser und wie viele Lebensmittel du pro Tag brauchst, wie lange dein Vorrat reichen würde und was zuerst ausgeht.',
    coveredFor: 'Reicht für',
    days: 'Tage',
    day: 'Tag',
    dayForms: { one: 'Tag', few: 'Tage', many: 'Tage', other: 'Tage' },
    target: 'deines {n}-Tage-Ziels',
    calcTitle: 'Rechne mit deinen eigenen Zahlen',
    calcHint: 'Nichts, was du hier eingibst, wird gespeichert oder irgendwohin gesendet.',
    adults: 'Erwachsene',
    children: 'Kinder',
    dogs: 'Hunde',
    fewer: 'Einer weniger: {label}',
    more: 'Einer mehr: {label}',
    targetLabel: 'Ziel',
    targets: [['3', '72 Std.'], ['14', '14 Tage'], ['30', '30 Tage'], ['90', '90 Tage']],
    waterStored: 'Gelagertes Wasser',
    foodStored: 'Gelagerte Lebensmittel',
    water: 'Wasser',
    food: 'Lebensmittel',
    perDayFmt: '{v} pro Tag',
    shortByFmt: '{v} fehlen',
    surplus: 'Ziel erreicht',
    waterFirst: 'Das Wasser geht zuerst aus.',
    foodFirst: 'Die Lebensmittel gehen zuerst aus.',
    both: 'Wasser und Lebensmittel gehen gleichzeitig aus.',
    met: 'Ziel erreicht.',
    tankLabel: 'Wassertank: zu {pct} % des Ziels gefüllt',
    gapsTitle: 'Es listet auch die Lücken auf',
    gaps: [
      ['17,5 L Wasser hinzufügen', 'Zum Beispiel 12 Flaschen mit je 1,5 L'],
      ['5.320 kcal Lebensmittel hinzufügen', 'Etwa ein Tag mehr für deinen Haushalt'],
      ['2 Basisartikel fehlen', 'Batterieradio · Pfeife'],
    ],
    defaults:
      'Voreinstellungen: 3 L Wasser pro Person und 1 L pro Hund und Tag, 2.000 kcal pro Erwachsenem und 1.400 pro Kind. Jeden Wert kannst du ändern. Artikel ohne Volumen- oder Energiewert werden als „nicht eingerechnet“ aufgeführt, nie geschätzt.',
  },

  rotate: {
    kicker: 'Rotation und Erinnerungen',
    title: 'Das Älteste zuerst, ohne Papierliste.',
    lead: 'Jede Charge trägt ihr eigenes Datum und ihren Ort, und ein Tipp sortiert die Liste so, dass der älteste Bestand als Nächstes dran ist. Versiegeltes Wasser folgt dem Datum auf dem Etikett; selbst abgefüllte Behälter kommen alle 6 Monate zum Erneuern an die Reihe. Erinnerungen werden auf dem Gerät geplant und brauchen kein Netz.',
    ladderTitle: 'Drei Erinnerungen, dann eine klare Markierung',
    ladder: [
      { badge: '90 Tage', title: 'Zeit, Ersatz zu planen', cls: 'b90' },
      { badge: '30 Tage', title: 'Diesen Monat verbrauchen oder tauschen', cls: 'b30' },
      { badge: '7 Tage', title: 'Diese Woche verbrauchen', cls: 'b7' },
      { badge: 'Abgelaufen', title: 'Klar markiert, nie versteckt', cls: 'bx' },
    ],
    notifApp: 'MyPrepstock',
    notifTime: '09:00',
    notifTitle: '2 Artikel für diese Woche',
    notifBody: 'H-Milch 1,5 % 1 L und Butterkekse 200 g laufen innerhalb von 7 Tagen ab.',
  },

  privacy: {
    kicker: 'Offline, privat, deins',
    title: 'Das Inventar bleibt auf diesem Gerät.',
    lead: 'Ein Inventar deiner Vorräte gehört nicht in einen Cloud-Dienst. MyPrepstock hat kein Konto und keinen Server: Die ganze Liste liegt auf deinem Gerät und funktioniert ganz ohne Verbindung.',
    cards: [
      { title: 'Funktioniert, wenn das Netz ausfällt', body: 'Inventar, Übersicht, Barcode-Scan, die Liste der ablaufenden Artikel und Erinnerungen laufen alle auf dem Gerät. Kein Empfang nötig, weder am Ernstfalltag noch sonst.' },
      { title: 'Kein Konto, kein Server', body: 'Keine Anmeldung, keine E-Mail-Adresse, kein Passwort, kein Sync-Server. Das Inventar erreicht uns nie, also haben wir keine Liste, die wir herausgeben könnten.' },
      { title: 'Kein Tracking', body: 'Keine Analyse, keine Werbe-SDKs, keine Absturzberichte, die nach Hause telefonieren. Dasselbe gilt für diese Website.' },
    ],
    ledgerTitle: 'Was dein Gerät verlässt',
    ledgerOn: 'Eine Anfrage, für einen Barcode, den dieses Telefon noch nicht kennt (wiederholt erst nach Monaten). Die Nummer und die Sprache der App gehen an Open Food Facts, mit deiner IP-Adresse und den üblichen technischen Daten einer Internetanfrage. Das Inventar nicht.',
    ledgerOff: 'Gar nichts.',
    rows: [
      ['Dein Inventar und die Mengen', 'Bleibt auf dem Gerät'],
      ['Lagerorte', 'Bleibt auf dem Gerät'],
      ['Haushaltsgröße und Ziele', 'Bleibt auf dem Gerät'],
      ['Exportdateien und das gedruckte Blatt', 'Von dir erstellt, nur dorthin gesendet, wohin du sie sendest'],
      ['Automatische Sicherungskopie', 'Im privaten Speicher der App. Auf dem iPhone ist sie Teil deines eigenen Geräte-Backups, falls du eines nutzt'],
    ],
    lookupRow: 'Barcode-Nummer',
    lookupOn: 'An Open Food Facts gesendet, mit Sprache, Name und Version der App, deiner IP-Adresse und den üblichen technischen Daten einer Internetanfrage, um den Produktnamen zu finden',
    lookupOff: 'Nicht gesendet. Benenne Produkte von Hand',
    switchLabel: 'Produktsuche',
    switchHint: 'Derselbe Schalter ist in den Einstellungen der App.',
    more: 'Datenschutzerklärung lesen',
  },

  open: {
    kicker: 'Open Source',
    title: 'Open Source zur Veröffentlichung. Kein Google nötig.',
    lead: 'Du solltest eine Datenschutzzusage nicht auf Treu und Glauben hinnehmen müssen. MyPrepstock wird bei der Veröffentlichung unter der GPL-3.0-Lizenz veröffentlicht, sodass jeder den Code lesen, bauen und prüfen kann, was er tut. Das Repository ist noch nicht öffentlich.',
    points: [
      { title: 'GPL-3.0', body: 'Der Quellcode wird unter der GPL-3.0 veröffentlicht und bleibt frei. Eine zusätzliche Erlaubnis gestattet die Verteilung über App-Stores.' },
      { title: 'Android ohne Google', body: 'Der Android-Build braucht keine Play-Dienste, kein Firebase und keinen Google-Push. Er ist dafür gebaut, auf Systemen wie GrapheneOS, CalyxOS und LineageOS zu laufen.' },
      { title: 'Zapstore', body: 'Android-Versionen werden signiert und über Nostr per Zapstore verteilt.' },
      { title: 'Kostenlos nutzbar', body: 'Keine Werbung, kein Abo, kein Konto.' },
    ],
    platformsTitle: 'Wo es laufen wird',
    platforms: [
      { name: 'iPhone', where: 'App Store', status: 'Bald verfügbar' },
      { name: 'Android', where: 'Zapstore', status: 'Bald verfügbar' },
      { name: 'Web', where: 'Installierbare Web-App', status: 'Bald verfügbar' },
    ],
    cta: 'Den Code auf GitHub lesen',
  },

  extras: {
    kicker: 'Für einen echten Lagerraum gebaut',
    title: 'Ein Inventar auf Papier und eine Exportdatei.',
    items: [
      { title: 'Ein Inventar auf Papier', body: 'Drucke das gesamte Inventar als saubere PDF-Seite für die Tür des Lagerraums oder den Notfallrucksack. Es funktioniert, wenn kein Gerät mehr läuft.' },
      { title: 'Export in deine eigenen Dateien', body: 'Speichere alles in einer Datei, die du kontrollierst: USB-Stick, verschlüsseltes Laufwerk, wo immer du vertraust. Importiere sie auf einem anderen Gerät.' },
    ],
  },

  faq: {
    kicker: 'Fragen',
    title: 'Gut zu wissen',
    items: [
      {
        q: 'Wann kann ich sie bekommen?',
        a: 'MyPrepstock ist noch in Entwicklung und nicht veröffentlicht. Sie kommt in den App Store für das iPhone und zu Zapstore für Android, dazu eine installierbare Web-App. Diese Seite sagt, wann es so weit ist.',
      },
      {
        q: 'Was wird sie kosten?',
        a: 'Nichts für die Nutzung. Keine Werbung, kein Abo und kein Konto. Der Code wird bei der Veröffentlichung als Open Source veröffentlicht.',
      },
      {
        q: 'Funktioniert sie ganz ohne Internet?',
        a: 'Ja. Inventar ansehen und bearbeiten, Barcodes scannen, die Übersicht, die Liste der ablaufenden Artikel und Erinnerungen funktionieren offline. Nur das Nachschlagen des Namens für einen Barcode, den du noch nie gescannt hast, braucht eine Verbindung, und du kannst den Namen stattdessen eintippen.',
      },
      {
        q: 'Welche Daten verlassen mein Telefon?',
        a: 'Der Barcode eines Produkts, das dieses Telefon noch nicht kennt, wird mit Sprache, Name und Version der App, deiner IP-Adresse und den üblichen technischen Daten einer Internetanfrage an Open Food Facts gesendet. Du kannst das ausschalten und den Namen eintippen. Inventar, Mengen und Lagerorte sind nicht Teil dieser Anfrage. Auf dem iPhone kann dein eigenes Geräte-Backup die Daten der App trotzdem enthalten, wenn du das Backup eingeschaltet hast.',
      },
      {
        q: 'Gibt es Cloud-Sync oder -Backup?',
        a: 'Es gibt keinen Sync und keinen Server von uns. Die App legt eine automatische Sicherungskopie in ihrem eigenen privaten Speicher ab. Auf dem iPhone ist diese Kopie in deinem eigenen Geräte-Backup (iCloud oder Computer) enthalten, wenn du eines eingeschaltet hast; auf Android wandert sie nur per direkter Geräte-zu-Geräte-Übertragung auf ein neues Telefon, nie in Google Drive oder ein anderes Cloud-Backup. Für ein tragbares Backup unter deiner Kontrolle exportierst du eine Datei. Ein druckbares Papierinventar gibt es als letzte Rettung.',
      },
      {
        q: 'Kann ich ein 30-Tage- oder 90-Tage-Ziel festlegen?',
        a: 'Ja. Das Ziel ist eine Anzahl von Tagen, die du wählst, und die Übersicht zeigt dir, wie weit dein Vorrat dafür reicht, mit den aufgelisteten Lücken.',
      },
      {
        q: 'Wie werden die „Tage, die es reicht“ berechnet?',
        a: 'Aus deinem Haushalt. Der Wasserbedarf pro Tag ist Personen × Liter pro Person, plus Haustiere. Lebensmittel werden in Kilokalorien pro Erwachsenem und pro Kind gezählt. Dein Vorrat reicht so lange wie der niedrigere der beiden Werte, und die App nennt, was zuerst ausgeht. Artikel ohne Volumen- oder Energiewert werden als „nicht eingerechnet“ aufgeführt, statt geschätzt zu werden.',
      },
      {
        q: 'Kann sie auch Dinge erfassen, die keine Lebensmittel sind?',
        a: 'Ja: Brennstoff, Batterien, Medikamente, Erste Hilfe, Tierbedarf und alles andere, was du lagerst, jeweils mit Menge, Ort, Notizen und einem optionalen Datum. Nur Wasser und Lebensmittel zählen für die Tage, die es reicht; der Rest fließt in die Basis-Checkliste und die Erinnerungen ein.',
      },
      {
        q: 'Läuft sie auf GrapheneOS oder anderen Telefonen ohne Google?',
        a: 'Das ist eine Entwurfsanforderung. Der Android-Build nutzt keine Google Play-Dienste, und Erinnerungen sind lokale Benachrichtigungen statt Google-Push.',
      },
    ],
  },

  final: {
    title: 'Dein Vorrat, gezählt und im Datum.',
    lead: 'Bald im App Store und bei Zapstore.',
    cta: 'Auf GitHub folgen',
    cta2: 'Fragen? Zum Support',
  },

  footer: {
    tagline: 'Deine Notvorräte, gezählt, rotiert und bereit. Offline.',
    project: 'Projekt',
    help: 'Hilfe',
    legal: 'Rechtliches',
    github: 'GitHub',
    issues: 'Problem melden',
    support: 'Support',
    contact: 'Kontakt',
    privacy: 'Datenschutzerklärung',
    licence: 'Lizenz (GPL-3.0)',
    off: `Produktnamen stammen von <a href="${OFF}" rel="noopener">Open Food Facts</a>, verfügbar unter der <a href="https://opendatacommons.org/licenses/odbl/1-0/" rel="noopener">Open Database License</a>.`,
    free: 'MyPrepstock ist kostenlos, und sein Code wird bei der Veröffentlichung unter der GPL-3.0 veröffentlicht. Es gibt keine Werbung und kein Tracking, weder in der App noch auf dieser Website.',
    marks: 'App Store ist eine Dienstleistungsmarke von Apple Inc. MyPrepstock ist ein unabhängiges Projekt.',
    copyright: 'MyPrepstock-Mitwirkende. Code wird unter der GPL-3.0 veröffentlicht.',
  },

  legal: {
    updated: 'Zuletzt aktualisiert',
    updatedDate: '27. November 2026',
    draft: 'Entwurf: Diese Erklärung muss vor dem Start vom Projektinhaber geprüft werden.',
    back: 'Zurück zur Startseite',
  },

  privacyPage: {
    metaTitle: 'Datenschutzerklärung · MyPrepstock',
    metaDescription:
      'MyPrepstock speichert dein Inventar nur auf deinem Gerät. Kein Konto, keine Analyse, keine Cookies. Die einzige optionale Netzwerkanfrage ist eine Barcode-Suche bei Open Food Facts.',
    title: 'Datenschutzerklärung',
    intro:
      'MyPrepstock ist so gebaut, dass wir deine Daten nicht halten. Diese Seite erklärt in einfachen Worten, was die App und diese Website tun.',
    summaryTitle: 'Kurz gesagt',
    summary: [
      'Die App speichert dein Inventar auf deinem Gerät. Es gibt kein Konto und keinen Server von uns.',
      'In der App und auf dieser Website gibt es keine Analyse, keine Werbung und keine Tracker.',
      'Die einzige Suche, die die App stellt, sendet eine Barcode-Nummer, Sprache, Name und Version der App und die üblichen technischen Daten einer Internetanfrage an Open Food Facts, und du kannst sie ausschalten.',
      'Diese Website setzt keine Cookies.',
    ],
    sections: [
      {
        h: 'Wer verantwortlich ist',
        p: [
          'MyPrepstock ist ein unabhängiges Projekt, und sein Code wird bei der Veröffentlichung als Open Source veröffentlicht. Bei Fragen zum Datenschutz schreibe an <a href="mailto:hello@myprepstock.com">hello@myprepstock.com</a>.',
        ],
      },
      {
        h: 'Die App',
        p: [
          '<strong>Deine Daten bleiben auf deinem Gerät.</strong> Artikel, Mengen, Lagerorte, Ablaufdaten, Haushaltsgröße, Ziele und Einstellungen werden im lokalen Speicher der App auf deinem Telefon oder in deinem Browser gespeichert. Wir erhalten sie nicht und können sie nicht sehen.',
          '<strong>Kein Konto.</strong> Die App fragt nie nach einem Namen, einer E-Mail-Adresse oder einem Passwort.',
          '<strong>Keine Analyse.</strong> Die App enthält keinen Analyse-, Werbe- oder Tracking-Code und keine SDKs von Dritten, die Daten vom Gerät senden.',
          '<strong>Benachrichtigungen sind lokal.</strong> Erinnerungen an Ablaufdaten und Vorratschecks werden von der App auf deinem Gerät geplant. Sie laufen nicht über einen Push-Server.',
          '<strong>Kamera.</strong> Die Kamera wird nur zum Lesen von Barcodes und, wenn du es möchtest, von Energie und Gewicht auf einem Etikett verwendet. Bilder werden auf dem Gerät verarbeitet und weder gespeichert noch gesendet.',
          '<strong>Sicherungskopie und Geräte-Backups.</strong> Die App legt eine automatische Sicherungskopie deines Inventars in ihrem privaten Speicher ab. Auf dem iPhone ist diese Kopie in deinem eigenen iPhone-Backup (iCloud oder Computer) enthalten, wenn du eines aktiviert hast; dieses Backup gehört dir und wird von Apple unter deinem Apple-Konto verwaltet, nicht von uns. Auf Android wird die Kopie nur per direkter Geräte-zu-Geräte-Übertragung auf ein neues Telefon mitgenommen. Sie wird nie an Google Drive oder ein anderes Cloud-Backup gesendet.',
          '<strong>Exportdateien.</strong> Wenn du dein Inventar exportierst oder das Inventarblatt druckst, wird die Datei auf deinem Gerät erstellt und geht nur dorthin, wohin du sie über das Teilen-Menü sendest.',
        ],
      },
      {
        h: 'Barcode-Suche (optional)',
        p: [
          `Abgesehen vom Laden der eigenen Dateien der Web-App (siehe „Die Web-App“ unten) ist das die einzige Netzwerkanfrage, die die App stellt. Wenn du einen Barcode scannst, den die App noch nicht kennt, fragt sie <a href="${OFF}" rel="noopener">Open Food Facts</a> nach dem Namen des Produkts. Diese Anfrage enthält die Barcode-Nummer, Sprache, Name und Version der App und die Liste der gewünschten Produktangaben (in den Telefon-Apps stehen Name und Version in einer Kennung, die auch eine allgemeine Kontaktadresse nennt). Wie bei jeder Internetanfrage erreichen deine IP-Adresse und die üblichen technischen Daten deren Server; in der Web-App gehören dazu die Kennung deines Browsers und deine bevorzugten Sprachen. Sie enthält nichts über deinen Haushalt oder dein Inventar.`,
          'Ergebnisse werden auf deinem Gerät gespeichert, daher wird dasselbe Produkt monatelang nicht erneut gesucht: Ein Barcode, den Open Food Facts nicht kannte, wird nach 30 Tagen erneut versucht, und ein bekanntes Produkt wird aktualisiert, wenn seine gespeicherten Angaben 180 Tage alt sind.',
          'Du kannst die Produktsuche in den Einstellungen der App ausschalten. Das Scannen funktioniert weiterhin, und neue Produkte benennst du von Hand.',
          '<strong>Die Web-App.</strong> Wenn du MyPrepstock im Browser nutzt, werden ihre Dateien von app.myprepstock.com geladen, das bei Vercel Inc. gehostet wird. Wie jeder Webhoster erhält Vercel die technischen Daten dieser Anfragen, etwa deine IP-Adresse, den Browsertyp und die Uhrzeit, und speichert Serverprotokolle für Sicherheit und Zuverlässigkeit. Dein Inventar ist nie darin enthalten. Sonst laden die Telefon-Apps nichts von Vercel. Die einzige Ausnahme sind die Lesedaten für „Etikett lesen“: Auf Android, und auf einem iPhone für eine Etikettsprache, die sein eingebauter Leser nicht kennt, werden sie beim ersten Lesen eines Etiketts einmal von app.myprepstock.com heruntergeladen. Dieser Download ist eine einfache Dateianfrage und sendet nichts über dich oder deinen Vorrat.',
          'Open Food Facts ist ein unabhängiges, gemeinnütziges Projekt. Der Umgang mit Anfragen ist in seiner <a href="https://world.openfoodfacts.org/privacy" rel="noopener">Datenschutzerklärung</a> beschrieben.',
        ],
      },
      {
        h: 'App-Stores',
        p: [
          'Wenn du die App aus dem Apple App Store oder von Zapstore installierst, verarbeitet der Store deinen Download nach seiner eigenen Datenschutzerklärung. Optionale Trinkgelder auf iOS werden über Apples In-App-Kauf abgewickelt; Apple übernimmt die Zahlung, und wir erhalten keine Zahlungsdaten.',
        ],
      },
      {
        h: 'Diese Website',
        p: [
          '<strong>Keine Cookies, keine Analyse.</strong> myprepstock.com setzt keine Cookies, nutzt keine Analyse und lädt nichts von Dritten. Schriften und Skripte werden von dieser Website ausgeliefert.',
          '<strong>Deine Designwahl.</strong> Wenn du den Hell/Dunkel-Schalter nutzt, wird deine Wahl im lokalen Speicher deines Browsers gemerkt. Sie verlässt nie deinen Browser.',
          '<strong>Hosting.</strong> Die Website wird von Vercel Inc. gehostet. Wie jeder Webhoster verarbeitet Vercel technische Daten, die zum Ausliefern der Seiten nötig sind, etwa deine IP-Adresse, den Browsertyp und den Zeitpunkt der Anfrage, und führt Server-Logs für Sicherheit und Zuverlässigkeit. Siehe <a href="https://vercel.com/legal/privacy-policy" rel="noopener">die Datenschutzerklärung von Vercel</a>.',
          '<strong>Links.</strong> Links zu Open Food Facts, zum Lizenztext und zu den App-Stores führen dich zu Websites mit eigenen Richtlinien.',
        ],
      },
      {
        h: 'E-Mail',
        p: [
          'Wenn du uns schreibst, verwenden wir deine Adresse und deine Nachricht nur, um zu antworten, und bewahren die Unterhaltung nur so lange auf, wie es nötig ist.',
        ],
      },
      {
        h: 'Deine Rechte',
        p: [
          'Nach der DSGVO hast du das Recht, auf personenbezogene Daten zuzugreifen, sie zu berichtigen oder zu löschen, ihre Verarbeitung einzuschränken oder ihr zu widersprechen und dich bei deiner Datenschutzbehörde zu beschweren (in Portugal bei der CNPD). Weil dein Inventar dein Gerät nie verlässt, hast du es direkt unter Kontrolle: Das Löschen der App oder ihrer Daten entfernt alles. Für Daten, die Vercel oder Open Food Facts hält, kannst du sie oder uns unter der obigen Adresse kontaktieren.',
        ],
      },
      {
        h: 'Änderungen',
        p: [
          'Wenn die App künftig eine optionale Sync- oder Backup-Funktion erhält, wird sie freiwillig sein, und diese Erklärung wird vor der Auslieferung aktualisiert. Der Verlauf dieser Seite wird öffentlich im Repository des Projekts einsehbar sein, sobald der Code veröffentlicht ist.',
        ],
      },
    ],
  },

  supportPage: {
    metaTitle: 'Support · MyPrepstock',
    metaDescription: 'Hilfe zu MyPrepstock: häufige Fragen und wie du das Projekt erreichst.',
    title: 'Support',
    intro: 'MyPrepstock ist ein kleines unabhängiges Projekt. Hier erfährst du, wie du Antworten findest und wie du uns erreichst.',
    contactTitle: 'Kontakt aufnehmen',
    issuesTitle: 'Einen Fehler melden oder eine Idee vorschlagen',
    issuesBody: 'GitHub Issues sind der schnellste Weg. Bitte schreibe, ob du ein iPhone, Android oder das Web nutzt, welche Version der App du hast und was du getan hast, bevor das Problem auftrat.',
    issuesCta: 'GitHub Issues öffnen',
    emailTitle: 'E-Mail',
    emailBody: 'Lieber per E-Mail, oder hast du eine Datenschutzfrage? Schreib uns. Antworten können ein paar Tage dauern.',
    faqTitle: 'Häufige Fragen',
    faq: [
      {
        q: 'Ist die App schon verfügbar?',
        a: 'Noch nicht. Sie kommt in den App Store und zu Zapstore, mit einer installierbaren Web-App. Diese Website sagt, wann es so weit ist.',
      },
      {
        q: 'Ein Barcode wurde nicht erkannt. Was jetzt?',
        a: 'Nicht jedes Produkt ist in Open Food Facts, und die Suche braucht beim ersten Mal eine Verbindung. Gib den Namen von Hand ein; die App merkt ihn sich für das nächste Mal. Du kannst das Produkt auch zu Open Food Facts hinzufügen, um anderen zu helfen.',
      },
      {
        q: 'Ich bekomme keine Erinnerungen.',
        a: 'Prüfe, ob Benachrichtigungen für MyPrepstock in den Einstellungen deines Telefons erlaubt sind und ob Erinnerungen in der App unter Einstellungen → Erinnerungen eingeschaltet sind. Erinnerungen werden auf dem Gerät geplant und brauchen keine Verbindung.',
      },
      {
        q: 'Wie ziehe ich auf ein neues Telefon um?',
        a: 'Nutze Einstellungen → Export, um eine Datei zu speichern, übertrage sie auf das neue Telefon und nutze dann Import. Es gibt kein Konto und keine Kopie auf einem Server, also bewahre einen Export an einem sicheren Ort auf.',
      },
      {
        q: 'Ich habe mein Telefon verloren. Könnt ihr mein Inventar wiederherstellen?',
        a: 'Nein. Wir haben deine Daten nie, also können wir sie nicht wiederherstellen. Wenn du ein iPhone-Backup hattest, bringt dessen Wiederherstellung auf einem neuen iPhone die Daten der App zurück. Andernfalls ist eine Exportdatei dein Backup.',
      },
      {
        q: 'Wie kann ich helfen?',
        a: 'Schreib uns vorerst Ideen, Korrekturen oder Probleme, die dir auffallen. Sobald der Code veröffentlicht ist, kannst du auf GitHub Probleme melden, beim Übersetzen helfen und mitarbeiten.',
      },
    ],
  },

  notFound: {
    title: 'Seite nicht gefunden',
    body: 'Diese Seite steht nicht im Regal.',
    cta: 'Zurück zur Startseite',
  },

  github: GITHUB,
};

export default de;
