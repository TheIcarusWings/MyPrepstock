<!-- SPDX-License-Identifier: GPL-3.0-only -->
# MyPrepstock: French glossary (fr)

Standard French as used in France; also fine in Belgium, Switzerland and Canada. Register: **vous**. Tone: calm, practical, never alarmist.
Source of truth for the strings: `app/src/i18n/locales/fr/*.json` (T32). Reference translations: `en` (source), `pt-PT`.

## Typography rules used in the files

- A **narrow no-break space (U+202F)** before `;` `:` `!` `?`, and inside guillemets: `« texte »`.
- **No-break space (U+00A0)** between a number and its unit (`5 L`, `1 400 kcal`) and around `×`.
- Typographic apostrophe `’` everywhere. A straight `'` followed by `{` would start quoting in ICU, so it is never used.
- Plurals: `one` (0 and 1, as in CLDR for `fr`) and `other`. `many` is only for millions (`1 000 000 de ...`), not needed here.
- Capitalisation: sentence case; no capital after a colon.

## Decision: expiry dates (DLC vs DDM)

The app has **one** expiry concept for water, food, medicine, batteries and fuel. French law distinguishes, for food only:

- **DLC** (date limite de consommation, "à consommer jusqu’au"): a safety date for perishable food. Do not eat it after.
- **DDM** (date de durabilité minimale, formerly DLUO, "à consommer de préférence avant"): a quality date. Food is usually still safe after.

Prepared households mostly hold DDM food (rice, pasta, tins, water), where "périmé" overstates the risk, but also DLC items and medicines.
The app must not decide which one a product has, nor tell people to eat or discard anything. So:

1. The UI uses the neutral **"péremption"** (noun) and **"expire / périme le …"** (verb), and **"Périmé"** for the status. Medicines in France also use "date de péremption", so it fits every category.
2. Water rule text says **"la date de l’étiquette / la date imprimée sur l’étiquette"**, which covers DLC and DDM without naming either.
3. The abbreviations DLC and DDM are **not** shown in the UI (they would force the user to classify every item and look like medical or food-safety advice). If a future help text explains the date, it should say: "DLC : à ne pas dépasser. DDM : au-delà, la qualité peut baisser, pas la sécurité."
4. The tab is "Dates limites" (short: "Dates") rather than "Péremption(s)": "Péremption" was hyphenated by the browser at 360 px, and "Échéances" was cut. "Dates limites" is neutral, short and understood by everyone.

## Glossary

| EN | FR | Notes |
|---|---|---|
| household | foyer | "votre foyer"; also "foyer" for the tab/section. Not "ménage" (administrative). |
| adult / child | adulte / enfant | |
| pet | animal (pl. animaux) | "animaux de compagnie" only if there is room; dog = chien, cat = chat. |
| water per person per day | eau par personne et par jour | Always "par personne et par jour", no abbreviations; litres as `L` with a no-break space. |
| food | alimentation (category, coverage) / nourriture (running text) | "Aliments non périssables" for the checklist item. |
| pet food | nourriture pour chiens / chats / animaux | |
| days covered | jours couverts | "3 jours couverts sur 7" (a11y). |
| cover / covered for N days | autonomie / « Autonomie de N jours » | "Autonomie en eau", "autonomie alimentaire". "Couverture" would read as insurance. |
| target (days) | objectif | "objectif de 7 jours". |
| not counted | non comptabilisé / « pas encore compté » | Used for items that lack volume, kcal or weight. Always says what to add. |
| to act on | à traiter | "8 lots à traiter". |
| expiry (noun) | péremption | See the DLC/DDM decision above. |
| expires (verb) | expire le / périme le | |
| expired | périmé | Status word, never colour alone. |
| expiring (tab, screen) | Dates limites (tab: Dates) | |
| use first | à utiliser en premier | |
| rotation | rotation | Rule: "premier entré, premier sorti"; in UI: "Prélevé d’abord sur le lot le plus ancien", sort "Le plus ancien d’abord". |
| refill (self-filled water) | renouveler / renouvellement | Means replacing old water with fresh water. "Rempli le …" for the fill date, "à renouveler avant le …" for the due date. |
| self-filled | maison (in short row labels), « rempli par vos soins » (sentences) | `(maison)` keeps rows narrow; full phrase where there is room. |
| sealed (bottled water) | scellée | "Eau en bouteille scellée". |
| batch | lot | A set with the same date and place. |
| product / item | produit / article | Product = catalogue entry; article = what you hold or an inventory line. |
| inventory | inventaire | |
| location | lieu (pl. lieux) | Chosen over "emplacement" (12 letters wrapped in Settings rows at 360 px). |
| category | catégorie | |
| essentials (checklist) | indispensables / liste des indispensables | |
| first aid kit | trousse de premiers secours | Category: "Médicaments et premiers secours". |
| medication | médicaments habituels | Checklist item; "usual medication" is a person’s regular treatment. |
| go bag | sac d’urgence | |
| car kit | kit d’urgence pour la voiture | Bag type "in the car". Not "trousse de secours auto" (first aid only) |
| at home (Dashboard scope) | À la maison | Segment label; as a filter it means "not in a bag" |
| kit review | contrôle du kit | A periodic check (quantities, dates, water, batteries). |
| reminder | rappel | "Autoriser les rappels". Local notifications = "notifications locales". |
| scan / barcode | scanner / code-barres | Verb and tab are both "Scanner". |
| torch | lampe de poche | The phone flash in the scanner: "la lampe". |
| headlamp | lampe frontale | |
| power bank | batterie externe | |
| battery / batteries | pile(s) | Disposable cells; "batterie" only for the power bank and phone battery optimisation. |
| used / replaced / donated | utilisé / remplacé / donné | Toasts: "Utilisé : 2 × Lait". |
| undo | défaire | Distinct from "Annuler" (cancel). |
| remove / delete | retirer (a pet) / supprimer (data, batch) | |
| offline | hors ligne | |
| tip (support) | pourboire | iOS tips go through In-App Purchase; "Petit / Moyen / Gros pourboire". "Don" only for the Android donation page. |
| settings | Réglages | Used on iOS and Android alike; the Android system screen is called "paramètres" in the permission texts. |
| dashboard | Accueil | |
| source (ANEPC leaflet) | source | The leaflet title stays Portuguese-sourced: "(brochure de l’ANEPC, en portugais)". |

## Not translated

MyPrepstock, Open Food Facts, Zapstore, App Store, GitHub, ANEPC, JSON, CSV, PDF, A4, ODbL, GPL-3.0, GPL-3.0-only, CC BY-SA 3.0, kcal, L, ml, g, kg.
Native language name in the picker: "Français" (set in `domain/languages.ts`, never translated).

## Release note

French is complete and parity-checked. Add `fr` to `VITE_LANGS` in the release build (`en,pt-PT,fr`) to offer it; a store build without it keeps offering en and pt-PT only.
