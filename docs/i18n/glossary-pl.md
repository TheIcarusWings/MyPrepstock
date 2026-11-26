<!-- SPDX-License-Identifier: GPL-3.0-only -->
# MyPrepstock: Polish glossary (pl)

Standard Polish. Register: **ty**, lowercase, as in most Polish consumer apps. Tone: calm, practical, never alarmist.
Strings: `app/src/i18n/locales/pl/*.json` (T32). Source: `en`.

## Rules used in the files

- **Plurals** use `one`, `few`, `many` and `other` everywhere (CLDR: 1 / 2-4, 22-24 / 0, 5-21 / fractions). `other` takes the genitive singular ("1,5 dnia"). Formatted decimals ("5,2") are written with "dni" in compact labels and "dnia" in running sentences.
- **Gender-neutral wording.** No second-person past tense (it would force masculine or feminine): "Nie udało się zapisać", "Napełniono", "Zapisano".
- **No declension of user data.** Names the user types (locations, products) stay in the nominative: "{location}" is placed after a colon or in brackets, not after a preposition that needs a case.
- **"{n}-dniowy cel"** (hyphenated compound) wherever English has "{n}-day target": correct for every number.
- A **no-break space** follows single-letter words (a, i, o, u, w, z) and sits between a number and its unit, so lines never end on them.
- Typographic quotes „…”.

## Decision: expiry dates

Polish distinguishes for food "należy spożyć do" (safety date) from "najlepiej spożyć przed" (quality date); medicines and most other goods use "termin ważności" / "data ważności". The app has one date for water, food, medicine, batteries and fuel and must not tell the user what to eat or discard. So the UI uses the neutral **"termin ważności"** ("Ważne do …", "Ważność upływa za …"), the status **"Po terminie"** and the tab **"Ważność"** (full name "Terminy ważności"). "Przeterminowane" was avoided: it overstates the risk for quality-date food and is long for badges. Water rules say "data z etykiety" (the date printed on the label), which covers both label types.

## Tab labels (max about 10 characters)

Pulpit, Zapasy, Skanuj, Ważność, Opcje. "Ustawienia" (10 characters) was broken across two lines in the iOS tab bar, so the short label is "Opcje"; the full name "Ustawienia" stays the screen title and accessible name.

## Terms

| # | English | Polish | Note |
|---|---|---|---|
| 1 | emergency supplies | zapasy awaryjne | |
| 2 | inventory (screen) | Zapasy | |
| 3 | dashboard | Pulpit | |
| 4 | scan | Skanuj | |
| 5 | expiring | Terminy ważności / Ważność (tab) | |
| 6 | settings | Ustawienia / Opcje (tab) | |
| 7 | expiry date | termin ważności | see decision |
| 8 | expires | ważne do / ważność upływa | |
| 9 | expired | po terminie | |
| 10 | no expiry | bez terminu | |
| 11 | days covered | zapas na N dni / pokryto N z M dni | |
| 12 | target | cel | "{n}-dniowy cel" |
| 13 | water per person per day | woda na osobę dziennie | |
| 14 | not counted | niewliczane | |
| 15 | short (amount) | brakuje | |
| 16 | gap | brak (braki) | |
| 17 | batch | partia | partie, partii |
| 18 | location | miejsce | |
| 19 | usual place | zwykłe miejsce | |
| 20 | refill (self-filled water) | wymiana wody | the water is replaced; "Refilled" button: "Wymieniona" |
| 21 | self-filled | napełniane samodzielnie / własna woda | "własna woda" in compact row names |
| 22 | sealed bottled water | zamknięta woda butelkowana | |
| 23 | rotation | rotacja | |
| 24 | use oldest first | najpierw najstarsze | |
| 25 | used | zużyte | |
| 26 | replaced | zastąpione | an item swapped for a new one (not a water refill) |
| 27 | donate | oddaj | |
| 28 | remind me in 7 days | przypomnij za 7 dni | |
| 29 | first-aid kit | apteczka | |
| 30 | medicine & first aid | leki i pierwsza pomoc | |
| 31 | usual medication | stale przyjmowane leki | |
| 32 | essentials checklist | lista podstawowych rzeczy | |
| 33 | kit review | przegląd zapasów | |
| 34 | household | gospodarstwo domowe | |
| 35 | adult / child | dorosły / dziecko | |
| 36 | pet / dog / cat | zwierzę / pies / kot | pet food: karma |
| 37 | go bag | plecak ewakuacyjny | |
| 37a | car kit | zestaw awaryjny do samochodu | Bag type "in the car". Not "apteczka samochodowa" (first aid only) |
| 37b | at home (Dashboard scope) | W domu | Segment label; as a filter it means "not in a bag" |
| 38 | torch | latarka | headlamp: latarka czołowa |
| 39 | power bank | powerbank | |
| 40 | non-perishable food | żywność o długim terminie ważności | |
| 41 | jerrican | kanister | |
| 42 | barcode | kod kreskowy | |
| 43 | reminder | przypomnienie | |
| 44 | backup file | kopia zapasowa | automatic: kopia bezpieczeństwa |
| 45 | tip (support) | napiwek | |
| 46 | unit | sztuka / jednostka | |
| 47 | offline | offline | |
| 48 | Portugal preset | Portugalia | ANEPC, GPL-3.0, ODbL, Open Food Facts stay untranslated |
