# Go-bags and the car kit: binding spec (T35)

Status: spec for task T35, 26 Nov 2026. Binding in the same way as [`../architecture.md`](../architecture.md), which references it from §4.5, §6, §19 (T35) and §20 (Q19–Q25). Section numbers written as "§n" without a file name refer to `architecture.md`; "G n" refers to this document.

Design source: canvas row **"Home and go-bag"** (artboards 29–36: Dashboard-Bag, Dashboard-Bag-Empty, Inventory-Bag, Add-7-Saved-Bag, Settings-Locations, Bag-Setup, Dashboard-Bag-Android, Bag-Setup-Android; and, from the design pass of 26 Nov 2026 (G 8.9), artboards 72–74: Dashboard-Bag-Car, Bag-Setup-Car, Bag-Setup-Pets), plus the revised notes on Onboarding-Preferences, Dashboard, Inventory, Expiring, Kit-Review and Print-Sheet. Where the owner decisions of 26 Nov 2026 (G 13) differ from the canvas, the decisions win; every such difference is listed in G 12.

Contents: G 1 Model · G 2 Data model and migration · G 3 Domain · G 4 Worked examples · G 5 Operations · G 6 Export and import · G 7 Notifications and kit review · G 8 UI contract · G 9 Print · G 10 i18n · G 11 Tests · G 12 Differences from the canvas · G 13 Owner decisions · G 14 Task contract · Appendix B Fixture

---

## G 1. The model in one paragraph

