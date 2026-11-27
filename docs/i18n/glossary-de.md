# German glossary (de)

Source of truth for T32. Standard German orthography (ß where standard, so DE/AT work; Swiss readers
accept it). Address: **du**, lowercase, imperative for instructions ("Tippe auf …").
Tone: calm, practical, never alarmist.

## Decisions

- **du, not Sie.** Modern German consumer apps (Apple's own apps, Bring!, Tagesschau, DB Navigator,
  Wetter apps) use du; the audience (households, preppers, a community and open-source project) expects it.
  "Sie" would suit an official BBK-style leaflet, but would read stiff on tap-sized buttons.
- **Ablaufdatum / "läuft ab" is the app-wide term, "MHD" appears only where the user reads a label.**
  The app tracks water, food, medicine, batteries and fuel with one date field. MHD
  (mindestens haltbar bis) is legally food-only and is a quality date, not a safety limit. Verbrauchsdatum
  ("zu verbrauchen bis") is a hard safety limit for highly perishable food only; calling every item
  "Verbrauchsdatum" would imply that tinned food or batteries are unsafe the day after, and calling
  everything "MHD" would be wrong for medicine and wrongly soft. So the neutral "Ablauf" is used, and the
  add flow says "Tippe auf einen Monat (MHD)" where the date comes from a food label.
- **Refill = erneuern.** Self-filled water is not "topped up", it is replaced ("Wasser erneuern", the
  usual BBK advice). Always "erneuern/Erneuert", never "nachfüllen".
- **Batch = Charge.** Same date and place, a standard German word for a lot.
- **Tab labels** (max 10 characters): Übersicht, Vorrat, Scannen, Ablauf, Optionen.
  "Optionen" instead of "Einstell." (an abbreviation looks unfinished); the full name "Einstellungen"
  stays the screen title and accessible name.
- Numbers come from `Intl` (comma decimal, dot thousands); static texts in the files use German
  formatting in examples ("1,5 L", "1.000 L").

## Terms

| # | English | German | Note |
|---|---|---|---|
| 1 | emergency supplies | Notvorrat | Official BBK word; used in titles, not on every row |
| 2 | inventory (screen) | Vorrat | Tab "Vorrat"; shorter than "Bestand", friendlier |
| 3 | dashboard | Übersicht | |
| 4 | scan | Scannen | |
| 5 | expiring | Bald ablaufend / Ablauf (tab) | |
| 6 | settings | Einstellungen / Optionen (tab) | |
| 7 | expiry date | Ablaufdatum | See decisions; "Ablauf" in compact labels |
| 8 | best before (label) | MHD | Only in the date hint |
| 9 | expired | Abgelaufen | |
| 10 | no expiry | Ohne Ablauf | |
| 11 | days covered | reicht für X Tage / X von Y Tagen abgedeckt | "Reicht für 5 Tage" |
| 12 | target (days) | {n}-Tage-Ziel | Hyphenated compound |
| 13 | water per person per day | Wasser pro Person und Tag | |
| 14 | not counted | nicht eingerechnet | Everywhere the app excludes an item from cover |
| 15 | short (amount) | fehlen | "2 L fehlen" |
| 16 | gap | Lücke | |
| 17 | batch | Charge | |
| 18 | location | Lagerort | "Ort" in running text |
| 19 | usual place | Üblicher Ort | |
| 20 | refill (self-filled water) | erneuern | Not "nachfüllen" |
| 21 | self-filled | selbst abgefüllt / selbst befüllt | abgefüllt for the act and date, befüllt for the container |
| 22 | sealed bottled water | versiegeltes Flaschenwasser | |
| 23 | rotation | Rotation | |
| 24 | use oldest first | Älteste zuerst | Also "Zuerst aus der ältesten Charge" |
| 25 | used | Verbraucht | Stock event |
| 26 | replaced | Ersetzt | |
| 27 | donate | Spenden | |
| 28 | remind me in 7 days | In 7 Tagen erinnern | |
| 29 | first-aid kit | Erste-Hilfe-Set | Not "Verbandkasten" (that is the DIN car kit) |
| 30 | medicine & first aid | Medizin & Erste Hilfe | |
| 31 | usual medication | Regelmäßige Medikamente | |
| 32 | essentials (checklist) | Basis-Checkliste / Basisartikel | |
| 33 | kit review | Vorratscheck | Reminder and screen |
| 34 | household | Haushalt | |
| 35 | adult / child | Erwachsener / Kind | |
| 36 | pet / dog / cat | Haustier / Hund / Katze | pet food: Tierfutter |
| 37 | go bag | Notfallrucksack | |
| 37a | car kit | Notfallset fürs Auto | Bag type "in the car". Not "Verbandkasten" or "Autoapotheke" (the legally required car first-aid kit) |
| 37b | at home (Dashboard scope) | Zu Hause | Segment label; as a filter it means "not in a bag" |
| 38 | torch | Taschenlampe | headlamp: Stirnlampe |
| 39 | power bank | Powerbank | |
| 40 | tinned food | Konserven | |
| 41 | non-perishable food | Haltbare Lebensmittel | |
| 42 | jerrican | Kanister | |
| 43 | barcode | Barcode | |
| 44 | reminder | Erinnerung | |
| 45 | backup file / safety copy | Sicherungsdatei / Sicherungskopie | |
| 46 | offline | Offline | |
| 47 | tip (support) | Trinkgeld | |
| 48 | unit | Einheit / Stück | Unit "unit" is "Stück" |

## Not translated

MyPrepstock, Open Food Facts, ODbL, GPL-3.0, GitHub, ANEPC, App Store, iOS, Android, CC BY-SA 3.0,
JSON, CSV, PDF, kcal.
