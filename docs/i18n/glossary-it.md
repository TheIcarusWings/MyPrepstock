<!-- SPDX-License-Identifier: GPL-3.0-only -->
# Italian glossary (it)

Task T32. Standard Italian, addressing the user as "tu". Tone: calm, practical, never alarmist.
Keep these terms consistent across `app/src/i18n/locales/it/*.json`. Apostrophes are typographic (’) so
they never clash with ICU escaping.

## Deliberate choices

**"Expiry" is `scadenza` / `scade`, not the label formulas.** Italian food labels carry two legally
different formulas: *"da consumarsi entro"* (use by: perishable food, a real safety limit) and
*"da consumarsi preferibilmente entro il"* / *"TMC, termine minimo di conservazione"* (best before: quality
only, the usual wording on water, tinned food, rice and pasta). The app tracks one date per batch and
does not know which formula the pack prints, so it uses the neutral `scadenza`, which every Italian
reader understands as "the date on the pack", and says "la data riportata sull’etichetta" where it
explains that sealed water follows the label. It never writes "da consumarsi entro", which would
claim a hard safety limit the app cannot verify, and never "preferibilmente", which would soften it for
medicines and perishables. Notifications say "scade" (calm and exact) rather than "sta per scadere".

**"Refill" is `ricambio` / `ricambiare`.** In this app a refill is replacing stored self-filled water with
fresh water (rotation), not topping up. `Ricambio` says that; `rabbocco` or `ricarica` would not.
Buttons use the participle `Ricambiato`.

**"Days covered" is `giorni di copertura`** (headline: "Copertura per N giorni"). `Autonomia` was
considered but suggests a battery or vehicle. `Obiettivo` is the target ("obiettivo di N giorni").

**"Not counted" is `non conteggiato`** (never "escluso", which sounds like a decision the user made).

**Undo is `Ripristina`**, because Italian `Annulla` is already Cancel; the two never share a screen
with the same word. Error text follows ("Impossibile ripristinare").

**Gender-neutral phrasing.** Quantities and item names mix genders, so the text avoids participles that
must agree with them: "Usato: 2 × {name}", "Si esaurisce per prima:" becomes "{count, plural, one {Si
esaurisce per prima:} other {Si esauriscono per prime:}} {names}", "Sigillato: {unit}".

**Plurals.** Italian has `one` and `other` (and `many` only for millions, which copies `other`). Messages
use `one` and `other`; `0` takes the `other` form ("0 giorni"), as in CLDR.

## Terms

| # | English | Italian | Note |
|---|---|---|---|
| 1 | inventory | inventario | tab and screen title |
| 2 | dashboard | panoramica | tab "Panoramica" |
| 3 | scan | scansiona | verb as tab label; "scansione" for the noun |
| 4 | expiring | in scadenza | tab short: "Scadenze" |
| 5 | settings | impostazioni | tab short: "Opzioni" (about 7 characters) |
| 6 | expiry / expires | scadenza / scade (il) | see deliberate choices |
| 7 | expired | scaduto | |
| 8 | best before | da consumarsi preferibilmente entro il | not used in the UI; the label formula for water, tins, dry goods |
| 9 | use by | da consumarsi entro | not used in the UI; perishables |
| 10 | water per person per day | acqua per persona al giorno | the planning unit; litres, not bottles |
| 11 | days covered | giorni di copertura | |
| 12 | cover / coverage | copertura | |
| 13 | target | obiettivo | "obiettivo di 7 giorni" |
| 14 | not counted | non conteggiato | not yet in the days of cover (no volume, kcal or weight) |
| 15 | refill (self-filled water) | ricambio / ricambiare | replace with fresh water |
| 16 | self-filled | riempito da te | |
| 17 | rotation | rotazione | water and food are rotated |
| 18 | use oldest first | usa prima il più vecchio | the rotation rule; "Si parte dal lotto più vecchio" in the helper |
| 19 | batch | lotto | same product, date and place |
| 20 | product | prodotto | |
| 21 | item | articolo | |
| 22 | location | posizione | where a batch is kept (Dispensa, Garage) |
| 23 | pantry | dispensa | |
| 24 | go bag | zaino di emergenza | Protezione Civile wording |
| 24a | car kit | kit di emergenza per l’auto | Bag type "in the car". Not "cassetta di pronto soccorso" (first aid only) |
| 24b | at home (Dashboard scope) | A casa | Segment label; as a filter it means "not in a bag" |
| 25 | first aid | primo soccorso | "Kit di primo soccorso" |
| 26 | medication | farmaci | "Farmaci abituali"; category "Farmaci e primo soccorso" |
| 27 | essentials checklist | lista degli elementi essenziali | |
| 28 | kit | kit | |
| 29 | kit review | revisione del kit | periodic check |
| 30 | reminder | promemoria | |
| 31 | notification | notifica | |
| 32 | household | famiglia | "La tua famiglia" |
| 33 | adult / child | adulto / bambino | |
| 34 | pet | animale (domestico) | |
| 35 | pet food | cibo per animali | cani, gatti |
| 36 | barcode | codice a barre | |
| 37 | batteries | pile | household usage ("pile di scorta"), not "batterie" |
| 38 | torch | torcia | |
| 39 | jerrican | tanica | |
| 40 | used / replaced / donated | usato / sostituito / donato | quick actions, masculine default |
| 41 | donate | dona | |
| 42 | snooze (remind in 7 days) | ricordamelo tra 7 giorni | |
| 43 | backup | backup | file name stays English-looking; "copia di sicurezza" for the automatic one |
| 44 | safety copy | copia di sicurezza | the automatic backup |
| 45 | import / export | importa / esporta | |
| 46 | offline | offline | |
| 47 | tip (support) | mancia | iOS In-App Purchase tiers |
| 48 | Civil Protection | Protezione Civile | not used in the strings; ANEPC stays untranslated |
| 49 | earthquake | terremoto | in the ANEPC leaflet title |
| 50 | Open Food Facts, ODbL, GPL-3.0, ANEPC, MyPrepstock | unchanged | brand and licence names |
