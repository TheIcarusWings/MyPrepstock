# Label check, label reading, and batches with several dates (design, pending approval)

Status: **approved by the owner on 26 Nov 2026** (§14). Built on the `label-check` branch: the check
step and card, rules R1–R13, label corrections (schema version 3), sources on the item screen, "Not
checked yet" with its Inventory filter, and batches with several dates (§3, §5, §6). Reading the label
with the camera (§4) is built on the `label-ocr` branch (27 Nov 2026, ADR-0009 "Implementation"):
the entry point sits in the card's slot, and §4.6 follows the owner decisions of §14 (no bundled
data: a download on first use on Android and the web; Apple Vision on iPhone).

Canvas: https://claude.ai/artifact/Uu8PcFz7djYTs8wFDxzErQ, rows
"Add flow: check and read the label (pending approval)" (artboards 47 to 58) and
"Batches and dates (pending approval)" (artboards 59 to 64).

This spec extends `docs/architecture.md`. Section numbers written "§" refer to that file.
Where the two disagree after approval, the architecture file is updated to match this one.

## 1. Why

Owner feedback from testing on a phone, 26 Nov 2026:

1. "When scanning bar code sometimes the info is not correct like calories and size and weight.
   So we need a way to confirm that better during the add item flow. Also we should have a way
   to scan the product details with the camera to get that info easier."
2. "The same barcode item might have different expire dates so there is no way of controlling that."

What the app does today (checked in the running build and in `app/src`):

- The "found" sheet shows the name, brand, category and barcode. It shows **no size and no kcal**.
  The numbers from Open Food Facts (`volumeMl`, `massG`, `kcalPer100`) are copied into the product
  silently (§8.9) and first become visible on the dashboard total and the item screen.
- "Add details" on Saved asks for "Energy of one unit (kcal)", while labels print energy per 100 g.
  Copying the per 100 g figure into that field undercounts a 400 g tin by four times.
- Nothing records where a number came from. The reported product (barcode `5601312109990`:
  490 g, 59 kcal per 100 g, 289 kcal each) has **no Open Food Facts entry** (API v2 and v3 both
  answer "product not found"), so its numbers were typed on the phone or came from a record that
  has since been removed. The app cannot say which.
- One add is one expiry date. "Use" always takes the oldest batch. A batch can be edited
  (quantity, date, place) and merges silently when it collides with another batch.

## 2. Principles

1. **Progressive disclosure stays.** One new step, shown only when it can change a readiness
   figure, and only the first time. The quickest path gains one tap ("Looks right").
2. **Every readiness number names its source**: Open Food Facts, typed on this phone, or read from
   the label.
3. **Flags are calm and never block.** A flag says what looks off in one sentence and offers a
   one-tap fix. The user can always keep the value.
4. **Everything is on the device.** No photo, text or correction is sent anywhere. No account.
   Works offline. The privacy answer stays "Data Not Collected".
5. **No Google dependency.** No ML Kit. The reading engine is Apple Vision on iOS and a bundled
   on-device engine on Android and the web (researched separately; see §13 Q1).

## 3. Design 1: the "Check the label" step

### 3.1 When it is shown

New add-flow step `chk`. Position in `order(kind)` (§9.2):

| Kind | Steps |
|---|---|
| `known` | `found → [chk] → exp → qty → saved` |
| `foundNew` | `found → [cat] → [chk] → exp → qty → loc → saved` |
| `offline`, `online` | `nf → name → cat → [chk] → exp → qty → loc → saved` |
| `manual` | `name → cat → [chk] → exp → qty → loc → saved` |
| `water` | unchanged (the container size is already asked on `name`) |

`chk` is in the order only when **both** hold:

- the category role is `food`, `water` or `petFood` (the roles that feed §8.2); and
- the product is not yet checked: `product.checkedAt = null` for `known`, always for a new product.

A `known` product with `checkedAt ≠ null` skips the step. A `known` product saved before this
feature shows it once, then never again. Changing the category on the `cat` step re-evaluates the
order, as today.

### 3.2 What it shows (artboards 47, 48, 49, 56, 57)

Question: "Does this match the pack?" (with values) or "What does the label say?" (without).

The **check card** has up to two rows and a result line:

| Row | Shown for role | Value | Stored in |
|---|---|---|---|
| Size of one | all three | `formatMass` / `formatVolume` (§5.1) | `massG` or `volumeMl` |
| Energy | `food` | "350 kcal per 100 g" (or "per 100 ml"); or "392 kcal for the whole pack" | `kcalPer100` + `kcalBasis`, or `kcalPerUnit` |
| Result | `food`: "Counts as 3,500 kcal each"; `water`: "Counts as 1.5 L each"; `petFood`: "Counts as 3 kg each" | `unitKcal(p)`, `volumeMl`, `massG` | not stored |

Each row shows its **source** under the value:

| `source` | English | When |
|---|---|---|
| `off` | "From Open Food Facts" (plus the listing text when a flag refers to it) | value copied from the scan cache |
| `user` | "Typed by you" (add flow) / "Typed on this phone" (item screen) | typed in any edit field |
| `label` | "Read from the label" | accepted from a camera reading |
| `preset` | "From the checklist" | value from a country preset |

Actions:

- **Looks right** (primary, when no flag is open): sets `checkedAt`, advances.
- **Read from label** (tonal; primary when there are no values): opens §4.
- Tap a row: inline edit (§3.3).
- **Skip for now** (only when a required value is missing): advances without `checkedAt`; the item
  saves as "not counted" exactly as today (§8.10).
- An open flag replaces "Looks right" with the flag's own buttons (§3.4).

Summary chips are unchanged. The step has no chip of its own: after it is answered the product
chip opens the `found` sheet, whose "Check details" link jumps to `chk`.

### 3.3 Inline edit (artboard 50)

Tapping a row expands it in place; the rest of the card stays visible.

- **Size:** one text field accepting `g`, `kg`, `ml`, `L` (and `cl`), using the existing
  `parseMassInput` / `parseVolumeInput`. A bare number takes the unit already shown, or `g` for
  food and `L` for water.