There is **one inventory**. A go-bag is a **location with a flag** (`isBag`), so its items keep the same products, batches, expiry dates, rotation, reminders, Undo and merge rule as everything else. Any location can be flagged and there can be several bags. Each bag has its own **type** (`home`: a go-bag kept at home; `car`: a car kit), **target** in hours (default 72), **people** (default: the whole household), an **Include pets** switch (off), a **checklist** (the country preset's kit list) and **`countsTowardHome`** (default on for `home`, off for `car`). Bag readiness is the lower of the water hours and the food hours (and the pet-food hours when pets are included) against the bag's target. Home readiness counts every location that is not a bag plus every bag whose `countsTowardHome` is on.

Two meanings of "home" exist and must not be confused:

| Term | Batches | Used by |
|---|---|---|
| **Home-counted** | location is not a bag, **or** is a bag with `countsTowardHome = true` | home readiness (§8.2–8.3), home essentials (§8.11), gap list, PDF header, Saved home cover line |
| **At home (scope)** | location is not a bag | the "At home" segment of the Inventory and Expiring scope filter (canvas: "At home = items not in a bag") |

---

## G 2. Data model and migration

### G 2.1 `Location` (store `locations`, sync) — schema version 2

New fields, all required in version 2 rows:

| Field | Type | Default | Invariant |
|---|---|---|---|
| `isBag` | boolean | `false` | — |
| `bagType` | `'home' \| 'car'` | `'home'` | — |
| `keptIn` | string \| null | `null` | ≤ 60 chars, trimmed, empty → null. Shown as "Kept in the Hall" |
| `targetHours` | int, hours | `72` | 1–720 |
| `people` | `{ adults: int; children: int } \| null` | `null` | `null` = the whole household, following later household changes. Non-null: each 0–20, `adults + children ≥ 1` |
| `includePets` | boolean | `false` | **[Owner decision, 26 Nov 2026]** (Q19) |
| `countsTowardHome` | boolean | `bagType === 'home'` | **[Owner decision, 26 Nov 2026]** (Q22) |
| `checklist` | `'preset' \| 'none'` | `'preset'` | `'preset'` = the kit list of the active country preset (G 3.5) |

```ts
// domain/types.ts (additions)
export type BagType = 'home' | 'car';
export type BagChecklist = 'preset' | 'none';
export interface BagPeople { adults: number; children: number }
export interface Location extends SyncFields {
  nameKey: string | null; name: string | null; sortOrder: number;   // unchanged
  isBag: boolean;
  bagType: BagType;
  keptIn: string | null;
  targetHours: number;
  people: BagPeople | null;
  includePets: boolean;
  countsTowardHome: boolean;
  checklist: BagChecklist;
}
export type LiveBag = Location & { isBag: true; deletedAt: null };
```

Rules:

1. The bag fields exist on every location, also when `isBag = false`. Turning the flag off ("Stop using as a go-bag") writes `isBag = false` and keeps the other fields, so turning it on again restores the bag as it was.
2. Changing `bagType` in Bag setup sets `countsTowardHome` to the new type's default in the same edit; the user can then change it either way (Q22). Changing it through any other path (import) never touches `countsTowardHome`.
3. `targetHours` choices in the UI: 24, 72, 168 ("7 days") and Custom (a stepper in steps of 12 h from 12 to 720). 72 is the default for every new bag.
4. Every edit goes through the single write path (§7.2): one `put` change-log row per edit, `updatedAt` stamped, validation in `domain/validation.ts` (`locations` rules above).
5. `CountryPreset` gains `kit: EssentialItem[]` (G 3.5). `EssentialItem` is unchanged; kit items use `rule.kind = 'linkedProducts'` only.

### G 2.2 Deleting a bag

A bag is a location, so §4.5 applies unchanged: a bag with live batches cannot be deleted; Settings › Locations offers "Move its N batches to…" (E7; the target list is every other live location, bags included), then tombstones the location. The bag fields stay on the tombstone (export and a later import keep them). Deleting clears `usualLocationId` on products that pointed to it (existing rule). Neither path deletes a batch. If the deleted bag was the selected Dashboard, Inventory or Expiring scope, the scope falls back to At home (Dashboard) or All (lists). A frozen kit-review check `loc:<id>` of a deleted location is still shown, with the tombstone's name, and can be ticked.

### G 2.3 Dexie version 2 and the row migration

`SCHEMA_VERSION = 2` (the next version after main's 1, built 26 Nov 2026). **Version 3 is reserved for the label check**, the next feature that changes stored rows; it appends `{ version: 3, … }` and `ROW_MIGRATIONS[3]` after this one. `data/schema.ts` adds `STORES_V2`, identical to `STORES_V1` (no index changes: `isBag` is filtered in memory over a handful of rows), and `data/db.ts` appends `{ version: 2, stores: STORES_V2, upgrade }`. `STORES_V1` is not edited (§6.2 rule 1).

`data/migrations/rows.ts` adds `ROW_MIGRATIONS[2] = liftV1toV2`, used by the Dexie upgrade **and** by import of v1 files and snapshots (§6.2 rule 7):

```
liftV1toV2(data):
  for each row of data.locations (live and tombstoned):
    row.isBag            = row.isBag            ?? (row.id = 'loc_go_bag' and row.deletedAt = null and row.nameKey = 'goBag')
    row.bagType          = row.bagType          ?? 'home'
    row.keptIn           = row.keptIn           ?? null
    row.targetHours      = row.targetHours      ?? 72
    row.people           = row.people           ?? null
    row.includePets      = row.includePets      ?? false
    row.countsTowardHome = row.countsTowardHome ?? true
    row.checklist        = row.checklist        ?? 'preset'
  every other table: unchanged
```

1. **The seeded Go-bag becomes a bag** when it is live and still has its seeded name (`nameKey = 'goBag'`, not renamed). A renamed or deleted `loc_go_bag`, and every user location, stays a plain location. Because the lifted bag has `countsTowardHome = true`, **home readiness is identical before and after the upgrade** (a migration test asserts it on Appendix A).
2. **`updatedAt` is not bumped and no change-log row is written.** This refines §6.2 rule 3 for deterministic lifts: every device and every v1 file lifts to the same v2 row, so two lifted copies are equal and a bump would only manufacture import conflicts and win merges for seed-time data (`1970-01-01` seeds must keep losing to real edits, §6.1).
3. The `??` form makes the lift idempotent (running it on a v2 row changes nothing).
4. Before the upgrade the native app writes `pre-upgrade-v1.json` (§6.2 rule 4); a failure shows E12 with the v1 data intact.
5. **Seed for new installs** (`data/seed.ts`, v2): the four locations get the defaults above with `isBag = false` for all four, including `loc_go_bag`. Onboarding's "Do you keep a go-bag?" (G 8.7) is what flags it on a fresh install.

---

## G 3. Domain (pure, `domain/bag.ts` unless named)

Inputs are live rows plus `today`, as in §8. Integer maths only. `people(bag, household) = bag.people ?? { adults: household.adults, children: household.children }`; `headcount = adults + children`.

### G 3.1 Which batches count where

```ts
export function isBagLocation(loc: Location | undefined): boolean;            // live and isBag
export function isHomeCounted(batch: Batch, locById: Map<Id, Location>): boolean
  // loc = locById.get(batch.locationId); !loc || !loc.isBag || loc.deletedAt !== null || loc.countsTowardHome
export function homeCountedBatches(batches: readonly Batch[], locations: readonly Location[]): Batch[];
export function batchesInBag(batches: readonly Batch[], bagId: Id): Batch[];
export function atHomeScope(batches: readonly Batch[], locations: readonly Location[]): Batch[];   // location not a bag
```

`computeReadiness` (§8.1–8.3) and `essentialsStatus` (§8.11) keep their signatures. The **callers** pass `homeCountedBatches(...)` instead of all batches: `useReadiness`, `useEssentials`, the gap list, the PDF header and `addStock`'s home cover line. The reminders planner is not affected: it keeps planning every batch. A helper `computeHomeReadiness(input)` = `computeReadiness({ ...input, batches: homeCountedBatches(input.batches, input.locations) })` is the only way the UI gets home readiness.

### G 3.2 Bag needs and bag readiness

```
bagNeeds(bag, household, pets, settings):
    p              = people(bag, household)
    petsIn         = bag.includePets ? live pets : []
    waterPerDayMl  = (p.adults + p.children) × settings.waterMlPerPersonPerDay + Σ petsIn.waterMlPerDay
    kcalPerDay     = p.adults × settings.kcalPerAdultPerDay + p.children × settings.kcalPerChildPerDay
    petFoodPerDayG[type] = Σ foodGPerDay of petsIn of that type
    target(perDay) = ceil(perDay × bag.targetHours / 24)

hoursOfCover(stock, perDay) = perDay = 0 ? null : floor(stock × 24 / perDay)        // whole hours, never rounds up
hoursCover(stock, perDay, targetHours) =
    { perDay, target: ceil(perDay × targetHours / 24), stock, hours: hoursOfCover(stock, perDay),
      short: max(0, target − stock), met: stock ≥ target }
```

`computeBagReadiness(bag, inv, today): BagReadiness` runs the **same per-product classification as §8.2–8.3** (countable batches, `unitKcal`, pet-food type matching, the `notCounted` reasons), restricted to `batchesInBag(inv.batches, bag.id)`, then:

```
water  = hoursCover(waterStockMl, needs.waterPerDayMl, bag.targetHours)
food   = hoursCover(foodStockKcal, needs.kcalPerDay, bag.targetHours)
petFood = bag.includePets ? one entry per pet type present (as §8.3) : []
candidates = [water.hours, food.hours] ++ [p.cover.hours for p in petFood if p.cover.hours ≠ null]
coverHours = water.hours = null or food.hours = null ? null : min(candidates)
limiting   = every resource whose hours = coverHours, in the order water, food, pet food   // array, as Readiness.limiting
```

The meter fill is `min(1, stock / target)`; the headline meter is `min(1, coverHours / targetHours)`.

```ts
export interface HoursCover { perDay: number; target: number; stock: number; hours: number | null; short: number; met: boolean }
export interface BagReadiness {
  bagId: Id;
  people: BagPeople;
  targetHours: number;
  water: HoursCover;
  food: HoursCover;
  petFood: Array<{ petType: PetType; cover: HoursCover }>;
  coverHours: number | null;
  limiting: Array<'water' | 'food' | { petFood: PetType }>;
  notCounted: Readiness['notCounted'];
  kit: { statuses: EssentialStatus[]; met: number; total: number } | null;   // null when checklist = 'none'
  weight: BagWeight;                                                       // G 3.6
  isEmpty: boolean;                                                        // no live batch in the bag
}
```

**Display unit.** `bagUnit(targetHours) = targetHours ≥ 168 and targetHours % 24 = 0 ? 'days' : 'hours'`. In `hours`, figures are whole hours ("Covered for 8 hours", "of the 72-hour target", row "8 hours"). In `days`, the headline is `floor(coverHours / 24)` days and rows show `floor(stock × 10 / perDay) / 10` days with one decimal, exactly like the home dashboard ("of the 7-day target"). The arithmetic line uses the target's own unit: "3 people × 3 L × 3 days = 27 L" for 72 h; "… × 12 hours = …" when `targetHours` is not a multiple of 24.

### G 3.3 What the bags add to home (the meter note)

```
homeContribution(bags, inv, today) = for each live bag with countsTowardHome:
    { bagId, waterMl: bag's countable water stock, kcal: bag's countable food stock,
      petFoodG: per type, only of pets in the household }        // the same classification as G 3.2
```

The home water meter shows "Includes 3 L in the Go-bag" when exactly one bag contributes water > 0, and "Includes 4.5 L in 2 bags" when several do; food the same with kcal; pet food rows the same with mass. Nothing is shown when the contribution is 0. A bag with `countsTowardHome = false` is never mentioned on the home dashboard.

### G 3.4 Home checklist ticks from bags (Q21b)

`essentialsStatus` receives `homeCountedBatches`, so a kit item packed in a bag whose `countsTowardHome` is on also ticks the matching home checklist line (same `essentialId`), and one packed in a bag whose `countsTowardHome` is off (a car kit) does not. There is no other link between the two lists. (Until T35, every batch ticked the home list wherever it was; the change only removes batches of non-counting bags.)

### G 3.5 Bag kit checklist

`CountryPreset.kit: EssentialItem[]` (all `rule.kind = 'linkedProducts'`), sharing ids and `essentials.<id>.label` keys with `essentials`:

| Preset | Kit ids, in this order | Source |
|---|---|---|
| `pt` | `firstAidKit`, `medication`, `hygiene`, `clothes`, `radio`, `torch`, `whistle`, `powerBank`, `contacts`, `documents`, `cash` (11) | ANEPC leaflet "Sismos – Prepare-se e proteja-se", kit list, verbatim in `docs/presets.md` ("Go-bag kit") |
| `custom` | `firstAidKit`, `medication`, `torch`, `radio`, `hygiene`, `documents` (6) | the custom preset's own linked essentials; app defaults, no official claim |

Water and food are in the ANEPC kit but are **not kit lines**: the bag's water and food meters track them (canvas: "Water and food are tracked by the meters above"). `base` and `perPerson` are those of the matching essentials entry: `clothes` is 1 per person **of the bag**, every other line 1 per bag.

```
bagKitStatus(bag, preset, household, products, batches):
    if bag.checklist = 'none': return null
    p = people(bag, household); headcount = p.adults + p.children
    for item in preset.kit:
        needed = item.base + item.perPerson × headcount
        have   = Σ quantity of live batches in this bag of live products with essentialId = item.id    // expired still count, as §8.11
    return { statuses, met = count(have ≥ needed), total = preset.kit.length }
```

Missing lines are listed in kit order; the Dashboard shows the first three and a "N more missing" row naming the rest.

### G 3.6 Weight estimate and the split suggestion (Q20)

```
bagWeight(bag, inv, bagReadiness):
    for each live batch in the bag with quantity ≥ 1 (expired included: it still weighs):
        product = its product; role = its category role
        massPerUnit =
            role = 'water' and volumeMl ≠ null → volumeMl           // 1 g per ml (1 kg per litre); self-filled: container volume
            massG ≠ null                        → massG
            otherwise                           → unknown
        known  += quantity × massPerUnit, or add the product to unknownProducts
    packedWaterG = the water part of `known`
    packedG      = known
    fullG        = packedG − packedWaterG + max(packedWaterG, bagReadiness.water.target)   // water topped up to the target
    headcount    = adults + children of the bag
    adults       = adults of the bag                     // owner decision (26 Nov 2026): only adults carry
    suggestSplit = adults ≥ 1 and headcount ≥ 2 and fullG > SPLIT_KG_PER_ADULT × 1000 × adults   // SPLIT_KG_PER_ADULT = 10
    perAdultG    = adults ≥ 1 ? fullG / adults : null    // "That's about 13.8 kg for each adult."
    return { packedG, packedWaterG, fullG, unknownProducts: Id[], knownProducts: Id[], suggestSplit, perAdultG }
```

1. **Unknown mass.** A product with neither a usable volume (water) nor `massG` is **left out of the sum and counted**; the estimate is a lower bound and the UI says so ("about 3.6 kg · 4 items have no weight"). Nothing is guessed: no per-category default mass, and a non-water product's `volumeMl` is never used as mass. The row links to the bag-scoped Inventory filtered to those products ("Add a weight" opens the item's Edit with Mass focused).
2. Everything is "about": `formatMass` (§5.1) with one decimal for kg, after the word "about" in every language.
3. **Why `fullG`:** the advice matters before the water is packed, and water is almost all of a bag's weight. `fullG ≥ packedG` always.
4. The suggestion is advice only: one calm row, no warning colour, no limit, no blocking. It never appears for a one-person bag (it cannot be split further), nor for a bag with no adult.
6. **Dismissing** (owner answer 1, 26 Nov 2026) is remembered on the device (`meta.bagSplitDismissed`: bag id → `splitSignature`, the bag's effective adults, children and target). The suggestion comes back when that signature changes: the bag's people or target, or the household when the bag is for everyone.
5. Pets do not change the headcount; their water is in `water.target` when included.

### G 3.7 Scopes

```ts
export type DashboardScope = { kind: 'home' } | { kind: 'bag'; bagId: Id };
export type ListScope = { kind: 'all' } | { kind: 'home' } | { kind: 'bag'; bagId: Id };
export function scopeBatches(scope: ListScope, batches, locations): Batch[];   // all | atHomeScope | batchesInBag
export function liveBags(locations): LiveBag[];                                 // sortOrder, then id
```

Scope state is ephemeral UI state (§11.1 rule 4): kept for the session in memory, reset to At home (Dashboard) and All (lists) on a cold start. Scopes are offered only while at least one live bag exists.

---

## G 4. Worked examples (each is a named unit test)

Fixture: Appendix B (canvas sample with the go-bag, 24 Nov 2026). Settings: 3,000 ml a person, 2,000 / 1,400 kcal, home target 7 days. Household 2 adults, 1 child, 1 dog (1,000 ml, 250 g).

**Hall bag** (`loc_go_bag`, "Go-bag", kept in "Hall, by the front door", `home`, 72 h, `people = null` → 2 adults + 1 child, pets off, counts toward home):

| # | Example | Calculation | Result |
|---|---|---|---|
| B1 | Water a day | 3 × 3,000 | **9,000 ml** |
| B2 | Water target | ceil(9,000 × 72 / 24) | **27,000 ml = 27 L** ("3 people × 3 L × 3 days = 27 L") |
| B3 | Food a day / target | 2 × 2,000 + 1 × 1,400; × 3 | **5,400 kcal; 16,200 kcal** |
| B4 | Water stock | 6 × 500 (Água 0.5 L) | **3,000 ml = 3 L** |
| B5 | Water hours | floor(3,000 × 24 / 9,000) | **8** |
| B6 | Food stock | 12 × 225 (Barras energéticas) | **2,700 kcal** |
| B7 | Food hours | floor(2,700 × 24 / 5,400) | **12** |
| B8 | Bag readiness | min(8, 12) | **8 of 72 hours**, limiting `['water']`, "Water runs out first. Food would last 12 hours." |
| B9 | Shorts | 27,000 − 3,000; 16,200 − 2,700 | **24 L short; 13,500 kcal short** |
| B10 | Meter fills | 3,000 / 27,000; 2,700 / 16,200; 8 / 72 | 0.111…, 0.1666…, 0.111… |
| B11 | Add 6 × 0.5 L, Jun 2027, Go-bag | merge (§8.6): 6 → 12 bottles; 6,000 × 24 / 9,000 = 16; min(16, 12) | **water 16 h; bag 8 → 12 hours; limiting `['food']`** ("Food is now the limit at 12 h") |
| B12 | Home water after B11 | 52,500 + 3,000 = 55,500; floor(555,000 / 10,000) / 10 | **55.5 L; 5.2 → 5.5 days** |
| B13 | Kit | packed: firstAidKit 1, torch 1, documents 1; `clothes` needs 0 + 1 × 3 = 3 | **3 of 11**; missing in order: medication, hygiene, clothes (0 of 3), radio, whistle, powerBank, contacts, cash → "Usual medication · Personal hygiene products · Change of clothes · 5 more missing" |
| B14 | Weight, packed | water 6 × 500 = 3,000 g; Barras 12 × 50 = 600 g; Kit, Lanterna, Pilhas AA, Cópias have no mass | **about 3.6 kg · 4 items have no weight** |
| B15 | Weight, full | 3,600 − 3,000 + max(3,000, 27,000) | **27,600 g**; 27,600 ÷ 2 adults = 13,800 g > 10 kg → **split suggestion shown** (owner decision, 26 Nov 2026; was "no suggestion" under the per-person rule) |
| B16 | Same bag, target 7 days (168 h) | water target 63,000; full = 600 + 63,000 = 63,600 > 30,000 | **split suggestion shown**; unit `days`: headline floor(8 / 24) = **0 days**, rows "0.3 days" (floor(3,000 × 10 / 9,000) / 10) and "0.5 days" |
| B17 | Include pets on | water a day 10,000 → target 30,000, hours floor(72,000 / 10,000) = 7; dog food target 250 × 3 = 750 g, stock 0 → 0 h | **bag 0 of 72 hours, limiting `[{ petFood: 'dog' }]`**, "Dog food runs out first." |
| B18 | Home with the bag counting (default) | §8.2 on all batches | **52.5 L / 5.2 days; 32,480 kcal / 6.0 days; headline 5**; water meter note "Includes 3 L in the Go-bag", food note "Includes 2,700 kcal in the Go-bag" |
| B19 | Home with `countsTowardHome = false` | water 49,500 → floor(495,000 / 10,000) / 10; food 29,780 → floor(297,800 / 5,400) / 10 | **4.9 days; 5.5 days; cover 4.9, limiting `['water']`**; no meter note; home checklist: first-aid kit, torch and documents become **0 of 1** (Q21b) |
| B20 | Upgrade of Appendix A (v1) | lift: `loc_go_bag` live, not renamed → bag, counts toward home | home readiness **identical** to §8.2–8.3 (5.2, 6.0, 12.0, headline 5) |

**Car kit** (new location "Car kit", `car`, 72 h, people 2 adults + 0 children, pets off):

| # | Example | Result |
|---|---|---|
| C1 | Defaults on create with type `car` | `countsTowardHome = false` |
| C2 | Targets | water 2 × 3,000 × 3 = **18 L**; food 2 × 2,000 × 3 = **12,000 kcal**; kit **0 of 11** |
| C3 | Empty | `isEmpty`, `coverHours = 0`; "Nothing packed yet · 0 of 72 hours covered" |
| C4 | Weight | packed 0; full 18,000 g ≤ 20,000 → no suggestion |
| C5 | Switch type to `home` in Bag setup | `countsTowardHome` becomes `true`; the user can switch it off again |
| C6 | A first-aid kit packed in the car kit | car kit `firstAidKit` 1 of 1; home checklist line unchanged (car kit does not count at home) |

---

## G 5. Operations (`data/operations`)

| Operation | Effect |
|---|---|
| `saveLocation(input)` | create or update a location with its bag fields (Bag setup, Settings › Locations). Validation per G 2.1; on create `countsTowardHome = bagType === 'home'` unless the input sets it. |
| `setBagFlag(locationId, on)` | `isBag = on` (G 2.1 rule 1). |
| `moveUnits(batchId, count, toLocationId)` | moves `count` units (1 ≤ count ≤ quantity) of a batch to another location: `count = quantity` is `moveBatch`; otherwise the batch is split as in `refill` (§8.8 rule 5) and the moved part merged per §8.6. One `move` event per touched batch, shared `groupId`, `quantityDelta` −count on the source and +count on the target, `previousLocationId` set; Undo (§4.8) restores both. Used by "Move items from home" and "Move to bag" (G 8.2). |
| `addStock` (§9.7) | unchanged writes. `AddResult` gains `bagCover: { bagId; before: BagReadiness; after: BagReadiness } \| null` when the chosen location is a bag; the home cover line is computed from `homeCountedBatches`, and is omitted when the bag does not count toward home. |
| `completeOnboarding` | when "Do you keep a go-bag?" is on: `loc_go_bag` (if live; else a new location named with the translated `locations:goBag`) gets `isBag = true`, `bagType = 'home'`, 72 h, `people = null`, defaults. In the same transaction as `onboardingCompletedAt`. |

---

## G 6. Export and import

1. **Versions.** `schemaVersion` 2 (rows changed); `formatVersion` stays 1 (envelope unchanged). `docs/export-format.schema.json` is regenerated (`npm run gen:schema`) with the location fields of G 2.1, all required.
2. **Old files.** A file with `schemaVersion` 1 (export or snapshot) is lifted by `liftV1toV2` before validation, so it imports and restores exactly like a v1 database upgrades (G 2.3). A file with `schemaVersion` > 2 is rejected (`newerVersion`). A v2 row missing a bag field is `invalid` (it is not a v1 row).
3. **CSV** is unchanged (one row per batch; bag configuration is location data, carried by the JSON backup only). CSV import creates unknown locations as plain locations (`isBag = false`).
4. **Merge rules** (rows added to the I5 table of §10.5.3; locations are matched by id, else name, as I3 says):

| | **Keep newest** (default) | **Keep both** |
|---|---|---|
| Location matched **by id**, any field differs (name, bag flag or bag settings) | the side with the later `updatedAt` wins **as a whole row** (name and every bag field together; never field by field) | local kept |
| Location matched **by id** in a **v1 file** (it predates the bag fields) | the later side wins for the v1 fields (name, order); the bag flag and every bag setting stay as they are here, and a difference in them alone is no difference **[Owner decision, 27 Nov 2026]** | local kept |
| Location matched **by name** only (different ids) | local row kept; the imported batches are mapped to the local id | local kept |
| Imported location with no match | inserted with its bag fields | inserted |
| Imported location tombstone for a live local location | applied only if its `deletedAt` is later than the local `updatedAt` **and** no local live batch is left in that location after the merge; otherwise ignored | ignored |
| Restore mode (I2) | bag fields replaced with the file's, like every row | — |

   Location rows are not listed in the preview counts (which count products), as today. The preview footer adds one line when a matched bag's settings will change under Keep newest: "Bag settings for Go-bag come from the file." (never for a v1 file, whose bag settings are kept). When an older file would otherwise have reset settings it predates, the footer says instead: "This file was made by an older version of MyPrepstock, so the go bag settings and label checks on this phone are kept." (§10.5.3 I5, `FIELDS_SINCE`).

---

## G 7. Notifications and the kit review

### G 7.1 Reminders (§10.3)

1. **Rotation alerts for bag items are the existing expiry and refill reminders.** The planner already plans every live batch whatever its location; no new reminder kind, key format or fire time is added. Keys and stable ids (§10.3.3) are unchanged, so an upgrade reschedules nothing.
2. **Text.** A one-batch body already names the location ("12 bars in Go-bag expire in 30 days."). A grouped body (n > 1) gets a second sentence when at least one batch of the group is in a bag: "1 is in the Go-bag." / "3 are in bags." (`notifications:group.inBag`, ICU plural with `{count}` and `{bag}`). The contentHash covers the body, so a changed text re-schedules only that one notification on the next reconcile.
3. **Kit review** (`kitReview` kind): when at least one live bag exists the body reads "Check quantities, dates, water and batteries, and the Go-bag. About 10 minutes." (one bag, named) or "…, and your 2 bags. …" (`notifications:kitReview.bodyWithBags`). Same key `kit:<date>`, still pinned first in `select()`.
4. **Budget.** `NOTIFICATION_BUDGET` stays **60** (iOS keeps 64). Bags add no reminders of their own, so a bag can only add batches to the plan, which `select()` already caps (soonest first, kit review pinned). The 80-batch cap test of §17 is repeated with 30 of the batches in two bags.
5. Tapping a reminder whose batches are all in one bag opens Expiring with that bag's scope; otherwise Expiring with All (`extra.route` carries `?scope=bag:<id>`).

### G 7.2 Six-month kit review (§4.11, T13)

1. `checkIds` already contain `loc:<id>` for every live location, bags included, so a review started after T35 has the same ids; **in-progress reviews are unaffected** by the upgrade. The fixture still shows 8 checks.
2. A bag's `loc:<id>` row reads "Go-bag" with a sub-line "Kit 3 of 11 · 8 of 72 hours · 1 to rotate" (to rotate = its batches in `expired`…`d30`) and opens the bag's Dashboard view (instead of the location-filtered inventory), from which the kit gaps and "Expiring in this bag" are one tap away. A car kit's row adds nothing else: the review is the moment to check the car kit too.
3. The `essentials` check stays the home checklist (G 3.4).

---

## G 8. UI contract per screen

Shared rules: no placeholder or "coming soon" UI anywhere (Q24); every string from the files of G 10; numbers through `i18n/format`; the bag icon is the canvas bag glyph (`ui/components/icons`), never colour alone; touch targets 44/48 px; segments size to their label and wrap rather than truncate (§14.7 rule 6).

### G 8.1 Dashboard (artboards 04, 05, 29, 30, 35, 72; T8 owns the page, T35 extends it)

1. **Scope switch** under the title row, shown only while ≥ 1 live bag exists: a segmented control "At home | <bag> | <bag> …" (iOS: kit `seg`; Material: segmented buttons with a check on the selected one), then an icon button "+" (`aria-label` "Add a bag") that opens Bag setup as **New bag**. One to three bags: all segments visible; four or five: the row scrolls sideways; six or more: At home plus one "Bags" segment that opens a picker sheet. Each bag segment carries the bag icon.
2. **At home** is today's Dashboard (§8.1–8.12) computed from `homeCountedBatches`, plus the meter notes of G 3.3.
3. **Bag view** (artboard 29): nav button "Edit bag" (Material: pencil icon in the app bar) → Bag setup. Hero card: bag icon, name, "Kept in the Hall · for 2 adults, 1 child" (keptIn omitted when null; "for everyone in the household" is never shown, the counts are), "Bag readiness", "Covered for **8** hours", "of the 72-hour target", headline meter, limiting sentence (as §8.3 with hours). **In this bag**: Water and Food coverage rows (hours, "3 L of 27 L", "24 L short", arithmetic line), pet-food rows when pets are included, then the **weight row** (G 3.6): title "Packed: about 3.6 kg" (with "· 4 items have no weight" in the sub-line), sub-line "Full of water: about 27.6 kg" or, when `suggestSplit`, "About 63.6 kg when full. Too heavy for one bag? Make one bag per person." — tapping opens Bag setup. Foot note under the group: "This bag's 3 L and 2,700 kcal also count in home cover." (only when `countsTowardHome`). **Kit checklist · 3 of 11**: missing rows (first three + "N more missing"), each opening the add flow for that line with `essentialId` and the bag pre-set, plus a foot line "Packed: first-aid kit, torch, copies of documents. Water and food are tracked by the meters above." Hidden when `checklist = 'none'`. **Expiring in this bag**: the two most urgent batches (any bucket, by due date) + "See all N items in this bag" → Inventory scoped to the bag.
4. **Empty bag** (artboard 30): "Nothing packed yet", "0 of 72 hours covered", the three target rows (Water 0 of 18 L, Food 0 of 12,000 kcal, Kit checklist 0 of 11), then "Scan into Car kit" (add flow with the bag as the preset location), "Move items from home" (G 8.2 move sheet) and "Pack from the checklist" (the kit list as missing rows).
5. Pull-to-refresh, the offline indicator and in-app reminders are unchanged and appear in both views.

### G 8.2 Bag setup / edit (artboards 34, 36, 73, 74) — route `/tabs/settings/locations/:id` (edit) and `/tabs/settings/locations/new?bag=1` (new)

Order (canvas order, with the owner-decision additions marked ★):

1. Nav: Cancel · "Edit bag" / "New bag" · Save (Material: close icon, title, Save in the app bar). Save is disabled while the name is empty or a value is invalid.
2. Group: **Name** (required, unique, §4.5), **Kept in** (optional), switch **This is a go-bag** (on). Foot: "A go-bag is a location you can pick up and take. Its items stay in your one inventory, with the same dates and reminders."
3. ★ **Type**: segmented "Kept at home | In the car" (`bagType`). Switching sets `countsTowardHome` to the type default (G 2.1 rule 2) and updates the Home cover foot text.
4. **Who it's for**: steppers Adults and Children with "2 in the household" sub-lines; the stored `people` is `null` while both equal the household and Save was never pressed with different values. ★ **Include pets** switch (off): label is the pet's name, else its type ("Dog") when the household has one pet, "Pets" when it has several; sub-line "Adds 1 L water and 250 g food a day". Hidden when the household has no pets. Foot: "Default: everyone in the household. Lower it for a personal bag."
5. **Target**: segmented 24 h · 72 h · 7 days · Custom (G 2.1 rule 3); the needs card "This bag needs, for 72 hours: 27 L water · 3 people × 3 L × 3 days; 16,200 kcal food · 5,400 kcal × 3 days" updates live (pet terms added when included).
6. **Checklist**: row "Kit checklist" with value "ANEPC kit · 11" (custom preset: "Basic kit · 6") opening a picker with that list and "No checklist". Foot (Portugal only): "Based on ANEPC's 'kit de emergência'. View source. MyPrepstock is not affiliated with ANEPC." The link is the preset's source URL (the leaflet PDF), opened with `openExternal`.
7. **Home cover**: switch "Count this bag's food and water in home cover" (`countsTowardHome`). Foot when on: "On: the bag's 3 L and 2,700 kcal also count toward the 7-day home target, because the bag is kept at home. Its kit items also tick the home checklist." Foot when off: "Off: the bag's food, water and kit count only for the bag. Use this for a bag kept in the car or at work."
8. ★ **Weight** (read-only row, edit only, when the bag has items): the G 3.6 estimate, same copy as the Dashboard row.
9. Destructive row **Stop using as a go-bag** with foot "Its items stay where they are, as a normal location." (edit only; sets `isBag = false` after a confirmation sheet; no data is deleted). Deleting the location itself stays in Settings › Locations (E7).

**Move sheet** ("Move items from home", and "Move to a bag…" in item detail's batch menu): lists home batches (At home scope) grouped by category with a quantity stepper per row (0 … batch quantity); "Move N items" runs `moveUnits` per row in one transaction and shows the Undo toast.

### G 8.3 Settings › Locations and go-bags (artboard 33)

Settings root row "Locations and go-bags" (Material the same) → `/tabs/settings/locations`. Title "Locations", sub-line "Where things are kept. Any location can be a go-bag." Two groups: **At home** (non-bag locations with batch counts, "Add location") and **Go-bags** (bags with "6 batches · 72 h for 3 people · in the Hall", and "Add a bag"). Foot: "To turn a location into a bag, open it and switch on 'This is a go-bag'. Its items stay in your one inventory." Opening a plain location shows the plain location editor (name, the "This is a go-bag" switch, delete); switching the flag on reveals the bag fields of G 8.2 in place. Batch counts add up to the inventory header (fixture: 16 + 4 + 1 + 6 = 27).

### G 8.4 Inventory and Expiring scope (artboards 07, 31, 11; T9, T11)

1. A scope control above search, shown only while ≥ 1 live bag exists: "All | At home | <bag> …" (same overflow rules as G 8.1). At home = `atHomeScope` (items not in a bag, whatever `countsTowardHome`). Default All.
2. Inventory scoped to a bag (artboard 31): only its batches; product rows show the bag's quantity, and "1 of 2 batches" when the product also has batches elsewhere; a link row on top "Go-bag: 8 of 72 hours" → Dashboard bag view. Header counts follow the scope ("6 products · 6 batches"). Search and Filter stay inside the scope; the filter sheet's Location list keeps working and is limited to the scope's locations.
3. Expiring: sections and counts follow the scope; under All and At home, rows of bag batches carry a bag tag (icon + bag name). The tab badge (§8.4) always counts every batch, whatever the scope.
4. **Desktop web** (`docs/design/desktop-web.md` on `origin/desktop-design`): the Dashboard renders the switch and the "+" button in the reserved `headerEnd` slot of the page header (§4.1 rule 2 there); nothing else on the page moves. Inventory and Expiring put the same scope control in their page-header toolbar, before the search field (that doc's open question 8 assumes yes; if the owner says no, the scope moves into the Filter popover as a "Show" radio group). With master–detail on, changing the scope closes a detail pane whose item has no batch in the new scope.

### G 8.5 Add flow (§9; artboards 06 Location, 32 Saved-Bag; T16)

1. **Location step:** bags are listed after the home locations, each with the bag icon and a tag "Bag · 72 h" (target in its unit). Picking one advances as today.
2. **Preset bag location:** entries from a bag ("Scan into Car kit", a kit gap row, "Scan next into Go-bag") start the flow with `locationId = bag`, shown as the Location chip from the first step and the `loc` step skipped; the usual-place rule (§8.7) is unchanged.
3. **Saved into a bag** (artboard 32): title "Added to the Go-bag"; rows: product/merge line; **bag line** "Go-bag: 8 → 12 hours of 72" / "Water 3 → 6 L of 27 L (16 h). Food is now the limit at 12 h" (→ bag view); **home line**, only when the bag counts at home: "Home water: 5.2 → 5.5 days" / "55.5 L of 70 L. The Go-bag counts in home cover". Primary button "Scan next into Go-bag" (keeps the preset location), secondary "Done".

### G 8.6 Item detail (T10)

Batch rows in a bag show the bag icon before the location name. The batch menu gains "Move to a bag…" (only while a bag exists) → move sheet with that batch preselected.

### G 8.7 Onboarding (Onboarding-Preferences)

One optional row in the Preferences step, under the target chips: switch **"Do you keep a go-bag?"** (off), sub-line "Adds a Go-bag with a 72-hour target and the kit checklist." On "Finish setup", G 5 `completeOnboarding` creates or flags it. No extra screen; the pinned "Finish setup" must still fit at 844 px (T7 acceptance). The Dashboard-Empty switch then shows because the bag exists.

### G 8.8 Kit review

As G 7.2.

### G 8.9 Design pass of 26 Nov 2026: bag type, Include pets, weight

The three controls of owner decision 3 (end of this document) are drawn on the canvas row "Home and go-bag". Where the copy or layout in G 8.1–G 8.3, G 10 or G 14 differs from these artboards, **the artboards win**; the keys of G 10 keep their names and take the copy below.

| Artboard (file) | What it draws |
|---|---|
| 29 `Dashboard-Bag` (revised) | hero badges; Weight block with the "no weight" link and the split suggestion showing; ANEPC kit labels |
| 35 `Dashboard-Bag-Android` (revised) | the same in Material 3 |
| 72 `Dashboard-Bag-Car` (new) | Car kit, 2 adults, 72 h: "Car kit" and "Not counted at home" badges; Weight block at rest (no suggestion) |
| 34 `Bag-Setup` (revised) | Type control, single Include pets switch (off), Home cover default text, read-only Weight row |
| 36 `Bag-Setup-Android` (revised) | the same in Material 3 |
| 73 `Bag-Setup-Car` (new) | New bag with Type = Car kit: Home cover off by default, its foot text |
| 74 `Bag-Setup-Pets` (new) | detail: Include pets on, and how the needs card changes |
| 33 `Settings-Locations` (revised) | bag sub-lines start with the type; "not counted at home" |

1. **Type** (G 8.2 item 3): segmented control with two segments, "Go-bag at home" (house icon; `bagType = 'home'`) and "Car kit" (car icon; `'car'`); Material: segmented buttons with the check on the selected one. Foot: "A go-bag at home counts toward home cover. A car kit doesn't. You can change that under Home cover." Choosing a segment sets `countsTowardHome` to the type default at once; the switch stays editable.
2. **Home cover foot** (G 8.2 item 7), by state: on + home "On, the default for a go-bag at home: its 3 L and 2,700 kcal also count toward the 7-day home target, and its kit items tick the home checklist. Turn it off for a bag kept in the car or at work."; off + car "Off, the default for a car kit: its food, water and kit items count only for this bag, because the car may not be at home when you need them. Turn it on if the car is always parked at home."; the two non-default states use the same sentences without "the default for …".
3. **Include pets** (G 8.2 item 4): the row title is always "Include pets"; the sub-line names what is added: "Dog · adds 1 L water and 250 g food a day" (one pet: its name, else its type), "2 pets · adds 1.3 L water and 310 g food a day" (several). Off by default; hidden when the household has no pets. Foot gains "Pets are left out unless you include them." When on, the needs card shows the pet terms marked with "+": "30 L · water · 3 people × 3 L × 3 days · + dog 1 L × 3 days" and a third figure "750 g · + dog food · 250 g × 3 days"; foot "With pets included, the bag's readiness is the lowest of water, food and dog food."
4. **Hero badges** (G 8.1 item 3), under the name line: a type badge ("Go-bag at home" with the house icon, or "Car kit" with the car icon) and a neutral badge "Counted at home" / "Not counted at home" (from `countsTowardHome`, whatever the type). Text and icon, never colour alone. When not counted, the foot under "In this bag" reads "Not counted at home: this kit's food, water and kit items count only for the {bag}." in place of the home-cover line.
5. **Weight block** (G 8.1 item 3, replacing the weight row copy there), third block of "In this bag": title "Weight", value "About 27.6 kg" (`fullG`), sub-line "With water filled to target. About 3.6 kg packed now." (`packedG`). When `unknownProducts` is not empty: a link "4 items have no weight" / "1 item has no weight" → the bag-scoped Inventory filtered to those products. Bag setup's read-only row (G 8.2 item 8) is one line: "About 27.6 kg with water filled to target" / "About 3.6 kg packed now · 4 items have no weight", foot "An estimate: water at 1 kg a litre, plus the weights on your items."
6. **Split suggestion**: inside the Weight block when the estimated weight with water filled to target is over 10 kg per **adult** the bag is for (owner decision 1; canvas: 27.6 kg ÷ 2 adults = 13.8 kg). Copy: "That's about 13.8 kg for each adult. One bag per person would be easier to carry.", a link "Add another bag" (→ New bag) and a close button (`aria-label` "Dismiss this suggestion"). Neutral fill, info icon, no warning colour, no limit; it never blocks saving or packing. Dismissing hides it for that bag; it returns when the bag's people or target change (owner answer 1, 26 Nov 2026; G 3.6 rule 6).
7. **Kit gaps** follow G 12: the first three missing in kit order with the ANEPC labels, then "N more missing"; a `perPerson` line adds "one for each person" to "Missing".
8. **Settings › Locations** (G 8.3): bag sub-lines read "Go-bag at home · 6 batches · 72 h for 3 people · in the Hall" and "Car kit · nothing packed yet · 72 h for 2 people · not counted at home".

---

## G 9. Print (§10.6, T19)

1. **Header line 3** (one per live bag, after line 2): "Go-bag: 8 of 72 hours · Water 3 of 27 L · Food 2,700 of 16,200 kcal · Kit 3 of 11". Line 2 (home) uses home-counted figures.
2. **Tables:** one per location in `sortOrder`, bags included. A bag's heading is "Go-bag (bag) · Hall, by the front door" (kept-in omitted when null).
3. **After the tables:** the existing home essentials line, then per bag with a checklist: "Missing from the Go-bag kit: Usual medication (0 of 1) · Personal hygiene products (0 of 1) · Change of clothes (0 of 3) · …", omitted when nothing is missing.
4. Fixture B (Appendix B): tables Pantry 16, Garage 4, Go-bag 6, Bathroom 1 rows (location `sortOrder`: Pantry, Garage, Go-bag, Bathroom).

---

## G 10. i18n

**Copy (owner answer 2, 26 Nov 2026):** where this table's example copy differs from the artboards of G 8.9, the artboards win and the keys below carry the artboard copy. In particular: the type segments read "Go-bag at home" / "Car kit" (not "Kept at home" / "In the car"); the pets row is titled "Include pets" with the pet in the sub-line (`bag.pets.title`, `bag.pets.one`, `bag.pets.many`; owner answer 3); the weight block uses `bag.weight.title`, `.full`, `.sub`, `.unknown`, `.split`, `.addBag`, `.dismiss`; the hero badges use `common:bag.type.*` and `common:bag.counted` / `common:bag.notCounted`; Home cover has the four foot texts of G 8.9 item 2 (`bag.home.footOnDefault`, `footOn`, `footOffDefault`, `footOff`). The key names as built are in `app/src/i18n/locales/en/*.json`; the table lists the original names.

Every key below is added to **`en` and `pt-PT` in the same commit**, then `npm run i18n:placeholders`; and, because all ten locales are translated and shipped (§14.1, §14.5), **T35 also translates the new keys in es, fr, de, it, pl, ru, ja and zh-Hans** using the glossaries (`docs/i18n/glossary-*.md`, which now carry "car kit" and the "at home" scope next to "go bag"), so that no locale regains an `_status: untranslated` marker. ICU plurals for counts; pl and ru with one / few / many / other.

| Namespace | Keys |
|---|---|
| `common` | `bag.icon.a11y` ("Bag"), `scope.atHome` ("At home"), `scope.all` ("All"), `scope.bags` ("Bags"), `scope.pick.title` ("Show"), `scope.a11y` ("Show readiness for") |
| `dashboard` | `scope.addBag.a11y`; `bag.edit`; `bag.keptIn` ("Kept in {place}"); `bag.forPeople` ("for {people}"); `bag.readinessLabel`; `bag.headline.hours` ("Covered for {hours, plural, …}"), `bag.headline.days`; `bag.ofTarget.hours` ("of the {target}-hour target"), `bag.ofTarget.days`; `bag.limiting.*` (water, food, petFood, ties: "… runs out first. Food would last {hours} hours."); `bag.inThisBag`; `bag.row.hours`, `bag.row.days`; `bag.arith.water`, `bag.arith.food`, `bag.arith.pets`; `bag.weight.packed` ("Packed: about {mass}"), `bag.weight.unknown` ("{count, plural, one {# item has no weight} other {# items have no weight}}"), `bag.weight.full` ("Full of water: about {mass}"), `bag.weight.split` ("About {mass} when full. Too heavy for one bag? Make one bag per person."), `bag.weight.a11y`; `bag.countsAtHome` ("This bag's {water} and {kcal} also count in home cover."); `bag.kit.title`, `bag.kit.count` ("{met} of {total}"), `bag.kit.missing`, `bag.kit.more` ("{count} more missing"), `bag.kit.packed` ("Packed: {items}. Water and food are tracked by the meters above."); `bag.expiring.title`, `bag.expiring.seeAll`; `bag.empty.title` ("Nothing packed yet"), `bag.empty.sub`, `bag.empty.scanInto` ("Scan into {bag}"), `bag.empty.move`, `bag.empty.pack`; `meter.includesBag.water` ("Includes {amount} in the {bag}"), `meter.includesBags.water` ("Includes {amount} in {count} bags"), the same for `food` and `petFood` |
| `settings` | `locations.row` ("Locations and go-bags"), `locations.title`, `locations.sub`, `locations.atHome`, `locations.bags`, `locations.addBag`, `locations.bagSummary` ("{batches} · {target} for {people} · in the {place}"), `locations.foot`; `bag.title.edit`, `bag.title.new`, `bag.name`, `bag.keptIn`, `bag.flag`, `bag.flag.foot`, `bag.type.label`, `bag.type.home` ("Kept at home"), `bag.type.car` ("In the car"), `bag.people.title`, `bag.people.adults`, `bag.people.children`, `bag.people.inHousehold`, `bag.people.foot`, `bag.pets.one` / `bag.pets.many` / `bag.pets.sub`, `bag.target.title`, `bag.target.h24`, `bag.target.h72`, `bag.target.d7`, `bag.target.custom`, `bag.target.needs` (+ `.water`, `.food`), `bag.checklist.title`, `bag.checklist.preset` ("{source} · {count}"), `bag.checklist.none`, `bag.checklist.foot`, `bag.home.title`, `bag.home.switch`, `bag.home.footOn`, `bag.home.footOff`, `bag.weight.title`, `bag.stop`, `bag.stop.foot`, `bag.stop.confirm.*`, `bag.move.title`, `bag.move.button` ("Move {count, plural, …}"), errors `bag.error.people` |
| `inventory` | `scope.a11y`, `scope.bagLink` ("{bag}: {covered} of {target}"), `row.batchesHere` ("{here} of {total} batches"), `filter.inScope` |
| `expiring` | `scope.a11y`, `row.bagTag.a11y` ("In the {bag}") |
| `add` | `loc.bagTag` ("Bag · {target}"), `saved.bag.title` ("Added to the {bag}"), `saved.bag.cover` ("{bag}: {before} → {after} of {target}"), `saved.bag.detail.*` (water/food/limit sentences), `saved.home.bagCounts` ("The {bag} counts in home cover"), `saved.scanNextInto` ("Scan next into {bag}") |
| `item` | `batch.moveToBag`, `batch.inBag.a11y` |
| `onboarding` | `prefs.goBag.label` ("Do you keep a go-bag?"), `prefs.goBag.sub` |
| `kitReview` | `check.bag.sub` ("Kit {met} of {total} · {covered} of {target} · {count} to rotate") |
| `notifications` | `group.inBag` (plural with `{bag}`), `kitReview.bodyWithBags` (plural with `{bag}`) |
| `pdf` | `header.bag` ("{bag}: {covered} of {target} · Water {water} · Food {food} · Kit {met} of {total}"), `table.bagHeading` ("{bag} (bag)", "· {place}"), `bag.missing` ("Missing from the {bag} kit: {items}") |
| `presets` | `pt.kitName` ("ANEPC kit"), `custom.kitName` ("Basic kit"), `pt.kitBasedOn` ("Based on ANEPC's 'kit de emergência'.") — item labels reuse `essentials.<id>.label` |

Reference wording, en / pt-PT (Dashboard-PT note): "At home | Go-bag" / "Em casa | Mochila de emergência"; "Car kit" / "Kit do carro"; "Covered for 8 hours" / "Coberto para 8 horas"; "Do you keep a go-bag?" / "Tem uma mochila de emergência?". The seeded name stays `locations:goBag`.

---

## G 11. Tests

**Unit, domain** (`domain/bag.test.ts`): every row of G 4 (B1–B20, C1–C6) as a named test; `bagUnit` boundaries (167 → hours, 168 → days, 180 → hours); `people = null` follows a household change (2 + 1 → 3 + 1 gives 36 L); `limiting` ties (water = food → `['water', 'food']`); expired bag batch → `notCounted` `expired` and not in hours, but still in weight; kit `checklist = 'none'` → `kit = null`; `homeContribution` with two bags ("in 2 bags").

**Property tests** (fast-check): `hoursOfCover` never rounds up (`hours × perDay ≤ stock × 24 < (hours + 1) × perDay`); bag readiness is monotone in each stock; **with every bag counting, `computeHomeReadiness` equals the v1 `computeReadiness` on all batches**; with bags not counting, home stock + Σ non-counting bag stock = total stock; `fullG ≥ packedG`; `knownProducts + unknownProducts` = products with a live batch in the bag; `liftV1toV2` is idempotent and never drops a row.

**Migration** (`data/migrations/migrations.test.ts`, §6.2 rule 6): a v1 database built from Appendix A opens as v2: four locations have every default; `loc_go_bag` flagged; a renamed `loc_go_bag` and a tombstoned one are not; no `updatedAt` changed; no change-log row; home readiness before = after (B20). A v1 export and a v1 snapshot import and restore to the same rows. A v3 file is rejected.

**Data / operations:** `saveLocation` defaults by type; `setBagFlag` keeps fields; `moveUnits` split, merge, events and Undo; deleting a bag with batches is refused; `completeOnboarding` flags or creates the bag in one transaction.

**Import (T18 fixtures):** each new I5 row of G 6 in both rules; the preview footer line.

**Notifications:** planner keys and ids unchanged for Appendix B versus the same batches in non-bag locations; grouped body with the bag sentence; kit-review body with one and two bags; budget 60 with 80 batches of which 30 are in two bags, kit review still pinned.

**Component / page** (Testing Library): Dashboard switch hidden with no bag, shown with one; segment overflow at 4 and 6 bags; bag view with fixture B shows "Covered for 8 hours", "of the 72-hour target", "3 L of 27 L", "24 L short", "2,700 of 16,200 kcal", "Packed: about 3.6 kg", "3 of 11"; At home water meter note "Includes 3 L in the Go-bag"; Bag setup type switch flips `countsTowardHome`; pets row hidden without pets.

**End to end** (Playwright, §17): (1) onboarding with "Do you keep a go-bag?" on → Dashboard-Empty shows the switch; (2) fixture B → Go-bag view 8 of 72 hours; add 6 × Água 0.5 L Jun 2027 into the bag from "Scan next into Go-bag" → "Go-bag: 8 → 12 hours of 72" and "Home water: 5.2 → 5.5 days"; (3) Bag setup: switch Home cover off → home 4.9 days; (4) add a Car kit, "Move items from home" 2 bottles → Undo restores; (5) Inventory and Expiring scopes (At home hides bag items, bag tag visible under All); (6) offline: all of the above with `setOffline(true)`; (7) pt-PT: "Em casa | Mochila de emergência" fits at 360 px without truncation; (8) export → delete all → import restores the bags; import a v1 export file.

**Overflow and screenshots:** add the bag views, Bag setup, Settings › Locations and Saved-into-bag to `overflow.spec.ts` (pseudo-locale and `de`) and to the screenshot set `tests/screenshots/t35/` (iOS and Material, light and dark, en and pt-PT: Dashboard At home with the switch, Dashboard Go-bag, empty Car kit, Bag setup, Locations, Inventory scoped, Saved into bag, Print sheet page 1). Desktop: Dashboard with the switch in `headerEnd` at 1440 and 1024. axe-core on every new screen.

---

## G 12. Differences from the canvas (decided here or by the owner)

| Canvas | Spec | Why |
|---|---|---|
| Kit line "Battery radio" | "Radio" | ANEPC says "Rádio" (already the preset label, docs/presets.md) |
| "Torch with spare batteries" | "Torch" | ANEPC says "lanterna"; spare batteries are not in the source |
| "Cash in small notes and coins" | "Cash" | ANEPC says "Dinheiro" |
| "Hygiene items", "Emergency contacts" | "Personal hygiene products", "Family and friends' contacts" | ANEPC wording ("Produtos de higiene pessoal", "Contacto de familiares e amigos") |
| Pets: one switch per pet ("Dog · Adds 1 L water a day") | one "Include pets" switch; adds pets' water **and food** | Owner decision Q19 |
| No bag type | `bagType` home / car, setting the `countsTowardHome` default | Owner decision Q22 (needs a drawn control: G 8.2 item 3) |
| Weight row on the 3-person Hall bag shows the split advice | No advice at 72 h (about 27.6 kg full ≤ 30 kg); shown at 7 days | Owner decision Q20: over about 10 kg **per person the bag is for** |
| Missing kit rows "radio, whistle, cash, 5 more" | first three missing in kit order (medication, hygiene, clothes) | deterministic order; the canvas order was illustrative |
| Car kit food 12,000 kcal for 2 adults | same | — |

The Bag setup additions (type control, single pets switch, weight row), the Dashboard weight block with the split suggestion and the ANEPC labels are drawn in the design pass of 26 Nov 2026 (G 8.9; artboards 29, 33–36 revised, 72–74 new). The onboarding sub-line is still not drawn.

---

## G 13. Owner decisions, 26 Nov 2026

Recorded in §20 as Q19–Q25.

1. **Pets (Q19):** a bag does not count pets by default; per bag "Include pets" (off) adds the household pets' water and food to the bag's target.
2. **Weight (Q20):** show the estimated weight (water 1 kg/L, item masses where known, "about"); over about 10 kg per person the bag is for, a calm suggestion to split into one bag per person; advice only. Unknown masses: G 3.6 rule 1.
3. **Checklist (Q21):** (a) the fire extinguisher is in the home checklist only because the official source lists it — it does (S1 Q4 "bem como um extintor", re-read 26 Nov 2026, `docs/presets.md`), so it stays; (b) kit items in a bag whose `countsTowardHome` is on tick the matching home checklist line.
4. **Car kit (Q22):** `bagType` home / car; `countsTowardHome` defaults on / off and can be changed either way.
5. **Kit list (Q23):** verified against ANEPC (`docs/presets.md`, "Go-bag kit").
6. **No placeholder UI (Q24).**

---

## G 14. Task contract — T35 Go-bag

Built on branch `gobag` (26 Nov 2026) with the owner answers below; where the artboards of G 8.9 differ from this contract's older text, the artboards win (owner answer 2).

- **Model:** data model, migration and notifications are judgment-heavy (Opus per `CLAUDE.md`); the screens can be split off to a Sonnet task once the domain and data parts are merged. Design pass first (Fable): draw the G 8.2 additions and the weight row variants on the canvas row "Home and go-bag".
- **Owns:** `domain/bag.ts` (+ tests), the `Location` and `CountryPreset` additions in `domain/types.ts`, `domain/validation.ts` (locations), `data/schema.ts` (`STORES_V2`, `SCHEMA_VERSION = 2`), `data/db.ts` (version 2), `data/migrations/rows.ts` (`ROW_MIGRATIONS[2]`), `data/seed.ts` (v2 defaults), `data/operations` (`saveLocation`, `setBagFlag`, `moveUnits`, `addStock` bag cover, `completeOnboarding`), `presets/pt.ts` and `presets/custom.ts` (`kit`, provenance), `services/exportImport/schema.ts` and `docs/export-format.schema.json`, the bag parts of `domain/importMerge.ts`, `domain/reminders.ts` text inputs and `locales/*/notifications.json`, the new keys of G 10 in all ten locales, `tests/fixtures/sample-household-bag.ts` (Appendix B), and the bag additions to the pages of T7, T8, T9, T10, T11, T12, T13, T16 and T19 listed in G 8–G 9 (coordinate with the owners if those tasks are open).
- **Implements:** G 2–G 10.
- **Consumes:** §8.1–8.12 functions, §8.6 merge, `refill`'s split, the write path, the scheduler, `PdfService`, `useLayout` and the `headerEnd` slot (desktop).
- **Accept:**
  1. G 4 rows B1–B20 and C1–C6 are named unit tests asserting the exact values; property tests of G 11 pass; `domain/` coverage stays ≥ 95 %.
  2. Migration tests of G 11 pass, including B20 (home figures unchanged by the upgrade), no `updatedAt` bump and no change-log rows; v1 export and snapshot import; v3 rejected.
  3. With fixture B the app shows, in en and pt-PT, iOS and Material: Dashboard At home "Covered for 5 days", "Includes 3 L in the Go-bag"; Go-bag view "Covered for 8 hours", "of the 72-hour target", "3 L of 27 L", "24 L short", "2,700 of 16,200 kcal", "13,500 kcal short", "Packed: about 3.6 kg", "Kit checklist 3 of 11"; adding 6 × 0.5 L into the bag gives "Go-bag: 8 → 12 hours of 72" and "Home water: 5.2 → 5.5 days".
  4. Home cover off → home water 4.9 days and the home checklist loses first-aid kit, torch and documents; a car kit's packed kit items never tick the home checklist.
  5. Weight: unknown-mass items are counted and named, never guessed; the split row appears exactly when `fullG > 10 kg × adults`, adults ≥ 1 and people ≥ 2 (B15 yes, B16 yes, C4 no), and a dismissed one comes back when the bag's people or target change.
  6. Scope: switch and filters appear only with a live bag; At home excludes every bag; overflow rules at 4 and 6 bags; pt-PT segments fit at 360 px; desktop switch sits in `headerEnd` with nothing else moving.
  7. Export/import: schema version 2, I5 rows of G 6 tested in both rules; CSV unchanged.
  8. Notifications: keys and ids unchanged; budget 60 holds with bag batches; kit-review body mentions the bags; in-progress kit reviews survive the upgrade.
  9. Print: bag header line, bag table heading, bag kit gaps; fixture B tables 16 / 4 / 6 / 1.
  10. Offline: every bag feature works with no network (e2e flow 6). No placeholder or "coming soon" UI; no new network call (§15 unchanged); all strings in all ten locales; parity test green; lint, type-check, tests and build green; budgets of §18.1 hold.

---

## Appendix B. Go-bag fixture (`tests/fixtures/sample-household-bag.ts`)

Appendix A (§ Appendix A of `architecture.md`) with these changes, which follow the canvas note of row "Home and go-bag" and keep the home totals (52,500 ml, 32,480 kcal):

| Change | Rows |
|---|---|
| `loc_go_bag` is a bag | `isBag: true`, `bagType: 'home'`, `keptIn: 'Hall, by the front door'`, `targetHours: 72`, `people: null`, `includePets: false`, `countsTowardHome: true`, `checklist: 'preset'`; other locations: v2 defaults |
| Rows 3 and 4 replaced | **Água 0.5 L** (Water, bottle, 500 ml): 5 · Pantry · 2027-06-30 (month); 6 · Go-bag · 2027-06-30 (month). Water: 20,000 + 27,000 + 2,500 + 3,000 = 52,500 |
| New product | **Barras energéticas 50 g** (Food, bar, `massG` 50, `kcalPerUnit` 225; 225 kcal is the canvas figure, the mass is fixture data): 12 · Go-bag · 2026-12-20 (day) → 2,700 kcal, 26 days, bucket `d30` |
| Food kept at 32,480 | Leite UHT second batch 4 → **2** (−940); Bolachas Maria second batch 3 → **1** (−1,760); total −2,700 |
| New product | **Cópias de documentos** (Tools & other, unit, `essentialId: 'documents'`): 1 · Go-bag · no expiry |
| Essential links | Kit de primeiros socorros `essentialId: 'firstAidKit'`; Lanterna `essentialId: 'torch'` |
| Moved | Fósforos: Go-bag → **Pantry** |

Totals: **21 products, 27 batches** (Pantry 16, Garage 4, Go-bag 6, Bathroom 1); Go-bag batches: Água 0.5 L, Barras energéticas, Kit de primeiros socorros, Pilhas AA, Lanterna, Cópias de documentos. Expiring header "9 batches to act on in the next 90 days" (Appendix A's 8 plus Barras energéticas); tab badge still 3.

## Owner decisions on the open questions (26 Nov 2026)

1. **Split suggestion:** only **adults** count as people who carry the bag. The suggestion shows
   when the estimated weight with water filled to target is over 10 kg per adult the bag is for.
   For the canvas example (Hall bag, 27.6 kg, 2 adults: 13.8 kg each), the suggestion shows.
2. **Upgrade:** when an existing user upgrades, the seeded "Go-bag" location becomes a bag
   automatically, as specified, but only if it still exists and has not been renamed.
3. **Design pass before the build:** the bag type control (home bag or car kit), the
   "Include pets" switch and the weight row with the split suggestion get a short design pass
   on the canvas first.

## Owner answers to the design pass's open questions (26 Nov 2026)

All recommendations of the design pass were accepted.

1. **A dismissed split suggestion comes back** when the bag's people or target change (G 3.6 rule 6, G 8.9 item 6).
2. **The artboards win** over older spec text; G 3.6, G 10 and G 14 are updated to match (B15 now shows the suggestion; G 10 carries the artboard copy).
3. **Pets row:** titled "Include pets", with the pet's name (else its type, or "2 pets") in the sub-line.
4. **Kit gaps** are listed in kit order (G 3.5, G 8.9 item 7).

### As built (T35, 26 Nov 2026)

- Dexie `SCHEMA_VERSION = 2`; export `schemaVersion` 2, `formatVersion` 1. Version 3 is left to the label check.
- The go-bag photograph of the photo-tile spec (PR #52, `goBag-320.webp`) fills the bag card (72 px) and the empty bag (160 px).
- A product shows under a list scope only with a batch in it; a placeholder (no batch anywhere) is At home, never in a bag.
