// Polish strings (ty). Terms follow the app's Polish glossary (docs/i18n/glossary-pl.md).
// Keep this file and en.ts in step: every key exists in both.
import type en from './en';

const GITHUB = 'https://github.com/TheIcarusWings/MyPrepstock';
const OFF = 'https://pl.openfoodfacts.org';

const pl: typeof en = {
  code: 'pl',
  htmlLang: 'pl',
  ogLocale: 'pl_PL',
  name: 'Polski',
  short: 'PL',
  sp: ' ',

  meta: {
    title: 'MyPrepstock: sprawdź, na jak długo wystarczą Twoje zapasy',
    description:
      'Darmowy spis zapasów awaryjnych: spiżarnia na długi czas, zmagazynowana woda, paliwo, leki i plecaki ewakuacyjne. Przypomnienia o rotacji i liczba dni, na które starczy zapasów. W pełni offline, bez konta, a Twój spis nigdy do nas nie trafia.',
    ogAlt: 'MyPrepstock. Zapas na 5 dni: woda skończy się najpierw.',
  },

  a11y: {
    skip: 'Przejdź do treści',
    home: 'Strona główna MyPrepstock',
    mainNav: 'Główna',
    footerNav: 'Stopka',
    theme: 'Motyw kolorystyczny',
    themeToLight: 'Przełącz na jasny motyw',
    themeToDark: 'Przełącz na ciemny motyw',
    language: 'Język',
    menu: 'Menu',
  },

  nav: {
    how: 'Jak to działa',
    readiness: 'Gotowość',
    privacy: 'Prywatność',
    open: 'Otwarty kod',
    faq: 'Pytania',
    follow: 'Obserwuj na GitHubie',
  },

  where: {
    label: 'Gdzie są zapasy',
    home: 'W domu',
    bag: 'Plecak',
    note: 'Dwa miejsca, jeden spis: to, co jest przechowywane w domu, i to, co jest spakowane w plecaku przy drzwiach.',
  },

  hero: {
    eyebrow: 'Spis zapasów dla przygotowanych',
    title: 'Sprawdź, na jak długo wystarczą Twoje zapasy.',
    lead:
      'MyPrepstock to spis zapasów: spiżarni na długi czas, zmagazynowanej wody, paliwa, leków, baterii i plecaków ewakuacyjnych. Pokazuje, co masz, gdzie to leży i kiedy to wymienić, oraz liczy, na ile dni Ci starczy. W pełni offline. Bez konta. Twój spis nigdy nie trafia do nas ani na żaden nasz serwer.',
    cta: 'Obserwuj na GitHubie',
    cta2: 'Zobacz, jak to działa',
    soon: 'Wkrótce w App Store i Zapstore.',
    free: 'Za darmo · otwarty kod · offline',
    demoTitle: 'Wypróbuj: dotknij przedmiotu',
    demoHint: 'Dotknij elementu wyposażenia i obserwuj pulpit. Każdy pokazuje, jak aplikacja go śledzi.',
    reset: 'Zacznij od nowa',
    scanned: 'Zapisano',
    announceAdded: 'Dodano: {name}, {qty}. Zapas na {days} dni.',
    announceReset: 'Regał wrócił do stanu początkowego.',
    tagEmpty: 'Dotknij przedmiotu, aby zobaczyć jego wpis',
    tagLabels: ['Ilość', 'Miejsce', 'Data', 'Liczy się jako'],
  },

  // Strings shown inside the app mockups. They follow the app's Polish copy.
  app: {
    dashboard: 'Pulpit',
    offline: 'Offline',
    household: '2 dorosłych, 1 dziecko, 1 pies · 7-dniowy cel',
    overall: 'Ogólna gotowość',
    coveredFor: 'Zapas na',
    days: 'dni',
    day: 'dzień',
    dayForms: { one: 'dzień', few: 'dni', many: 'dni', other: 'dnia' },
    ofTarget: 'z Twojego 7-dniowego celu',
    waterFirst: 'Woda skończy się najpierw. Żywności wystarczyłoby na {n} dni.',
    foodFirst: 'Żywność skończy się najpierw. Wody wystarczyłoby na {n} dni.',
    coverage: 'Zapas',
    water: 'Woda',
    food: 'Żywność',
    dogFood: 'Karma dla psa',
    dogDetail: '3 kg przy 250 g dziennie',
    essentials: 'Podstawowe rzeczy',
    essentialsDetail: 'Lista 8 pozycji',
    targetMet: 'Twój 7-dniowy cel jest osiągnięty.',
    metShort: 'cel osiągnięty',
    of: 'z',
    shortFmt: 'brakuje {amount}',
    notYet: 'Nie dodano',
    added: 'Dodano',
    tabs: ['Pulpit', 'Zapasy', 'Skanuj', 'Ważność', 'Opcje'],
    waterFormula: '3 osoby × 3 L + 1 pies × 1 L = 10 L dziennie',
    foodFormula: '2 dorosłych × 2 000 + 1 dziecko × 1 400 = 5 400 kcal dziennie',
    scan: 'Skanuj',
    cameraPreview: 'Podgląd z aparatu na żywo',
    pointAt: 'Skieruj aparat na kod kreskowy na opakowaniu',
    readAuto: 'Odczyt jest automatyczny. Nie trzeba dotykać.',
    scanOffline:
      'Skanowanie działa offline. Produkty zeskanowane wcześniej uzupełniają się z tego telefonu. Nowy można nazwać ręcznie i uzupełnić później.',
    enterManually: 'Wpisz kod kreskowy ręcznie',
    addItem: 'Dodaj pozycję',
    productChip: 'Woda mineralna 1,5 L',
    expiryQ: 'Kiedy upływa termin ważności?',
    expiryHint: 'Dotknij miesiąca. Dzień zostanie ustawiony na koniec tego miesiąca.',
    quick: [
      ['+6 mies.', 'maj 2027'],
      ['+1 rok', 'lis 2027'],
      ['+2 lata', 'lis 2028'],
    ],
    months: ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'],
    noExpiry: 'Bez terminu',
    exactDate: 'Dokładna data',
    expiryChip: 'lis 2027',
    qtyQ: 'Ile?',
    qtyHint: 'Policz to, co właśnie odkładasz.',
    bottles: 'butelek',
    changeUnit: 'Zmień jednostkę',
    qtyNote: '12 butelek = 18 L, około 1,8 dnia wody dla Twojego gospodarstwa domowego.',
    done: 'Gotowe',
    usualPlace: 'Trafia do garażu, zwykłego miejsca tego produktu.',
    expiring: 'Terminy ważności',
    expiringSub: '8 partii wymaga uwagi w ciągu 90 dni',
    byUrgency: 'Według pilności',
    oldestFirst: 'Najpierw najstarsze',
    grpExpired: 'Po terminie',
    grp7: 'W ciągu 7 dni',
    grp30: 'W ciągu 30 dni',
    grp90: 'W ciągu 90 dni',
    rows: {
      paracetamol: ['Paracetamol 500 mg', '20 tabletek · Łazienka', '24 dni temu', '31 paź 2026'],
      milk: ['Mleko UHT 2% 1 L', '2 kartony · Spiżarnia', '4 dni', '28 lis 2026'],
      biscuits: ['Herbatniki Maria 200 g', '1 opakowanie · Spiżarnia', '6 dni', '30 lis 2026'],
      jerrican: ['Kanister 10 L (własna woda)', '2 pojemniki · 20 L · Garaż', 'Wymiana za 18 dni', '12 gru 2026'],
      bars: ['Batony zbożowe', '6 batonów · Spiżarnia', '21 dni', '15 gru 2026'],
      pasta: ['Spaghetti 500 g', '2 z 5 opakowań · Spiżarnia', '37 dni', '31 gru 2026'],
      peach: ['Brzoskwinie w syropie 820 g', '1 z 3 puszek · Spiżarnia', '68 dni', '31 sty 2027'],
    },
  },
  // Items on the hero rack. Water and food add up to the dashboard: 52,5 L and 32 480 kcal.
  items: {
    water: { name: 'Woda butelkowana 1,5 L', qty: '15 butelek', short: 'Woda butelkowana', place: 'Spiżarnia', date: 'Najlepiej spożyć przed mar 2027', counts: '+22,5 L wody' },
    jerrican: { name: 'Kanister 10 L, własna woda', qty: '3 pojemniki', short: 'Kanistry', place: 'Garaż', date: 'Wymiana do 12 gru 2026', counts: '+30 L wody' },
    cans: { name: 'Konserwy', qty: '20 puszek', short: 'Konserwy', place: 'Spiżarnia', date: 'Najstarsza: sty 2027', counts: '+14 000 kcal' },
    buckets: { name: 'Ryż i fasola, szczelne wiadra', qty: '5 kg', short: 'Wiadra z żywnością', place: 'Piwnica', date: 'Najlepiej spożyć przed cze 2030', counts: '+18 480 kcal' },
    aid: { name: 'Apteczka', qty: '1 apteczka', short: 'Apteczka', place: 'Szafka w przedpokoju', date: 'Sprawdzić do lut 2027', counts: 'Podstawowa rzecz, już wliczona' },
    radio: { name: 'Radio na korbkę i latarka czołowa', qty: '1 radio, 1 latarka, 8 baterii AA', short: 'Radio i światło', place: 'Plecak ewakuacyjny', date: 'Baterie: sie 2029', counts: 'Podstawowa rzecz: radio na baterie' },
    stove: { name: 'Kuchenka turystyczna i gaz', qty: '1 kuchenka, 4 kartusze', short: 'Kuchenka i gaz', place: 'Garaż', date: 'Bez terminu', counts: 'Podstawowa rzecz, już wliczona' },
    bag: { name: 'Plecak ewakuacyjny', qty: '1 plecak, 23 pozycje', short: 'Plecak ewakuacyjny', place: 'Przedpokój', date: 'Przeglądać co 6 miesięcy', counts: 'Podstawowa rzecz: zawiera gwizdek' },
    dog: { name: 'Karma dla psa 3 kg', qty: '1 worek', short: 'Karma dla psa', place: 'Garaż', date: 'Najlepiej spożyć przed lut 2027', counts: '12 dni dla psa' },
  },

  problem: {
    kicker: 'Problem',
    title: 'Zapasy, których nie da się policzyć, to tylko domysł.',
    lead: 'Nowy karton ląduje przed starym. Rok później data i ilość to już tylko domysł.',
    points: [
      {
        title: 'Rotacja się rozluźnia',
        body: 'Pierwsze weszło, pierwsze wychodzi — dopóki nowy karton nie wyląduje przed starym. Puszki z tyłu tracą ważność, a Ty znajdujesz je wtedy, gdy już nic to nie daje.',
      },
      {
        title: 'Liczba dni, na które starczy, to zgadywanie',
        body: 'Czy to 30 dni wody dla czterech osób i psa, czy jedenaście? Pełne półki uspokajają. Tylko rachunek mówi, na jak długo starczą.',
      },
      {
        title: 'Arkusze się starzeją, aplikacje w chmurze gadają',
        body: 'Arkusz jest prawdziwy w dniu, w którym go piszesz. Aplikacja ze spisem w chmurze jest gorsza: wrzuca listę tego, co przechowujesz i gdzie, na cudzy serwer.',
      },
    ],
    rackAlt: 'Stalowy regał z wodą butelkowaną, kanistrami i plecakiem na górze; konserwami, kuchenką turystyczną, kartuszami z gazem i wiadrami z żywnością pośrodku; apteczką, radiem, latarką czołową, podkładką do pisania i workiem karmy dla psa na dole.',
  },

  how: {
    kicker: 'Jak to działa',
    title: 'Zapisanie kartonu zajmuje kilka sekund.',
    lead: 'Jedno pytanie na raz, w trakcie odkładania zapasów. Żadnych formularzy i żadnego zasięgu.',
    steps: [
      {
        n: '1',
        title: 'Zeskanuj kod kreskowy',
        body: 'Skieruj aparat na opakowanie. Nazwa produktu zostanie wyszukana za Ciebie, a wszystko, co zostało już zeskanowane, jest rozpoznawane bez połączenia.',
        note: 'Brak kodu kreskowego? Nazwij produkt ręcznie.',
      },
      {
        n: '2',
        title: 'Dotknij miesiąca ważności',
        body: 'Większość etykiet podaje tylko miesiąc i rok, więc wystarczy jedno dotknięcie. Dokładne daty są dla leków, a „Bez terminu” dla rzeczy, które się nie psują.',
        note: 'Własna woda pyta zamiast tego o datę napełnienia.',
      },
      {
        n: '3',
        title: 'Podaj ilość',
        body: 'Policz to, co odkładasz. Od razu widzisz, ile to znaczy dla Twojego gospodarstwa domowego: 12 butelek to około 1,8 dnia wody.',
        note: 'Trafia na zwykłe miejsce produktu. Zmienisz je w każdej chwili.',
      },
    ],
    stepLabel: 'Krok',
  },

  ready: {
    kicker: 'Dni, na które starczy',
    title: 'Dni, na które starczy, wobec ustalonego przez Ciebie celu.',
    lead: 'Ustaw swoje gospodarstwo domowe i cel: 72 godziny, dwa tygodnie, 30 dni, 90 dni. MyPrepstock liczy, ile wody i żywności potrzebujesz dziennie, na jak długo starczą zapasy i co skończy się najpierw.',
    coveredFor: 'Zapas na',
    days: 'dni',
    day: 'dzień',
    dayForms: { one: 'dzień', few: 'dni', many: 'dni', other: 'dnia' },
    target: 'z {n}-dniowego celu',
    calcTitle: 'Policz na własnych liczbach',
    calcHint: 'Nic, co tu wpiszesz, nie jest zapisywane ani nigdzie wysyłane.',
    adults: 'Dorośli',
    children: 'Dzieci',
    dogs: 'Psy',
    fewer: 'O jeden mniej: {label}',
    more: 'O jeden więcej: {label}',
    targetLabel: 'Cel',
    targets: [['3', '72 godz.'], ['14', '14 dni'], ['30', '30 dni'], ['90', '90 dni']],
    waterStored: 'Zmagazynowana woda',
    foodStored: 'Zmagazynowana żywność',
    water: 'Woda',
    food: 'Żywność',
    perDayFmt: '{v} dziennie',
    shortByFmt: 'brakuje {v}',
    surplus: 'cel osiągnięty',
    waterFirst: 'Woda skończy się najpierw.',
    foodFirst: 'Żywność skończy się najpierw.',
    both: 'Woda i żywność skończą się jednocześnie.',
    met: 'Cel osiągnięty.',
    tankLabel: 'Zbiornik na wodę: napełniony w {pct} % celu',
    gapsTitle: 'Wypisuje też braki',
    gaps: [
      ['Dodaj 17,5 L wody', 'Na przykład 12 butelek po 1,5 L'],
      ['Dodaj 5 320 kcal żywności', 'Około jednego dnia więcej dla Twojego gospodarstwa domowego'],
      ['Brakuje 2 rzeczy z listy', 'Radio na baterie · Gwizdek'],
    ],
    defaults:
      'Wartości domyślne: 3 L wody na osobę i 1 L na psa dziennie, 2 000 kcal na dorosłego i 1 400 na dziecko. Każdą liczbę możesz zmienić. Pozycje bez objętości lub wartości energetycznej są wypisane jako „niewliczane”, nigdy zgadywane.',
  },

  rotate: {
    kicker: 'Rotacja i przypomnienia',
    title: 'Najstarsze najpierw, bez papierowej listy.',
    lead: 'Każda partia ma własną datę i miejsce, a jedno dotknięcie sortuje listę tak, by najstarszy zapas był następny do zużycia. Woda zamknięta podlega dacie z etykiety; pojemniki napełnione samodzielnie wracają co 6 miesięcy do wymiany wody. Przypomnienia są planowane na urządzeniu, więc nie potrzebują sieci.',
    ladderTitle: 'Trzy przypomnienia, potem wyraźne oznaczenie',
    ladder: [
      { badge: '90 dni', title: 'Czas zaplanować zamiennik', cls: 'b90' },
      { badge: '30 dni', title: 'Zużyj lub wymień w tym miesiącu', cls: 'b30' },
      { badge: '7 dni', title: 'Zużyj w tym tygodniu', cls: 'b7' },
      { badge: 'Po terminie', title: 'Wyraźnie oznaczone, nigdy ukryte', cls: 'bx' },
    ],
    notifApp: 'MyPrepstock',
    notifTime: '09:00',
    notifTitle: '2 pozycje do zużycia w tym tygodniu',
    notifBody: 'Mleko UHT 2% 1 L i herbatniki Maria 200 g tracą ważność w ciągu 7 dni.',
  },

  privacy: {
    kicker: 'Offline, prywatnie, Twoje',
    title: 'Spis zostaje na tym urządzeniu.',
    lead: 'Spisu Twoich zapasów nie powinno się oddawać usłudze w chmurze. MyPrepstock nie ma konta ani serwera: cała lista żyje na Twoim urządzeniu i działa bez żadnego połączenia.',
    cards: [
      { title: 'Działa bez prądu i sieci', body: 'Spis, pulpit, skanowanie kodów kreskowych, lista terminów ważności i przypomnienia działają na urządzeniu. Zasięg nie jest potrzebny — ani w dniu próby, ani w żaden inny.' },
      { title: 'Bez konta, bez serwera', body: 'Bez rejestracji, adresu e-mail, hasła i serwera synchronizacji. Nigdy nie dostajemy spisu, więc nie mamy żadnej listy do wydania.' },
      { title: 'Bez śledzenia', body: 'Bez analityki, reklamowych SDK i raportów o awariach, które „dzwonią do domu”. To samo dotyczy tej strony.' },
    ],
    ledgerTitle: 'Co opuszcza Twoje urządzenie',
    ledgerOn: 'Jedno zapytanie, o kod kreskowy, którego ten telefon jeszcze nie widział (ponawiane dopiero po miesiącach). Numer i język aplikacji trafiają do Open Food Facts, razem z Twoim adresem IP i zwykłymi danymi technicznymi zapytania internetowego. Spis nie.',
    ledgerOff: 'Absolutnie nic.',
    rows: [
      ['Twój spis i ilości', 'Zostaje na urządzeniu'],
      ['Miejsca przechowywania', 'Zostaje na urządzeniu'],
      ['Wielkość gospodarstwa domowego i cele', 'Zostaje na urządzeniu'],
      ['Pliki eksportu i wydrukowana kartka', 'Tworzone przez Ciebie, wysyłane tylko tam, gdzie je wyślesz'],
      ['Automatyczna kopia bezpieczeństwa', 'W prywatnej pamięci aplikacji. Na iPhonie jest częścią Twojej własnej kopii zapasowej urządzenia, jeśli z niej korzystasz'],
    ],
    lookupRow: 'Numer kodu kreskowego',
    lookupOn: 'Wysyłany do Open Food Facts z językiem, nazwą i wersją aplikacji, Twoim adresem IP i zwykłymi danymi technicznymi zapytania internetowego, aby znaleźć nazwę produktu',
    lookupOff: 'Nie wysyłany. Nazywaj produkty ręcznie',
    switchLabel: 'Wyszukiwanie produktów',
    switchHint: 'Ten sam przełącznik jest w ustawieniach aplikacji.',
    more: 'Przeczytaj politykę prywatności',
  },

  open: {
    kicker: 'Otwarty kod',
    title: 'Otwarty kod w dniu premiery. Bez Google.',
    lead: 'Deklaracji o prywatności nie powinno się przyjmować na słowo. MyPrepstock zostanie opublikowany na licencji GPL-3.0 w dniu premiery, więc każdy będzie mógł przeczytać kod, zbudować go i sprawdzić, co robi. Repozytorium nie jest jeszcze publiczne.',
    points: [
      { title: 'GPL-3.0', body: 'Kod źródłowy zostanie opublikowany na licencji GPL-3.0 i pozostanie wolny. Dodatkowe zezwolenie pozwala na dystrybucję w sklepach z aplikacjami.' },
      { title: 'Android bez Google', body: 'Wersja na Androida nie potrzebuje Usług Play, Firebase ani powiadomień push od Google. Jest zbudowana tak, by działać na systemach takich jak GrapheneOS, CalyxOS i LineageOS.' },
      { title: 'Zapstore', body: 'Wydania na Androida są podpisywane i dystrybuowane przez Nostr w Zapstore.' },
      { title: 'Za darmo', body: 'Bez reklam, bez subskrypcji, bez konta.' },
    ],
    platformsTitle: 'Gdzie będzie działać',
    platforms: [
      { name: 'iPhone', where: 'App Store', status: 'Wkrótce' },
      { name: 'Android', where: 'Zapstore', status: 'Wkrótce' },
      { name: 'Web', where: 'Aplikacja webowa do zainstalowania', status: 'Wkrótce' },
    ],
    cta: 'Przeczytaj kod na GitHubie',
  },

  extras: {
    kicker: 'Zbudowane dla prawdziwej spiżarni',
    title: 'Papierowy spis i plik eksportu.',
    items: [
      { title: 'Papierowy spis', body: 'Wydrukuj cały spis jako czystą kartkę PDF na drzwi spiżarni lub do plecaka ewakuacyjnego. Działa, gdy żadne urządzenie nie działa.' },
      { title: 'Eksport do własnych plików', body: 'Zapisz wszystko do pliku, który kontrolujesz: pendrive, zaszyfrowany dysk, gdziekolwiek ufasz. Zaimportuj go na innym urządzeniu.' },
    ],
  },

  faq: {
    kicker: 'Pytania',
    title: 'Warto wiedzieć',
    items: [
      {
        q: 'Kiedy aplikacja będzie dostępna?',
        a: 'MyPrepstock jest wciąż w budowie i nie została wydana. Trafi do App Store na iPhone’a i do Zapstore na Androida, wraz z aplikacją webową do zainstalowania. Ta strona poda, kiedy będzie dostępna.',
      },
      {
        q: 'Ile będzie kosztować?',
        a: 'Korzystanie jest bezpłatne. Bez reklam, subskrypcji i konta. Kod zostanie opublikowany jako otwarte oprogramowanie w dniu premiery.',
      },
      {
        q: 'Czy działa zupełnie bez internetu?',
        a: 'Tak. Przeglądanie i edycja spisu, skanowanie kodów kreskowych, pulpit, lista terminów ważności i przypomnienia działają offline. Tylko wyszukanie nazwy dla kodu kreskowego, który nie był jeszcze skanowany, wymaga połączenia, a zamiast tego można wpisać nazwę.',
      },
      {
        q: 'Jakie dane opuszczają mój telefon?',
        a: 'Kod kreskowy produktu, którego ten telefon jeszcze nie widział, wysyłany do Open Food Facts z językiem, nazwą i wersją aplikacji, Twoim adresem IP i zwykłymi danymi technicznymi zapytania internetowego. Możesz to wyłączyć i wpisać nazwę. Spis, ilości i miejsca nie są częścią tego zapytania. Na iPhonie Twoja własna kopia zapasowa urządzenia może nadal zawierać dane aplikacji, jeśli masz włączoną kopię.',
      },
      {
        q: 'Czy jest synchronizacja lub kopia w chmurze?',
        a: 'Nie ma synchronizacji ani naszego serwera. Aplikacja trzyma automatyczną kopię bezpieczeństwa we własnej prywatnej pamięci. Na iPhonie ta kopia jest zawarta w Twojej własnej kopii zapasowej urządzenia (iCloud lub komputer), jeśli ją masz włączoną; na Androidzie przenosi się tylko przez bezpośredni transfer z urządzenia na urządzenie na nowy telefon, nigdy do Google Drive ani żadnej kopii w chmurze. Aby mieć przenośną kopię pod własną kontrolą, wyeksportuj plik. Papierowy spis do wydruku to ostatnia deska ratunku.',
      },
      {
        q: 'Czy mogę ustawić cel na 30 lub 90 dni?',
        a: 'Tak. Cel to liczba dni, którą wybierasz, a pulpit pokazuje Twój zapas wobec niego, z wypisanymi brakami.',
      },
      {
        q: 'Jak liczone są „dni, na które starczy”?',
        a: 'Na podstawie Twojego gospodarstwa domowego. Dzienne zapotrzebowanie na wodę to osoby × litry na osobę, plus zwierzęta. Żywność liczona jest w kilokaloriach na dorosłego i na dziecko. Twój zapas to niższa z dwóch wartości, a aplikacja podaje, co skończy się najpierw. Pozycje bez objętości lub wartości energetycznej są wypisane jako „niewliczane”, a nie zgadywane.',
      },
      {
        q: 'Czy może śledzić rzeczy, które nie są jedzeniem?',
        a: 'Tak: paliwo, baterie, leki, pierwszą pomoc, artykuły dla zwierząt i wszystko inne, co przechowujesz, każde z ilością, miejscem, notatkami i opcjonalną datą. Tylko woda i żywność liczą się do dni, na które starczy; reszta zasila listę podstawowych rzeczy i przypomnienia.',
      },
      {
        q: 'Czy działa na GrapheneOS i innych telefonach bez Google?',
        a: 'To wymóg projektowy. Wersja na Androida nie używa Usług Google Play, a przypomnienia to powiadomienia lokalne, a nie push od Google.',
      },
    ],
  },

  final: {
    title: 'Twoje zapasy, policzone i na bieżąco.',
    lead: 'Wkrótce w App Store i Zapstore.',
    cta: 'Obserwuj na GitHubie',
    cta2: 'Pytania? Zobacz pomoc',
  },

  footer: {
    tagline: 'Twoje zapasy awaryjne: policzone, rotowane i gotowe. Offline.',
    project: 'Projekt',
    help: 'Pomoc',
    legal: 'Informacje prawne',
    github: 'GitHub',
    issues: 'Zgłoś problem',
    support: 'Pomoc',
    contact: 'Kontakt',
    privacy: 'Polityka prywatności',
    licence: 'Licencja (GPL-3.0)',
    off: `Nazwy produktów pochodzą z <a href="${OFF}" rel="noopener">Open Food Facts</a>, dostępnego na <a href="https://opendatacommons.org/licenses/odbl/1-0/" rel="noopener">Open Database License</a>.`,
    free: 'MyPrepstock jest darmowa, a jej kod zostanie opublikowany na licencji GPL-3.0 w dniu premiery. Nie ma reklam ani śledzenia, ani w aplikacji, ani na tej stronie.',
    marks: 'App Store jest znakiem usługowym Apple Inc. MyPrepstock to niezależny projekt.',
    copyright: 'Współtwórcy MyPrepstock. Kod zostanie wydany na licencji GPL-3.0.',
  },

  legal: {
    updated: 'Ostatnia aktualizacja',
    updatedDate: '27 listopada 2026',
    draft: 'Wersja robocza: ta polityka musi zostać sprawdzona przez właściciela projektu przed premierą.',
    back: 'Wróć do strony głównej',
  },

  privacyPage: {
    metaTitle: 'Polityka prywatności · MyPrepstock',
    metaDescription:
      'MyPrepstock przechowuje Twój spis tylko na Twoim urządzeniu. Bez konta, analityki i plików cookie. Jedyne opcjonalne zapytanie sieciowe to wyszukanie kodu kreskowego w Open Food Facts.',
    title: 'Polityka prywatności',
    intro:
      'MyPrepstock jest zbudowana tak, żebyśmy nie przechowywali Twoich danych. Ta strona wyjaśnia prostym językiem, co robią aplikacja i ta strona internetowa.',
    summaryTitle: 'W skrócie',
    summary: [
      'Aplikacja przechowuje Twój spis na Twoim urządzeniu. Nie ma konta ani naszego serwera.',
      'W aplikacji ani na tej stronie nie ma analityki, reklam ani trackerów.',
      'Jedyne wyszukiwanie, jakie wykonuje aplikacja, wysyła do Open Food Facts numer kodu kreskowego, język, nazwę i wersję aplikacji oraz zwykłe dane techniczne zapytania internetowego, i możesz je wyłączyć.',
      'Ta strona nie ustawia plików cookie.',
    ],
    sections: [
      {
        h: 'Kto odpowiada',
        p: [
          'MyPrepstock to niezależny projekt, a jego kod zostanie opublikowany jako otwarte oprogramowanie w dniu premiery. W sprawie prywatności pisz na <a href="mailto:hello@myprepstock.com">hello@myprepstock.com</a>.',
        ],
      },
      {
        h: 'Aplikacja',
        p: [
          '<strong>Twoje dane zostają na Twoim urządzeniu.</strong> Pozycje, ilości, miejsca, terminy ważności, wielkość gospodarstwa domowego, cele i ustawienia są zapisywane w lokalnej pamięci aplikacji na Twoim telefonie lub w przeglądarce. Nie otrzymujemy ich i nie możemy ich zobaczyć.',
          '<strong>Bez konta.</strong> Aplikacja nigdy nie prosi o imię, adres e-mail ani hasło.',
          '<strong>Bez analityki.</strong> Aplikacja nie zawiera kodu analitycznego, reklamowego ani śledzącego ani zewnętrznych SDK, które wysyłałyby dane z urządzenia.',
          '<strong>Powiadomienia są lokalne.</strong> Przypomnienia o terminach ważności i przeglądzie zapasów są planowane przez aplikację na Twoim urządzeniu. Nie przechodzą przez serwer push.',
          '<strong>Aparat.</strong> Aparat służy wyłącznie do odczytu kodów kreskowych oraz, gdy o to poprosisz, energii i wagi z etykiety. Obrazy są przetwarzane na urządzeniu i nie są zapisywane ani wysyłane.',
          '<strong>Kopia bezpieczeństwa i kopie zapasowe urządzenia.</strong> Aplikacja trzyma automatyczną kopię bezpieczeństwa Twojego spisu w swojej prywatnej pamięci. Na iPhonie ta kopia jest zawarta w Twojej własnej kopii zapasowej iPhone’a (iCloud lub komputer), jeśli masz ją włączoną; ta kopia należy do Ciebie i jest obsługiwana przez Apple w ramach Twojego konta Apple, a nie przez nas. Na Androidzie kopia jest przenoszona tylko przez bezpośredni transfer z urządzenia na urządzenie na nowy telefon. Nigdy nie jest wysyłana do Google Drive ani do żadnej innej kopii w chmurze.',
          '<strong>Pliki eksportu.</strong> Gdy eksportujesz spis lub drukujesz kartkę ze spisem, plik jest tworzony na Twoim urządzeniu i trafia tylko tam, gdzie go wyślesz przez menu udostępniania.',
        ],
      },
      {
        h: 'Wyszukiwanie kodu kreskowego (opcjonalne)',
        p: [
          `Poza wczytywaniem własnych plików aplikacji webowej (zobacz „Aplikacja webowa” poniżej) to jedyne zapytanie sieciowe, jakie wykonuje aplikacja. Gdy zeskanujesz kod kreskowy, którego aplikacja jeszcze nie widziała, pyta <a href="${OFF}" rel="noopener">Open Food Facts</a> o nazwę produktu. To zapytanie zawiera numer kodu kreskowego, język, nazwę i wersję aplikacji oraz listę żądanych danych produktu (w aplikacjach na telefon nazwa i wersja są w identyfikatorze, który podaje też ogólny adres kontaktowy). Jak każde zapytanie internetowe, Twój adres IP i zwykłe dane techniczne docierają do ich serwerów; w aplikacji webowej obejmują one identyfikator Twojej przeglądarki i preferowane języki. Nie zawiera niczego o Twoim gospodarstwie domowym ani Twoim spisie.`,
          'Wyniki są zapisywane na Twoim urządzeniu, więc ten sam produkt nie jest wyszukiwany ponownie przez miesiące: kod kreskowy, którego Open Food Facts nie znał, jest sprawdzany znowu po 30 dniach, a znany produkt jest odświeżany, gdy zapisane dane mają 180 dni.',
          'Możesz wyłączyć wyszukiwanie produktów w ustawieniach aplikacji. Skanowanie nadal działa, a nowe produkty nazywasz ręcznie.',
          '<strong>Aplikacja webowa.</strong> Jeśli używasz MyPrepstock w przeglądarce, jej pliki są wczytywane z app.myprepstock.com, hostowanej przez Vercel Inc. Jak każdy dostawca hostingu, Vercel otrzymuje dane techniczne tych zapytań, takie jak Twój adres IP, typ przeglądarki i godzina, oraz przechowuje logi serwera ze względów bezpieczeństwa i niezawodności. Twojego spisu nigdy w nich nie ma. Poza tym aplikacje na telefon nie wczytują niczego z Vercel. Jedynym wyjątkiem są dane do „Odczytaj etykietę”: na Androidzie, a na iPhonie dla języka etykiety, którego nie zna wbudowany czytnik, pobierają się raz z app.myprepstock.com przy pierwszym odczycie etykiety. To pobranie jest zwykłym żądaniem plików i nie wysyła nic o Tobie ani o Twoich zapasach.',
          'Open Food Facts to niezależny projekt non-profit. Sposób, w jaki obsługuje zapytania, opisuje jego <a href="https://world.openfoodfacts.org/privacy" rel="noopener">polityka prywatności</a>.',
        ],
      },
      {
        h: 'Sklepy z aplikacjami',
        p: [
          'Jeśli instalujesz aplikację z Apple App Store lub Zapstore, sklep przetwarza Twoje pobranie zgodnie ze swoją polityką prywatności. Opcjonalne napiwki na iOS są obsługiwane przez zakupy w aplikacji Apple; Apple obsługuje płatność, a my nie otrzymujemy żadnych danych płatniczych.',
        ],
      },
      {
        h: 'Ta strona internetowa',
        p: [
          '<strong>Bez plików cookie, bez analityki.</strong> myprepstock.com nie ustawia plików cookie, nie używa analityki i nie ładuje niczego od osób trzecich. Czcionki i skrypty są serwowane z tej strony.',
          '<strong>Twój wybór motywu.</strong> Jeśli używasz przełącznika jasny/ciemny, Twój wybór jest zapamiętywany w lokalnej pamięci przeglądarki. Nigdy nie opuszcza Twojej przeglądarki.',
          '<strong>Hosting.</strong> Stronę hostuje Vercel Inc. Jak każdy hosting, Vercel przetwarza dane techniczne potrzebne do dostarczenia stron, takie jak Twój adres IP, typ przeglądarki i czas zapytania, oraz przechowuje logi serwera ze względów bezpieczeństwa i niezawodności. Zobacz <a href="https://vercel.com/legal/privacy-policy" rel="noopener">politykę prywatności Vercel</a>.',
          '<strong>Linki.</strong> Linki do Open Food Facts, tekstu licencji i sklepów z aplikacjami prowadzą do stron z własnymi politykami.',
        ],
      },
      {
        h: 'E-mail',
        p: [
          'Jeśli do nas napiszesz, użyjemy Twojego adresu i wiadomości tylko do odpowiedzi i zachowamy korespondencję tylko tak długo, jak to potrzebne.',
        ],
      },
      {
        h: 'Twoje prawa',
        p: [
          'Na mocy RODO masz prawo dostępu do danych osobowych, ich sprostowania lub usunięcia, ograniczenia ich przetwarzania lub sprzeciwu wobec niego oraz wniesienia skargi do organu ochrony danych (w Portugalii jest to CNPD). Ponieważ Twój spis nigdy nie opuszcza Twojego urządzenia, kontrolujesz go bezpośrednio: usunięcie aplikacji lub jej danych usuwa wszystko. W sprawie danych przechowywanych przez Vercel lub Open Food Facts możesz skontaktować się z nimi lub z nami pod powyższym adresem.',
        ],
      },
      {
        h: 'Zmiany',
        p: [
          'Jeśli aplikacja w przyszłości zyska opcjonalną funkcję synchronizacji lub kopii zapasowej, będzie ona dobrowolna, a ta polityka zostanie zaktualizowana przed jej wydaniem. Historia tej strony będzie publiczna w repozytorium projektu po opublikowaniu kodu.',
        ],
      },
    ],
  },

  supportPage: {
    metaTitle: 'Pomoc · MyPrepstock',
    metaDescription: 'Pomoc z MyPrepstock: najczęstsze pytania i jak skontaktować się z projektem.',
    title: 'Pomoc',
    intro: 'MyPrepstock to mały niezależny projekt. Oto jak znaleźć odpowiedzi i jak się z nami skontaktować.',
    contactTitle: 'Skontaktuj się z nami',
    issuesTitle: 'Zgłoś błąd lub zaproponuj pomysł',
    issuesBody: 'Zgłoszenia na GitHubie to najszybsza droga. Napisz, czy używasz iPhone’a, Androida czy wersji webowej, jaką wersję aplikacji masz i co działo się przed pojawieniem się problemu.',
    issuesCta: 'Otwórz zgłoszenia na GitHubie',
    emailTitle: 'E-mail',
    emailBody: 'Wolisz e-mail albo masz pytanie o prywatność? Napisz do nas. Odpowiedź może zająć kilka dni.',
    faqTitle: 'Najczęstsze pytania',
    faq: [
      {
        q: 'Czy aplikacja jest już dostępna?',
        a: 'Jeszcze nie. Trafi do App Store i Zapstore, wraz z aplikacją webową do zainstalowania. Ta strona poda, kiedy będzie dostępna.',
      },
      {
        q: 'Kod kreskowy nie został rozpoznany. Co robić?',
        a: 'Nie każdy produkt jest w Open Food Facts, a wyszukiwanie wymaga połączenia za pierwszym razem. Wpisz nazwę ręcznie; aplikacja zapamięta ją na następny raz. Możesz też dodać produkt do Open Food Facts, by pomóc innym.',
      },
      {
        q: 'Nie dostaję przypomnień.',
        a: 'Sprawdź, czy powiadomienia dla MyPrepstock są dozwolone w ustawieniach telefonu oraz czy przypomnienia są włączone w aplikacji w Ustawienia → Przypomnienia. Przypomnienia są planowane na urządzeniu i nie potrzebują połączenia.',
      },
      {
        q: 'Jak przenieść się na nowy telefon?',
        a: 'Użyj Ustawienia → Eksportuj, aby zapisać plik, przenieś go na nowy telefon, a następnie użyj Importuj. Nie ma konta ani kopii na serwerze, więc trzymaj eksport w bezpiecznym miejscu.',
      },
      {
        q: 'Telefon przepadł. Czy możecie przywrócić mój spis?',
        a: 'Nie. Nigdy nie mamy Twoich danych, więc nie możemy ich przywrócić. Jeśli istniała kopia zapasowa iPhone’a, jej przywrócenie na nowym iPhonie przywraca dane aplikacji. W przeciwnym razie Twoją kopią zapasową jest plik eksportu.',
      },
      {
        q: 'Jak mogę pomóc?',
        a: 'Na razie napisz do nas z pomysłami, poprawkami lub problemami, które zauważysz. Gdy kod zostanie opublikowany, będzie można zgłaszać problemy, pomagać w tłumaczeniu i współtworzyć projekt na GitHubie.',
      },
    ],
  },

  notFound: {
    title: 'Nie znaleziono strony',
    body: 'Tej strony nie ma na regale.',
    cta: 'Wróć do strony głównej',
  },

  github: GITHUB,
};

export default pl;