- **Energy:** a two-way choice, "per 100 g" (default; "per 100 ml" when the size is a volume) or
  "for the whole pack", then one numeric field. Per 100 is the default because that is what every
  EU label prints. The result line shows the sum: "98 × 400 g ÷ 100 = 392 kcal each".
- "Done" (and Return) closes the edit, sets that field's source to `user`, re-runs the rules.
- The footnote says "Use the kcal figure, not kJ."

The same component replaces the size, mass and kcal fields of "Add details" on Saved and of the
item screen (§3.6), so there is one way to enter these numbers everywhere.

### 3.4 Plausibility rules

Pure functions in a new `domain/labelCheck.ts`:

```ts
type FlagId = 'missingSize' | 'missingEnergy' | 'unitMismatch' | 'multipack' | 'twoWeights'
            | 'energyImpossible' | 'maybeKj' | 'perPackEqualsPer100' | 'perPackDisagrees'
            | 'energyEqualsSize' | 'waterHasEnergy' | 'densityOutOfClass' | 'sizeOutlier';
interface Flag { id: FlagId; field: 'size' | 'energy'; fixes: Fix[] }   // fixes[0] is the suggested one
checkLabel(input: LabelValues, ctx: { role: CategoryRole; quantityText: string | null;
                                       offTags: string[] | null; kjPer100: number | null }): Flag[]
```

Definitions used below: `size` = `massG` (g) or `volumeMl` (ml); `d` = energy density in kcal per
100 g or ml = `kcalPer100` if set, else `kcalPerUnit × 100 / size`; `computed` =
`round(kcalPer100 × size / 100)`.

Rules are evaluated in this order. At most **one flag per field** is shown (the first that
matches); the others are re-evaluated after the user answers.

| # | Id | Field | Condition (exact) | Message (en) | One-tap fixes |
|---|---|---|---|---|---|
| R1 | `missingSize` | size | role `water` and `volumeMl = null` (and `massG = null`); role `petFood` and `massG = null`; role `food`, `kcalPerUnit = null`, and `massG = volumeMl = null` | "No size yet" | Read from label · Type it |
| R2 | `unitMismatch` | size | role `water`, `volumeMl = null`, `massG ≠ null` | "Water is counted in litres. {mass} of water is {volume}." | **Use {volume}** (`volumeMl = massG`, `massG = null`) · Edit |
| R3 | `multipack` | size | `quantityText` matches `MULTI` (below) with `n ≥ 2`, and `size` is within 2% of `n × each`; **or** role `water` and `volumeMl > 3000` and `volumeMl` is within 2% of `n × e` for an `n` in 2…24 and `e` in {250, 330, 500, 750, 1000, 1500, 2000} (smallest `n` wins) | "This looks like a pack of {n}. {total} is the whole pack; each one is {each}." | **Single ones · {each} each** (size = `each`; the quantity step then offers `n` as its first pack chip) · Whole packs · {total} each |
| R4 | `twoWeights` | size | `quantityText` or the label text holds two masses `a > b` where `b ≥ 0.3 × a`, **or** matches `DRAINED` (below) | "This pack has two weights: {a} net, {b} drained. Check next to the nutrition table which one the kcal refer to." | Drained · {b} = {kcal_b} each · Net · {a} = {kcal_a} each. **No default** unless the label text ties the table to one of them ("per 100 g drained"), then that one is first |
| R5 | `sizeOutlier` | size | `food`: `massG < 5` or `massG > 25 000`, or `volumeMl < 10` or `> 25 000`; `water`: `volumeMl < 200` or `> 25 000` (after R3); `petFood`: `massG < 50` or `> 30 000` | "{size} is unusual for one {unit}. Is it right?" | Keep · Edit |
| R6 | `missingEnergy` | energy | role `food` and `unitKcal(p) = null` and size known | "No energy yet" | Read from label · Type it |
| R7 | `waterHasEnergy` | energy | role `water` and (`kcalPer100 > 1` or `kcalPerUnit > 10`) | "Water has no energy. Is this a drink that belongs under Food?" | **Remove the energy** · Move to Food |
| R8 | `maybeKj` | energy | `kjPer100 ≠ null`, `kjPer100 > 0` and `|kcalPer100 − kjPer100| ≤ 0.02 × kjPer100`; **or** a typed per-100 value `v` with `900 < v ≤ 3766` | "{v} looks like kJ. In kcal that is {round(v / 4.184)}." | **Use {kcal} kcal** · Edit |
| R9 | `energyImpossible` | energy | `d > 900` (fat is 900 kcal per 100 g; nothing is higher) and not R8 | "{kcal} kcal is more than {size} of anything can hold." | Edit · Read from label |
| R10 | `energyEqualsSize` | energy | `kcalPerUnit ≥ 100` and `kcalPerUnit = size` (g or ml); or `kcalPer100 ≥ 100` and `kcalPer100 = size` | "The energy is the same number as the weight ({n}). Was the weight copied by mistake?" | Edit · Keep |
| R11 | `perPackEqualsPer100` | energy | `kcalPerUnit ≠ null`, `kcalPer100 ≠ null`, `size ≥ 150`, and `|kcalPerUnit − kcalPer100| ≤ max(2, 0.02 × kcalPer100)` | "{kcalPerUnit} kcal is the per 100 g figure. For {size} that makes {computed} kcal." | **Use {computed} kcal each** (`kcalPerUnit = null`) · Keep {kcalPerUnit} |
| R12 | `perPackDisagrees` | energy | both set, not R11, `|kcalPerUnit − computed| > max(20, 0.15 × computed)` | "Two figures that do not agree: {kcalPerUnit} kcal for the pack, or {kcalPer100} per 100 g × {size} = {computed}." | Use {computed} · Use {kcalPerUnit}. No default |
| R13 | `densityOutOfClass` | energy | role `food`, `d` outside the range of its class (table below) | "{d} kcal per 100 g is {low or high} for {class}. Check the kcal line on the label." | Keep · Edit · Read from label |

`MULTI` = `/(\d{1,2})\s*[x×*]\s*(\d+(?:[.,]\d+)?)\s*(ml|cl|l|g|kg)\b/i` (also with the two numbers
swapped: `1,5 l x 6`). `each` is converted to ml or g.

`DRAINED` = any of, case-insensitive: `escorrido`, `drained`, `égoutté`, `egoutte`, `escurrido`,
`sgocciolato`, `abtropfgewicht`, `odsączeni`, `после слива`, `固形量`, `固形物`.

Density classes for R13. The class comes from Open Food Facts tags kept in the scan cache
(`offTags`, see §5); without tags the class is "any food".

| Class | Matched when a tag is | kcal per 100 g, plausible range |
|---|---|---|
| any food (default) | — | 10 to 900 |
| oils and fats | `en:fats`, `en:vegetable-oils` | 650 to 900 |
| dried staples | `en:pastas`, `en:rices`, `en:flours`, `en:cereals-and-potatoes` with `en:dried-products`, `en:breakfast-cereals`, `en:biscuits` | 250 to 600 |
| nuts and chocolate | `en:nuts`, `en:chocolates`, `en:nut-butters` | 400 to 750 |
| canned fish and meat | `en:canned-fishes`, `en:canned-meats` | 60 to 400 |
| canned vegetables, pulses, soups, fruit | `en:canned-vegetables`, `en:canned-legumes`, `en:soups`, `en:canned-fruits` | 10 to 200 |
| drinks (basis ml) | `kcalBasis = 'ml'` | 0 to 150 |

A product with several matching classes uses the first match in table order after the default.

Behaviour:

- A fix sets the field's source to `user` (the user made the decision) and closes the flag.
- "Keep" records the flag id in `dismissedFlags` so it is not raised again for this barcode
  unless the value changes.
- Rules run on entering `chk`, after every edit, after a label reading, and in the item screen's
  edit mode. They never run in the background and never change data by themselves.
- Flag style: the `--b30*` straw tokens of the status ladder, an info icon and the word "Check".
  Not red, not the danger colour.

Worked examples (all become unit tests):

| Input | Flag | Suggested fix | After |
|---|---|---|---|
| Water, OFF `quantity "6 x 1,5 l"`, `volumeMl 9000` | R3 | Single ones | `volumeMl 1500`; first pack chip 6 |
| Tuna, OFF `quantity "120 g (78 g)"`, 197 kcal/100 g | R4 | none | 78 g → 154 kcal; 120 g → 236 kcal |
| Beans 400 g, typed 98 "for the whole pack", label read gives 98 per 100 g | R11 | Use 392 | `kcalPerUnit null`, 392 kcal each |
| Typed 412 per 100 g with label kJ 412 | R8 | Use 98 | `kcalPer100 98` |
| Typed 1640 per 100 g | R8 | Use 392 | `kcalPer100 392` |
| Rice 1 kg with `kcalPerUnit 1000` | R10 | none | user edits |
| Water 1.5 L with `massG 1500` only | R2 | Use 1.5 L | `volumeMl 1500` |
| Rice 1 kg, 350 kcal/100 g | none | — | 3,500 kcal each |
| Owner's product: 490 g, 59 kcal/100 g, no tags | none by rule | — | shown as "Typed on this phone · Not checked yet" (§3.6) |

The last row is deliberate: without a class the numbers are possible, so no rule can call them
wrong. The fix for that case is visibility (source and "Not checked yet") plus a quick way to
re-read the label, not a guess.

### 3.5 No match, lookup off, offline (artboard 49)

For `offline`, `online`, `manual` (and `foundNew` with no usable numbers) the step opens with
empty rows. Order of actions: **Read from label** (primary), the two rows to type into,
**Skip for now**. Nothing here needs a network. When an offline barcode is later found in Open
Food Facts, the existing suggestion card (§10.2 rule 5) applies with one change: a field whose
source is `user` or `label` is **unticked by default** and labelled "you entered {value}".

### 3.6 Item screen (artboard 55)

- The "Details" section shows the same check card: Size and Energy with sources, and the result
  line with the sum. Each row is tappable for inline edit; no need to open "Edit" first.
- "Read from label" and "Looks right" sit under the card until the product is checked.
- A "Not checked yet" badge shows while `checkedAt = null`; afterwards the section footer reads
  "Checked by you on {date}".
- The inventory "To complete" filter is unchanged (`needsDetails`). "Not checked yet" does not
  add a badge to the inventory list (it would light up every existing product on upgrade).
- Edits apply at once: tiles, days and the dashboard recompute through the normal write path.

### 3.7 Remembered corrections (artboard 54)

- While a product is live, the product row itself is the memory: a rescan is `known`, the sheet
  shows the user's values and skips `chk`.
- A per-barcode **label correction** (§5.2) is written whenever a barcode product's size or
  energy gets a `user` or `label` source or is confirmed. It is used when the barcode is scanned
  and there is no live product (the product was deleted, or restored data lacks it):
  `resolveBarcode` step 3 overlays the correction on the cache entry, and the found sheet says
  "Using your correction".
- When the user's value differs from the cache value, the found sheet names both:
  "1.5 L each · You checked this on 26 Nov 2026. Open Food Facts lists 9 L, the pack of 6."
- A background refresh of the cache (§10.2 rule 4) never touches a correction.
- "Check details" on the found sheet reopens the card. In its edit mode a "Use the Open Food
  Facts values" action tombstones the correction and restores the cache values.
- Corrections are never sent to Open Food Facts or anywhere else.

## 4. Design 2: read the label with the camera

### 4.1 Entry points

- "Read from label" on the check card (add flow and item screen).
- Primary action of the check step when there is no barcode match or no barcode.
- A flag's fix list where it helps (R1, R6, R9, R13).

### 4.2 Capture (artboard 51)

- Full-bleed camera on the dark scan ground, a tall frame guide, one instruction ("Fit the
  nutrition table in the frame"), one sub-line ("Include the net weight if it is on the same
  side"), three tips (close and straight; no glare; round tin: table facing you).
- Controls: torch, shutter (a still photo, not a live stream: reading starts on the tap),
  "choose a photo" (file picker; the only path on a desktop without a camera), "Type it instead".
- Camera permission denied: the existing camera-denied state (artboard 25) with "Type it instead".
- Second photo only when needed: if the first reading finds energy but no size (or the reverse),
  the result screen offers "Photograph the net weight" for the missing row. It is never demanded.
- Reading shows a determinate spinner over the still ("Reading… on this phone"), cancellable.
  Budget: result within 3 s on a mid-range phone; after 10 s offer "Type it instead".

### 4.3 What is extracted (`services/labelReader`, pure parser in `domain/labelParse.ts`)

The engine returns lines with bounding boxes and a per-line confidence. The parser then finds:

| Value | How | Notes |
|---|---|---|
| Energy kcal per 100 | a number followed by `kcal` (also `Kcal`, `kcaI`, `ккал`, `キロカロリー`, `千卡`) on or under a line with an energy word, in the column whose header has `100 g` / `100 ml` / `100g` / `100 ml` | decimal comma accepted; `412 kJ / 98 kcal` → 98 |
| Energy kJ per 100 | a number followed by `kJ` in the same cell or row | used only for the R8 cross-check and confidence |
| Per-pack or per-portion kcal | a number with `kcal` in a column headed by a portion, pack or "tin" word | kept only as `kcalPerUnit` candidate when no per-100 column exists; a portion smaller than the pack is ignored |
| Net quantity | a number with `g`, `kg`, `ml`, `cl`, `l` next to `℮`, or next to a net-weight word, or the largest such quantity outside the table | multipack `6 x 1,5 L` handled by `MULTI` |
| Drained weight | a quantity next to a `DRAINED` word | feeds R4 |
| Basis | `100 ml` header → `'ml'`, else `'g'` | |

Word lists (energy, net weight, drained, portion) cover the ten app languages plus Dutch and
Greek, because the label is in the product's language, not the app's. Numbers and unit symbols
do most of the work and are the same everywhere. The lists live in one data file with a test per
language.

**Script and language.** Latin, Cyrillic and CJK need different recognition data on the wasm
engine. The engine starts with the script of the product's `lang` from Open Food Facts when
known, else the app language's script. The failure screen offers "The label uses another
alphabet" with a script picker (Latin, Cyrillic, Japanese, Chinese), which fetches that data if
needed (§4.6). Apple Vision detects the language itself.

### 4.4 Result (artboard 52)

- The photo (cropped to the frame) on top, with each matched number outlined and lettered
  (A, B). The same letters lead the rows below. Matching does not rely on colour.
- Each row: label, value, and one of two confidence states:
  - **Read clearly** (tick). Requires engine confidence ≥ 0.85 for the number's characters
    **and** a passing cross-check where one exists: `|kcal − kJ / 4.184| ≤ max(2, 0.03 × kcal)`
    for energy; the `℮` mark or a net-weight word next to the size.
  - **Check this** (straw badge, dashed outline on the photo) with a reason: "Faint print",
    "kJ and kcal do not agree", "Two weights found", "No per 100 g column".
  No percentages are shown.
- Tap a row to edit it inline (§3.3). The result line updates.
- **Use these** copies the values to the check card with source `label`, runs the rules (§3.4)
  and returns to the card; accepting does not skip the flags. "Retake" returns to the camera.
- A value the reading did not find leaves its row empty with "Not found · Type it" and, for the
  size, "Photograph the net weight".
- Existing values are never replaced silently: when a row already had a value, the result shows
  "was {old}" under the new one.

### 4.5 Could not read (artboard 53)

Shown when neither energy nor size was found. States that nothing changed and the photo is
deleted, lists three things that help (closer; light; one side at a time), then **Try again**,
**Type it instead**, **Skip for now**.

### 4.6 First-use download (artboard 58)

- **iOS:** none. Apple Vision is part of the system.
- **Android and web:** the wasm engine ships inside the app like the barcode `.wasm` (never from
  a CDN). Recognition data for the **Latin script is bundled** if the size budget allows
  (§13 Q2); then this screen never appears for Latin labels. Where data is not bundled (the PWA
  to protect the precache budget, and non-Latin scripts everywhere) a one-time screen states the
  size, that the file comes from the app's own site, that nothing about the user is sent, and
  that it works offline afterwards. Buttons: "Download {size} MB", "Type it instead".
  Progress replaces the button, can be cancelled, resumes if interrupted. Offline at that
  moment: "Needs internet once. Type it instead for now."
- The data is stored on the device (native: app data; web: Cache Storage), counted in the
  storage figure in Settings, and removed by "Delete all data".

### 4.7 The photo

Decision: **the photo is discarded.** It lives in memory (and at most one temporary file on
native) from the shutter tap until the result screen closes, is never written to the gallery,
never added to backups or exports, and never leaves the device. This keeps the "no product
photos" decision (§4.6 of the architecture) and the privacy copy true.

## 5. Data model changes

All fields follow §4 rules (canonical metric integers, validation on every write).

### 5.1 Product (store `products`, sync): new fields

| Field | Type | Default | Invariant |
|---|---|---|---|
| `sizeSource` | `'off' \| 'user' \| 'label' \| 'preset' \| null` | null | null ⇔ `massG = volumeMl = null` |
| `energySource` | same | null | null ⇔ `kcalPer100 = kcalPerUnit = null` |
| `massKind` | `'net' \| 'drained' \| null` | null | non-null only when `massG ≠ null`; set by R4 |
| `checkedAt` | `IsoInstant \| null` | null | set by "Looks right", a flag fix, or "Use these" followed by confirmation |
| `dismissedFlags` | `FlagId[]` | `[]` | cleared for a field when that field's value changes |

Migration (one Dexie version step, §6.2): for existing rows, `sizeSource` / `energySource` =
`'off'` when `product.source = 'off'` **and** the value equals the scan-cache value for its
barcode; otherwise `'user'` when the value is non-null; `checkedAt = null`.
`Product.source` keeps its meaning (where the **name** came from).

`kcalPerUnit` and `kcalPer100` are unchanged. `unitKcal` (§8.2) is unchanged, so every cover
figure keeps its definition.

### 5.2 LabelCorrection (new store `labelCorrections`, key `barcode`)

One row per barcode whose readiness numbers the user set or confirmed.

| Field | Type | Notes |
|---|---|---|
| `barcode` | `Barcode` | primary key |
| `volumeMl`, `massG`, `massKind` | as Product | |
| `kcalPer100`, `kcalBasis`, `kcalPerUnit` | as Product | |
| `sizeSource`, `energySource` | `'user' \| 'label'` or `'off'` when confirmed unchanged | |
| `packCount` | int \| null | `n` from R3 when "single ones" was chosen |
| `dismissedFlags` | `FlagId[]` | |
| `checkedAt` | `IsoInstant` | |
| `createdAt`, `updatedAt`, `deletedAt` | `SyncFields` conventions | tombstone on "Use the Open Food Facts values"; rows physically removed only by "Delete all data" |

- Written through the single write path (§7.2) in the same transaction as the product update, so
  it gets `updatedAt` and a change-log entry like any synced row.
- Read by `resolveBarcode` (§9.1 step 3): `cache` overlaid with a live correction → `foundNew`
  with the user's values; with no cache entry but a live correction and no product → the flow is
  `online`/`offline` as today, and `chk` opens pre-filled from the correction.
- **Included in JSON export and import** (schema version bump in
  `docs/export-format.schema.json`; import merges by `barcode`, newest `updatedAt` wins, the
  §10.5 rule). Not in the CSV. Proposed; see §13 Q4.
- **Older backups** **[Owner decision, 27 Nov 2026]**. A v1 or v2 file predates the §5.1 fields
  (`sizeSource`, `energySource`, `massKind`, `checkedAt`, `dismissedFlags`). When its newer row
  replaces a product here, those fields keep this phone's value and the other fields follow the
  rule; a kept source or net/drained kind that no longer fits the file's numbers takes the file's
  value. A v3 file is merged as before. See §10.5.3 I5.
- Never sent to Open Food Facts or any server.

### 5.3 ScanCacheEntry: new fields (device-local)

| Field | From | Use |
|---|---|---|
| `kjPer100` | `nutrition.aggregated_set` `energy` (kJ) per 100, else `nutriments['energy-kj_100g']` | R8 |
| `offTags` | `categories_tags`, at most 20 | R13 |
| `drainedMassG` | Open Food Facts drained-weight field, if the API exposes one (to be verified against staging, as T15 did for `nutrition`) | R4 |

The request's `fields` list grows accordingly; nothing else about the call changes (§10.2, §15).

### 5.4 Batches and stock events

See §6.5.

## 6. Batches and dates (canvas row 2)

### 6.1 Several dates in one add (artboards 59, 60)

- The quantity step gains a quiet link under Done: **Add another date**. The single-date path is
  unchanged: same screens, same taps.
- `AddFlowState` gains `lines: Array<{ expiry: ExpiryAnswer; quantity: number }>` (completed
  lines). The current `expiry` / `quantity` are the line being answered.
- Event `addAnotherDate` (on `qty`, valid when `quantity ≥ 1`): push the current line to `lines`;
  `expiry ← null`; `quantity ← 1`; `quantityConfirmed ← false`; `step ← 'exp'`.
- On the following `exp` step the question is "When do the others expire?"; on `qty` it is
  "How many expire in {date}?" with hint "Count only the ones with this date."
- "This add" lists every line with its quantity and the total ("6 tins · 2 dates"). Tapping a
  finished line jumps to its quantity (`jump`, returns after the answer). The current line has
  **Remove**, which drops it and returns to the previous line's quantity.
- Summary chips: one chip per finished line ("4 × Mar 2028") replaces the single expiry and
  quantity chips.
- **Split rules:**
  1. At most 6 lines per add.
  2. Two lines with the same effective date (§5.2 rule 4) are summed into one when the second is
     confirmed; the list shows one line.
  3. One location for the whole add (asked once on `loc`, or the usual place).
  4. Quantity per line ≥ 1. There is no "total first, then split" step: the total is the sum.
  5. Self-filled water uses the same mechanism with fill dates ("Add another fill date").
  6. Pack chips and the multipack chip from R3 apply to each line.
- **Saving:** one `addStock` transaction. For each line in order: `decideMerge` (§8.6) against the
  live batches including those written earlier in the same transaction, write the batch, write
  an `add` event. All events share one `groupId`. `AddResult` gains `lines: LineResult[]`
  (merge decision per line) and keeps one before/after cover line for the whole add.
- **Saved:** one row per line ("Mar 2028 · 4 tins / New batch · Pantry"; "Jun 2028 · 2 tins /
  Added to your Pantry batch (Jun 2028): 3 → 5 tins"), then the cover line. Header sub-line:
  "6 tins of {name}, in 2 batches". "Add details → exact day" lists the month-precision lines.
- `firstDatedSave` is true when any line has a due date. Reminders are planned per batch as today.

### 6.2 Choosing the batch to use (artboards 61, 62)

- Default unchanged: `planUse` (§8.5), oldest first, and the helper text names that batch.
- **Use on a batch row:** a "Use" button at the end of each batch row uses **1** unit from that
  batch, immediately.
- **Use from another batch:** a link under the Use card opens a sheet listing live batches in
  `useOrder`, the first tagged "Use first". The stepper is capped at the chosen batch's quantity.
  Choosing a batch other than the first shows the note "An older batch expires first. The
  {date} {unit} in the {location} stay in stock." The button reads "Use {n} {unit} from {date}".
- Rule: `planUse(batches, n, { batchId })` emits exactly one line `{ batchId, take: n }` with
  `1 ≤ n ≤ batch.quantity`; it never spills into another batch.
- The choice is not remembered: after the use, and on leaving the screen, the default is the
  oldest batch again.
- Events and Undo are unchanged: one `use` event, toast "Used 1 tin from the Jun 2028 batch" with
  Undo for 6 s (§4.8). History line: "Used 1 tin · From the Pantry batch (Jun 2028)", without
  "(oldest)".
- The Expiring tab's "Used" swipe already acts on the swiped batch; no change.

### 6.3 Fixing a batch after saving (artboard 63)

Today the batch row's chevron opens "Edit batch": quantity, expiry (month, exact date, no
expiry), location, Remove batch, and Refill for self-filled water. That stays. Missing and added:

- **Merge preview.** While editing, if `mergeKey` (§8.6) of the edited values equals that of
  another live batch, the sheet shows "Saving joins two batches. The {location} already has a
  {date} batch of {a} {unit}. With these {b} it becomes one batch of {a + b} {unit}. You can undo
  this straight after." and the save button reads "Save and join · {a + b} {unit}".
- **Merge is automatic on save, with Undo** (no confirmation dialog). The existing batch
  survives; the edited one is tombstoned (§8.6 rule 7). Toast: "Joined into your {location}
  batch ({date}) · Undo".
- **Undo for edits.** Every batch edit becomes undoable for 6 s: toast "Batch updated · Undo".
- The expiry row shows the previous value while it differs ("Was Jun 2028").

### 6.4 Seeing the dates (artboards 61, 64)

- **Item screen:** each batch row leads with its date ("Mar 2028", "15 Nov 2028", "No expiry",
  "Filled 24 Nov"), then "{quantity} · {location} · in {n} days". The section title counts
  distinct dates: "Batches · 3 dates" (or "Batches · 2" when all share one date). The third tile
  reads "Mar 2028 / first of 3 dates".
- **Inventory rows:** let `dates` = the number of distinct due dates among the product's
  countable live batches (no-expiry counts as one).
  - `dates ≤ 1`: unchanged ("3 units · Nov 2027").
  - `dates ≥ 2`: "{quantity} · {dates} dates · first {date}" with a stacked-pack icon before
    "{dates} dates". The status badge and the sort key remain the earliest due date.
- **Expiring tab:** unchanged. Each batch is already its own row under its own due date; the
  canvas shows two rows of one product to make that explicit.
- **Print sheet and CSV:** unchanged (already one line per batch).

### 6.5 Data changes for batches

- `StockEvent` gains nullable `previousExpiryDate` and `previousExpiryPrecision`
  (`quantityBefore` and `previousLocationId` already exist). Together these let `undo(groupId)` restore an edited or merged batch exactly.
- A merge-on-edit writes one group: an `adjust` event on the surviving batch (`+b`) and an
  `adjust` event on the edited batch (`−b`, tombstoned, with the previous date and location).
  Undo restores both and refuses if either batch changed since (§4.8).
- `planUse` gains the optional `batchId`. No schema change.
- `AddFlowState.lines` is in-memory only.

## 7. i18n

New keys, added to `en` and `pt-PT` together and then to the other eight locales through the
project's usual translation process (§14.5). ICU plurals where a count appears. Namespaces
follow §14.3. English text shown; pt-PT strings on the canvas (artboard 56) are the reference
for tone.

`add` namespace:

| Key | English |
|---|---|
| `chk.title` | Does this match the pack? |
| `chk.titleEmpty` | What does the label say? |
| `chk.hint.food` | These two numbers decide how many days this item adds. Compare them with the label. |
| `chk.hint.water` | This number decides how many days of water this item adds. |
| `chk.hint.flag` | One thing to check. |
| `chk.hint.empty.food` | Food counts toward your days once it has a size and its energy. Point the camera at the pack and both are filled in for you. |
| `chk.size` | Size of one |
| `chk.energy` | Energy |
| `chk.per100` | {kcal} kcal per 100 {basis} |
| `chk.perPack` | {kcal} kcal for the whole pack |
| `chk.notSet` | Not set |
| `chk.result.kcal` / `.volume` / `.mass` | Counts as {value} each |
| `chk.result.sum` | {per100} × {size} ÷ 100 = {kcal} kcal each |
| `chk.result.none` | Not counted in {role} cover yet |
| `chk.source.off` / `.user` / `.userDevice` / `.label` / `.preset` | From Open Food Facts / Typed by you / Typed on this phone / Read from the label / From the checklist |
| `chk.source.listedAs` | listed as “{text}” |
| `chk.looksRight` | Looks right |
| `chk.readLabel` | Read from label |
| `chk.skip` | Skip for now |
| `chk.foot` | Tap a number to correct it. Your correction stays on this phone and is used the next time you scan this barcode. |
| `chk.edit.energyLabel` | Energy, as printed on the label |
| `chk.edit.per100` / `.wholePack` | per 100 {basis} / for the whole pack |
| `chk.edit.foot` | Labels print energy per 100 g, so that is asked first. Use the kcal figure, not kJ. |
| `chk.edit.a11y` | {field}: {value}, {source}. Edit |
| `chk.flag.badge` | Check |
| `chk.flag.<id>.title`, `.body`, `.fix`, `.alt` | one set per rule in §3.4 (13 rules) |
| `found.yourCorrection` | Using your correction |
| `found.checkedOn` | You checked this on {date}. Open Food Facts lists {value}. |
| `found.checkDetails` | Check details |
| `read.title` | Read the label |
| `read.instruction` / `.sub` | Fit the nutrition table in the frame / Include the net weight if it is on the same side. |
| `read.tip.close` / `.glare` / `.round` | Close and straight / No glare / Round tin: table facing you |
| `read.shutter.a11y` / `.pick.a11y` / `.torch.a11y` | Take the photo / Choose a photo from this phone instead / Turn torch on |
| `read.typeInstead` | Type it instead |
| `read.privacy` | Read on this phone. The photo is not saved and never leaves it. |
| `read.working` | Reading… on this phone |
| `read.result.title` | Here is what was read |
| `read.result.clear` / `.clearKj` | Read clearly / Read clearly · matches {kj} kJ |
| `read.result.check` | Check this |
| `read.result.reason.faint` / `.kjMismatch` / `.twoWeights` / `.noPer100` | Faint print / kJ and kcal do not agree / Two weights found / No per 100 g column |
| `read.result.notFound` | Not found · Type it |
| `read.result.was` | was {value} |
| `read.result.use` / `.retake` / `.photoNet` | Use these / Retake / Photograph the net weight |
| `read.result.deleted` | Read on this phone. The photo is deleted when you leave this screen. |
| `read.result.photo.a11y` | Your photo of the label. {marks} |
| `read.failed.title` / `.body` | The label could not be read / No energy figure or weight was found in that photo. Nothing was changed, and the photo is already deleted. |
| `read.failed.help.*` | Move closer / Change the light / One side at a time (title and line each) |
| `read.failed.retry` / `.otherScript` | Try again / The label uses another alphabet |
| `read.download.title` / `.body` / `.size` / `.sent` / `.photos` / `.action` / `.progress` / `.offline` | see artboard 58 |
| `qty.addDate` | Add another date |
| `qty.titleFor` | How many expire in {date}? |
| `qty.hintFor` | Count only the ones with this date. |
| `qty.thisAdd` | This add |
| `qty.thisAddTotal` | {quantity} · {count, plural, one {# date} other {# dates}} |
| `qty.removeDate` / `.removeDate.a11y` | Remove / Remove the {date} date from this add |
| `qty.doneTotal` | Done · add {quantity} |
| `exp.titleOthers` | When do the others expire? |
| `chips.line` | {quantity} × {date} |
| `saved.splitHeader` | {quantity} of {name}, in {count, plural, one {# batch} other {# batches}} |
| `saved.line` | {date} · {quantity} |

`item` namespace: `details.notChecked` (Not checked yet), `details.checkedOn` (Checked by you on
{date}), `details.noOff` (Open Food Facts has no entry for barcode {barcode}, so these numbers
were entered on this phone.), `details.useOff` (Use the Open Food Facts values),
`use.fromAnother` (Use from another batch), `use.sheet.title` (Use from which batch?),
`use.sheet.hint` (The oldest is used unless you choose another.), `use.sheet.older.title` /
`.body` (An older batch expires first / The {date} {unit} in the {location} stay in stock.),
`use.sheet.action` (Use {quantity} from {date}), `use.row` / `use.row.a11y` (Use / Use 1 {unit}
from the {date} batch), `toast.usedFrom` (Used {quantity} from the {date} batch),
`toast.joined` (Joined into your {location} batch ({date})), `batches.titleDates`
(Batches · {count, plural, one {# date} other {# dates}}), `batches.rowMeta`
({quantity} · {location} · in {days}), `batches.foot` (Tap a batch to change its date, quantity
or place.), `tiles.firstOf` (first of {count} dates), `batchSheet.was` (Was {date}.),
`batchSheet.join.title` / `.body` / `.save` (Saving joins two batches / … / Save and join ·
{quantity}), `history.usedFrom` (From the {location} batch ({date})).

`inventory` namespace: `row.dates` ({count, plural, one {# date} other {# dates}}),
`row.first` (first {date}), `row.dates.a11y` ({count} dates, first {date}).

Notes for translators: "kcal", "kJ", "g", "ml", "L" are not translated; "each" must work for any
counting unit; pt-PT uses "peso líquido" / "peso escorrido" for net / drained.

## 8. Accessibility

- Every row of the check card is a real button or link with a full name:
  "Size: 9 litres, from Open Food Facts. Needs a check. Edit".
- A flag is a group labelled by its title; its fixes are buttons in reading order, the suggested
  one first. A newly raised flag is announced once through a polite live region. Focus does not
  jump.
- Flag and confidence states use icon + word + ground lightness, never hue alone. The straw
  tokens meet 4.5:1 for text in both themes.
- Photo highlights carry letters that repeat on the rows; the photo has a text alternative
  listing what was marked ("Marked A: 98 kcal. Marked B: 400 g").
- Touch targets 44 px (iOS) and 48 dp (Android), including the pencil, the batch row "Use"
  button and "Remove" on a date line.
- The camera screen is fully operable without seeing the preview: the shutter is a labelled
  button, "choose a photo" and "Type it instead" are always present, and the reading result is
  plain text. VoiceOver and TalkBack users can type the values and skip the camera entirely.
- Dynamic type and 200% text: the value and its "per 100 g" wrap onto two lines; fix buttons grow
  in height (they are `min-height`, not fixed). Covered by the existing large-text and overflow
  specs for all ten locales.
- Reduced motion: no scanning-line animation; the reading spinner is the system one.
- The result sum ("98 × 400 g ÷ 100 = 392 kcal each") is read as a sentence
  (`chk.result.sum` has an `a11y` twin without symbols).

## 9. What works offline

| Part | Offline? | Notes |
|---|---|---|
| Check step, inline edit, all rules | yes | pure functions on local data |
| Corrections, rescan with a correction | yes | local store |
| Label capture and reading on iOS | yes | system recogniser |
| Label reading on Android / web, Latin script | yes when the data is bundled; otherwise after the one-time download | §4.6 |
| Label reading, other scripts on Android / web | after a one-time download | |
| Several dates, use from a batch, edit and merge, undo | yes | no network involved |
| Open Food Facts lookup | no (unchanged) | fails gracefully; the check step opens empty |

New network call, only if recognition data is not bundled: `GET` of static data files from the
app's own site (§15.1 gains a row; CSP `connect-src` unchanged if same origin as the PWA,
otherwise one host is added). It carries no user data, no identifiers, no cookies. The privacy
policy sentence (§15.3) gains: "Reading a label with the camera happens on your device. The
photo is not stored or sent."

## 10. Tests to add

Unit (`vitest`):

- `domain/labelCheck.test.ts`: one case per rule at, just inside and just outside each threshold
  (R1 to R13), the evaluation order, "one flag per field", dismissed flags, and every row of the
  worked-examples table in §3.4. The owner's product (490 g, 59 kcal/100 g, no tags) must raise
  no flag.
- `MULTI` and `DRAINED` matchers: `6 x 1,5 l`, `6×1.5L`, `1,5 l x 6`, `4 x 125 g`, `120 g (78 g)`,
  "peso escorrido 240 g", and near misses (`2x` in a name, `100 g` alone).
- `domain/labelParse.test.ts`: recorded engine outputs (text lines with boxes) for at least two
  real labels per app language plus a tin with net and drained weight, a drink (per 100 ml), a
  label with only a per-portion column, kJ before kcal and kcal before kJ, decimal commas, a
  rotated table. Asserts values, basis, and the confidence state.
- `mapProduct.test.ts`: `kjPer100`, `offTags`, `drainedMassG` from the existing fixtures plus a
  new multipack water fixture.
- `addFlow.test.ts`: `chk` in the order for each kind and role; skipped when `checkedAt` is set;
  `addAnotherDate`, summing equal dates, the 6-line limit, remove line, back and jump with lines.
- `operations.test.ts`: multi-line `addStock` (one transaction, one `groupId`, merge per line
  including a line merging into a batch created by an earlier line); `useStock` with `batchId`
  (never spills, cap); edit-merge with undo restoring date, precision, place and both quantities;
  undo refused after a later change.
- `data.test.ts`: migration fills sources as specified; `labelCorrections` write, tombstone,
  overlay in `resolveBarcode`; export and import round-trip of corrections.
- `inventory/model.test.ts` and `item/model.test.ts`: distinct-date counting, row text for 1 and
  3 dates, tile text, section title.
- `i18n/parity.test.ts` already enforces the new keys in all ten locales.

Component (`@testing-library/react`): the check card in its four states (clean, flagged, empty,
editing); a fix button applies the fix and closes the flag; the result screen's letters match
between photo alt text and rows.

End to end (Playwright, flag build):

- Found-new water with the multipack fixture: flag shown, "Single ones" → saved with 1.5 L each;
  rescan after deleting the product shows "Using your correction".
- Not-found food: "Read from label" with a fake reader returning a fixed result → "Use these" →
  saved with `label` sources and counted in food cover.
- Fake reader returning nothing → could-not-read → "Type it instead" → inline edit.
- Six tins with two dates → two batch lines on Saved, one merged; inventory shows "2 dates".
- Use from a later batch → toast → Undo restores it.
- Edit a batch into another's date and place → preview → "Save and join" → Undo.
- Offline run of all of the above (network blocked): no request leaves localhost.
- No request other than the Open Food Facts lookup and, if applicable, the data download host.
- Overflow and large-text specs include the new screens in all ten locales, both themes,
  iOS and Material modes.

Performance: reading a 12-megapixel photo within the 3 s budget on the reference Android device;
the bundle budget check (`npm run budget`) updated for the engine and its data.

## 11. Rollout order (suggested)

1. Sources on products and the check card on the item screen (fixes the reported product without
   any camera work).
2. The `chk` step, rules R1 to R12, corrections.
3. Batches and dates (independent of 1 and 2).
4. Label reading, once the engine is chosen; R13 with the tag classes.

Each stage is shippable alone; none shows a "coming soon" entry point. "Read from label" appears
only in the build that contains the reader.

## 12. Decisions taken in this design

| Decision | Choice | Why |
|---|---|---|
| Card or separate screens per number | One card, one step | Two numbers and one sum fit one glance; separate steps would add two taps for every food item |
| Ask every time or once | Once per product | A confirmed product must stay as quick as today |
| Energy input | Per 100 g first | Matches the label; removes the per-100-as-per-pack slip |
| Flags block saving | No | A wrong flag must never stop someone stocking up |
| Net or drained default | No default | The app cannot know; the two results differ by a third |
| Photo | Discarded | Privacy copy, storage, and the "no product photos" decision |
| Confidence display | Two states with a reason | A percentage invites false trust |
| Merge on batch edit | Automatic, announced before, undo after | A dialog on every edit is heavier than the mistake it prevents |
| Batch chosen for use | Per use, not remembered | Oldest-first must stay the habit |
| Multi-date entry | "Add another date" after quantity | Keeps the single-date path identical |

## 13. Open questions for the owner

1. **Reading engine on Android and web.** Being researched separately. This design assumes an
   engine that returns text lines with positions and a confidence. Is a wasm engine of a few MB
   acceptable in the Android app and the PWA?
2. **Bundle or download the recognition data?** Bundling Latin-script data means no download
   screen for most users but a larger install; downloading keeps the app small but needs
   internet once. Proposed: bundle Latin on Android, download on the web and for other scripts.
3. **Hosting the download.** If data is downloaded, it would come from the app's own site as a
   static file. That is a new network call (no user data). Approve, or bundle everything?
4. **Corrections in backups.** Proposed: include label corrections in the JSON export so a
   restored phone keeps them. They contain only barcodes and numbers. Agree?
5. **Existing products.** Show "Not checked yet" quietly on the item screen only (proposed), or
   also offer a one-time "Check your food items" list from the dashboard?
6. **Tins with two weights.** Should the app suggest "drained" when the label does not say
   which weight the table uses, or keep asking with no default (proposed)?
7. **The reported product (5601312109990).** What is it, and what does its label say for net
   weight, drained weight and kcal? Knowing which number was wrong tells us whether the rules
   above would have caught it, and it becomes a test fixture.
8. **Pack of several.** After "single ones", should the quantity step pre-select the pack size
   (6) or only offer it as the first chip (proposed)?
9. **"Use" on each batch row.** One tap uses one unit from that batch with Undo. Keep it, or only
   the "Use from another batch" sheet to avoid accidental taps?
10. **Limit of 6 dates per add.** Enough?
11. **Contribute back.** Corrections stay on the phone. Do you want a link "Fix this on Open Food
    Facts" (opens the browser, uploads nothing), like the existing "Add it later" link?

## 14. Owner decisions (26 Nov 2026)

The owner approved the design on the canvas, with these answers to §13:

1. **Reading engine:** see ADR-0009. iPhone uses Apple Vision from the start. Android and the
   web use tesseract.js.
2. **Recognition data:** downloaded on first use of "Read from label", not bundled. That covers
   the app language plus English; other scripts download when a label needs them. The size is
   shown before the download, and the data is kept for offline use afterwards.
3. **Hosting:** language data is served as static files from app.myprepstock.com. The privacy
   texts gain one line: language data is downloaded from our site, and nothing about the user is
   sent.
4. **Corrections in backups:** yes. They are included in the JSON export and import.
5. **Existing products:** "Not checked yet" shows on the item screen, plus an Inventory filter.
   There is no separate dashboard list.
6. **Tins with two weights:** no default. The app always asks which weight the table uses.
7. **Product 5601312109990:** waiting for the owner to send the label values.
8. **Pack of several:** after "single ones", the quantity step pre-selects the pack size.
9. **"Use" on each batch row:** kept, with Undo.
10. **Limit of 6 dates per add:** kept.
11. **Contribute back:** a plain "Fix this on Open Food Facts" link that opens the browser.
    Nothing is uploaded from the app.
