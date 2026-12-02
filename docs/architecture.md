# MyPrepstock v1: architecture and data-model spec

Status: T1 deliverable, 24 Nov 2026. Every implementation brief (T2–T30) is written from this document.

**How to read it.** Sections are numbered and rules inside them are numbered, so a brief can say "implement §8.5". Type names refer to [`app/src/domain/types.ts`](../app/src/domain/types.ts) and the store list to [`app/src/data/schema.ts`](../app/src/data/schema.ts); those two files and this document must stay consistent. Decisions are recorded in [`docs/adr/`](adr/). Owner decisions are marked **[Owner decision, 24 Nov 2026]** and collected in §20.

**Reference date.** All worked examples use the canvas sample household on **24 Nov 2026**: 2 adults, 1 child, 1 dog, a 7-day target, and the inventory in Appendix A.

Contents: 1 Principles · 2 Repository layout · 3 Module boundaries · 4 Data model · 5 Units and dates · 6 Dexie schema · 7 Sync readiness · 8 Domain rules · 9 Add flow · 10 Services · 11 State and data flow · 12 Theming · 13 Illustrations · 14 i18n · 15 Network inventory · 16 States catalogue · 17 Testing · 18 Budgets · 19 Task contracts · 20 Open questions · Appendix A Sample data

---

## 1. Overview and principles

MyPrepstock is one TypeScript web app (Ionic 8, React, Vite; [ADR-0004](adr/0004-ionic-react.md)), packaged with Capacitor 8.6.x for iOS and Android and deployed as an installable PWA. There is no backend in v1. The confirmed stack is used without deviation; the added details are listed in [ADR-0008](adr/0008-stack-refinements.md).

| # | Principle | What it means for the code |
|---|---|---|
| P1 | **Offline first** | Every feature except a new-barcode lookup works with no network. The database is on the device (IndexedDB through Dexie 4). No screen waits on the network; a lookup has a 4 s UI deadline (§10.2). All assets (fonts, the scanner `.wasm`, illustrations, translations) are bundled. |
| P2 | **Private** | The only network call is a barcode lookup to Open Food Facts (§15), and it has an off switch. No analytics, no crash reporting, no remote fonts or images, no account. |
| P3 | **No Google** | No Firebase, Play Services, FCM, ML Kit or Play Billing in the Android build. CI fails if `com.google.android.gms`, `com.google.firebase`, `com.google.mlkit` or `com.android.billingclient` appears in the Android dependency tree (T3). |
| P4 | **Translated** | No user-facing string in code. `en` and `pt-PT` are added in the same change (§14). |
| P5 | **Accessible** | WCAG 2.1 AA. Status is never shown by hue alone. Touch targets are 44 px (iOS) and 48 px (Android). Text scales to 200 % (§18.2). |
| P6 | **Sync-ready, not synced** | UUIDv7 ids, `updatedAt`, tombstones and an append-only change log (§7). No sync code in v1. |
| P7 | **No secrets** | The app stores no secret. Nothing in the repo or CI holds a signing key or token. |
| P8 | **Native feel** | Ionic adaptive components: iOS mode on iPhone, Material mode on Android. No placeholder features. |

---

## 2. Repository layout

Decision record: [ADR-0001](adr/0001-repository-layout.md).

```
/
├── app/                    the app: its own package.json, lockfile, tooling
│   ├── android/            Capacitor Android project (created by T3, committed)
│   ├── ios/                Capacitor iOS project (created by T3, committed)
│   ├── public/             manifest.webmanifest, icons, fonts/
│   ├── src/                see below
│   ├── tests/e2e/          Playwright specs
│   ├── tests/fixtures/     sample-household.ts (Appendix A), OFF responses, export files
│   ├── capacitor.config.ts
│   ├── index.html
│   └── vite.config.ts
├── site/                   marketing site (another session owns it; never touched by app tasks)
├── docs/                   architecture.md, adr/, design/, plan/, release/
├── .github/workflows/      CI: app-ci.yml, android-release.yml
└── zapstore.yaml, CHANGELOG.md, LICENSE, …
```

Reasons: `app/` and `site/` have unrelated dependencies and deploy to two Vercel projects, each with its own root directory. Capacitor expects `ios/` and `android/` beside `capacitor.config.ts`, so they sit inside `app/`. There is no monorepo tool: two folders with two `package.json` files are enough.

### 2.1 `app/src` tree

```
app/src/
├── main.tsx                     entry: creates services, mounts <App>
├── App.tsx                      IonApp, router, providers, start-up gate (restore → onboarding → tabs)
├── routes.ts                    route path constants
├── domain/                      PURE. No I/O, no Date.now(), no imports outside domain/
│   ├── types.ts                 all entity and value types (written by T1)
│   ├── dates.ts                 LocalDate maths (§5.2)
│   ├── units.ts                 metric canonical ↔ display (§5.1)
│   ├── readiness.ts             §8.1–8.3
│   ├── expiry.ts                §8.4, due dates, buckets
│   ├── stock.ts                 §8.5 use plan, §8.6 merge rule, §8.7 usual place
│   ├── water.ts                 §8.8 self-filled containers
│   ├── product.ts               §8.9–8.10 defaults, missingDetails, effective kcal
│   ├── essentials.ts            §8.11 checklist status
│   ├── kitReview.ts             check list, next review date
│   ├── reminders.ts             §10.3 pure planner: data → PlannedReminder[]
│   ├── addFlow.ts               §9 reducer and step order
│   ├── importMerge.ts           §10.5 classify + merge (pure)
│   ├── validation.ts            entity invariants (§4), used by repositories and import
│   └── barcode.ts               normalise + checksum
├── data/                        Dexie. The only place that imports `dexie`
│   ├── schema.ts                store declaration (written by T1)
│   ├── db.ts                    Dexie instance, versions, upgrade functions
│   ├── ids.ts                   newId() (UUIDv7), deviceId
│   ├── clock.ts                 Clock interface: now(), today()
│   ├── write.ts                 the single write path: stamps, change log, validation (§7.2)
│   ├── seed.ts                  built-in categories, seeded locations, default settings
│   ├── repositories/            household, pets, settings, categories, locations, products,
│   │                            batches, stockEvents, kitReviews, scanCache, pendingLookups,
│   │                            reminders, meta  (one file each) + index.ts
│   ├── operations/              multi-table transactions: addStock, useStock, undo, refill,
│   │                            moveBatch, editBatch, expiringAction, deleteAllData, applyImport
│   ├── queries.ts               read models used by screens (§11.2)
│   ├── live.ts                  observe(query, callback): liveQuery wrapper for services and ui/hooks
│   └── dump.ts                  readAll(): ExportFileV1['data'], replaceAll(data)
├── services/                    I/O behind interfaces (§10). Only *.native.ts imports @capacitor/*
│   ├── types.ts                 Services aggregate type
│   ├── index.ts                 createServices(platform) — the composition root
│   ├── platform/                types.ts, platform.native.ts, platform.web.ts, platform.fake.ts
│   ├── scanner/                 types.ts, zxing.ts, scanner.web.ts, scanner.fake.ts
│   ├── off/                     types.ts, offClient.ts, http.native.ts, http.web.ts, rateLimiter.ts,
│   │                            mapProduct.ts, lookupQueue.ts, off.fake.ts
│   ├── notifications/           types.ts, scheduler.ts, backend.native.ts, backend.web.ts, backend.fake.ts
│   ├── backup/                  types.ts, snapshot.ts, files.native.ts, files.web.ts, files.fake.ts
│   ├── exportImport/            types.ts, exportJson.ts, exportCsv.ts, parseJson.ts, parseCsv.ts, schema.ts
│   ├── pdf/                     types.ts, inventorySheet.ts (lazy-loads pdfmake)
│   └── purchases/               types.ts, purchases.ios.ts, purchases.none.ts, purchases.fake.ts
├── presets/                     country presets as data: index.ts, pt.ts, custom.ts (T6)
├── i18n/                        index.ts, format.ts, locales/en/*.json, locales/pt-PT/*.json
├── ui/
│   ├── theme/                   tokens.css, ionic-map.css, material.css, fonts.css, appearance.ts
│   ├── illustrations/           registry.ts, ImageSlot.tsx, assets/ (T30)
│   ├── components/              shared: Meter, ExpiryBadge, OfflineIndicator, Stepper, SummaryChips,
│   │                            GroupedList, UndoToast, EmptyState, QuantityText, PinnedBar …
│   ├── hooks/                   useLive.ts, useServices.ts, useReadiness.ts, useOnline.ts, useToday.ts …
│   └── pages/                   onboarding/, dashboard/, inventory/, item/, scan/, add/, expiring/,
│                                settings/, reminders/, kitReview/, exportImport/, support/
└── test/                        test helpers: fakeClock, makeDb (fake-indexeddb), builders
```

---

## 3. Module boundaries and dependency rules

### 3.1 Who may import whom

| Module | May import | Must not import |
|---|---|---|
| `domain/` | only other `domain/` files | everything else, including `dexie`, `@capacitor/*`, `react`, `i18next`. No `Date.now()`, `new Date()` without arguments, `Math.random()`, `navigator`, `window`. Time and ids arrive as arguments. |
| `presets/` | `domain/types` | everything else |
| `data/` | `domain/`, `dexie`, `uuid` | `services/`, `ui/`, `i18n/`, `@capacitor/*`, `react` |
| `i18n/` | `domain/types`, `i18next`, `i18next-icu`, `react-i18next` | `data/`, `services/`, `ui/` |
| `services/` | `domain/`, `data/`, `presets/`, `i18n/` (text of notifications and PDF), third-party libraries | `ui/`, `react` |
| `ui/` | `domain/`, `i18n/`, `presets/`, `services/types` and each service's `types.ts`, `data/queries` and `data/operations` **through `ui/hooks` only**, `@ionic/react`, `react` | `dexie` (except `dexie-react-hooks` inside `ui/hooks/useLive.ts`), `@capacitor/*`, service implementations |
| `main.tsx`, `App.tsx` | anything | — |

T2 enforces the table with ESLint (`eslint-plugin-boundaries` or `no-restricted-imports` per folder). A violation fails CI.

### 3.2 Platform isolation

1. `Platform = 'ios' | 'android' | 'web'`, read once in `main.tsx` from `Capacitor.getPlatform()`.
2. Each service is a TypeScript interface in `services/<name>/types.ts`. `createServices(platform)` picks the implementation:

| Service | iOS | Android | Web (PWA) |
|---|---|---|---|
| `PlatformService` | native | native | web |
| `ScannerService` | web (zxing-wasm in the WebView) | web | web |
| `OffClient` transport | `CapacitorHttp` | `CapacitorHttp` | `fetch` |
| `NotificationBackend` | native | native | in-app only |
| `SnapshotFiles` | Filesystem | Filesystem | none (no-op) |
| `PurchasesService` | `cordova-plugin-purchase` | none | none |
| share / save a file | Share + Filesystem cache | same | Web Share (files) or download link |

3. Only files named `*.native.ts` or `*.ios.ts` import `@capacitor/*` or `cordova-plugin-purchase`, and they import them dynamically (`await import(...)`) so the PWA bundle carries no native bridge code it cannot run.
4. `*.fake.ts` implementations are deterministic, in-memory, and used by integration tests and by Playwright (`?fake=scanner,off` query flags, read only in non-production builds).
5. UI reads capabilities, never the platform name: `services.platform.capabilities` (`systemNotifications`, `snapshotFiles`, `tips`, `donationLink`, `torch`, `openAppSettings`). The single exception is layout: `isPlatform('ios')` from Ionic decides tab bar versus navigation bar + FAB.

### 3.3 Storage interface

Screens and services never see Dexie. They use:

- **repositories** (`data/repositories`): `get`, `list`, `put`, `remove` per store, each going through `data/write.ts`;
- **operations** (`data/operations`): one function per user action that spans stores, each a single `rw` transaction;
- **queries** (`data/queries`): read models for screens.

All three take the database from `getDb()`; tests inject a `fake-indexeddb` instance. If the engine ever changes (ADR-0002), these three folders are rewritten and nothing else.

---

## 4. Data model

Types are in `domain/types.ts`. This section gives defaults, invariants and indexes. "Sync" in the tables means the row carries `SyncFields` (`id`, `createdAt`, `updatedAt`, `deletedAt`) and is exported.

General rules:

1. **Ids** are UUIDv7 strings, except the fixed ids listed below. Ids are never reused.
2. **Deleting** sets `deletedAt` (a tombstone). Rows are physically removed only by "Delete all data". Every query filters `deletedAt === null`.
3. **Quantities** are stored in canonical metric integers: millilitres, grams, kcal, counts (§5.1).
4. **Validation** runs in `domain/validation.ts` on every write and on every imported row. An invalid write throws `ValidationError(field, rule)`; it is a programming error in the app and a rejected row in an import.
5. Strings are trimmed; empty strings are stored as `null` for nullable fields.

> **Sync (1.x), not in v1.** Sync adds a writer field to every synced row, makes some fields derived and adds a `devices` store. The changes are summarised in §4.16 and specified in [`sync/spec.md`](sync/spec.md). Everything else in this section describes v1 and stays true with sync on.

### 4.1 Household (store `household`, one row, id `household`, sync)

| Field | Type | Default | Invariant |
|---|---|---|---|
| `adults` | int | 2 | 0–20 |
| `children` | int | 0 | 0–20; `adults + children ≥ 1` |

### 4.2 Pet (store `pets`, sync)

| Field | Type | Default | Invariant |
|---|---|---|---|
| `type` | `'dog' \| 'cat' \| 'other'` | `'dog'` | — |
| `name` | string \| null | null | ≤ 40 chars |
| `waterMlPerDay` | int, ml | `PET_DEFAULTS[type]` | 0–20000 |
| `foodGPerDay` | int, g | `PET_DEFAULTS[type]` | 0–10000 |
| `sortOrder` | int | next | — |

`PET_DEFAULTS`: dog 1000 ml and 250 g (canvas: "typical amounts for a medium dog"); cat 250 ml and 70 g; other 0 and 0. Changing the type of a card whose values still equal the old type's defaults replaces them with the new defaults. **[Owner decision, 24 Nov 2026]** the cat figures (Q7).

### 4.3 Settings (store `settings`, one row, id `settings`, sync)

| Field | Type / unit | Default | Invariant |
|---|---|---|---|
| `targetDays` | int, days | 7 (preset) | 1–365. Onboarding offers 3 / 7 / 14 / Custom |
| `waterMlPerPersonPerDay` | int, ml | 3000 (preset) | 500–20000, multiple of 500 |
| `kcalPerAdultPerDay` | int, kcal | 2000 | 500–6000 |
| `kcalPerChildPerDay` | int, kcal | 1400 | 300–6000 |
| `alertThresholds` | 3 × `{days, enabled}` | 90 / 30 / 7, enabled | strictly descending, each 1–365 |
| `remindersEnabled` | boolean | false | true only after the user allowed reminders |
| `notificationTime` | `HH:mm` | `"09:00"` | 00:00–23:59, minute steps of 5 |
| `kitReviewEnabled` | boolean | true | — |
| `kitReviewIntervalMonths` | int | 6 | 1–24 |
| `waterRotationMonths` | int | 6 | 1–24 |
| `unitSystem` | `'metric' \| 'imperial'` | `'metric'` | display only (§5.1) |
| `language` | `'en' \| 'pt-PT'` | from device: `pt*` → `pt-PT`, else `en` | — |
| `appearance` | `'system' \| 'light' \| 'dark'` | `'system'` | — |
| `lookupEnabled` | boolean | true | — |
| `countryPresetId` | string | `'pt'` if device region is PT, else `'custom'` | must exist in `presets/` |
| `onboardingCompletedAt` | instant \| null | null | set once |
| `lastUsedLocationId` | id \| null | null | live location or null |

Choosing a country preset in onboarding or Settings copies `waterMlPerPersonPerDay` and `targetDays` from the preset into Settings; they stay editable. `language`, `appearance`, `remindersEnabled` and `notificationTime` are per-device preferences: a future sync must not propagate them (§7.4).

### 4.4 Category (store `categories`, sync)

Seven built-ins are seeded with fixed ids. They cannot be deleted; they can be renamed (`name` set, `nameKey` cleared).

| id | `nameKey` (EN text) | `role` | `illustrationId` |
|---|---|---|---|
| `cat_water` | `water` (Water) | `water` | `bottledWater` |
| `cat_food` | `food` (Food) | `food` | `cans` |
| `cat_medicine` | `medicine` (Medicine & first aid) | `other` | `firstAidKit` |
| `cat_light_power` | `lightPower` (Light & power) | `other` | `headlamp` |
| `cat_fuel_cooking` | `fuelCooking` (Fuel & cooking) | `other` | `stove` |
| `cat_pets` | `pets` (Pets) | `petFood` | `petFood` |
| `cat_tools_other` | `toolsOther` (Tools & other) | `other` | `toolbox` |

Custom categories: UUIDv7 id, `builtIn: false`, `name` required (1–40 chars, unique among live categories ignoring case), `role: 'other'`, `illustrationId: 'toolbox'`. Deleting a custom category moves its products to `cat_tools_other` in the same transaction.

### 4.5 Location (store `locations`, sync)

Seeded at first run with fixed ids so two devices agree: `loc_pantry`, `loc_garage`, `loc_go_bag`, `loc_bathroom` (`nameKey` `pantry`, `garage`, `goBag`, `bathroom`). User locations have UUIDv7 ids and a `name` (1–40 chars, unique among live locations ignoring case). A location with live batches cannot be deleted; the UI offers "move its batches to…" first. Deleting a location clears `usualLocationId` on products that pointed to it. **[Owner decision, 24 Nov 2026]** seeding these four (Q8).

**Go-bags (schema version 2, T35).** A location can be flagged as a bag (`isBag`) and then carries its own type (`home` / `car`), target in hours, people, pets switch, kit checklist and `countsTowardHome`. The fields, defaults, invariants, the v1 → v2 migration (the seeded, unrenamed Go-bag becomes a bag) and the bag readiness rules are specified in [`design/go-bag.md`](design/go-bag.md) (G 2–G 3), which is binding like this document. Home readiness (§8.2–8.3) and the home checklist (§8.11) count every non-bag location plus each bag whose `countsTowardHome` is on (G 3.1, G 3.4).

### 4.6 Product (store `products`, sync)

| Field | Type / unit | Default | Invariant |
|---|---|---|---|
| `barcode` | digits \| null | null | 8–14 digits; at most one **live** product per barcode (checked in the write transaction) |
| `name` | string | — | 1–120 chars |
| `brand` | string \| null | null | ≤ 80 chars |
| `categoryId` | id | — | live category |
| `kind` | `'standard' \| 'waterContainer'` | `'standard'` | `waterContainer` ⇒ `categoryId = cat_water`, `volumeMl > 0`, `barcode = null`, `unit = 'container'` |
| `unit` | `UnitId` | `'unit'` | `'custom'` ⇔ `unitLabel` non-null |
| `unitLabel` | string \| null | null | ≤ 20 chars |
| `volumeMl` | int ml \| null | null | 1–1 000 000 |
| `massG` | int g \| null | null | 1–1 000 000 |
| `kcalPerUnit` | int kcal \| null | null | 0–100 000 |
| `kcalPer100` | number \| null | null | 0–900 |
| `kcalBasis` | `'g' \| 'ml' \| null` | null | null ⇔ `kcalPer100` null |
| `usualLocationId` | id \| null | null | live location or null |
| `source` | `'off' \| 'manual' \| 'preset'` | — | `'off'` only if the name came from Open Food Facts |
| `needsDetails` | 0 \| 1 | computed | equals `missingDetails(product, category).length > 0 ? 1 : 0` (§8.10) |
| `suggestionState` | enum | `'none'` | `'available'` only if `scanCache[barcode].status = 'found'` |
| `petType` | `PetType \| null` | null | only meaningful when the category role is `petFood` |
| `essentialId` | string \| null | null | an `EssentialItem.id` of any preset |
| `notes` | string \| null | null | ≤ 2000 chars |
| `sizeSource`, `energySource` | `'off' \| 'user' \| 'label' \| 'preset' \| null` | null | schema version 3 (label check): where `massG`/`volumeMl` and `kcalPer100`/`kcalPerUnit` came from; `null` iff those values are null |
| `massKind` | `'net' \| 'drained' \| null` | null | only with `massG` (rule R4) |
| `checkedAt` | instant \| null | null | set when the user confirms the numbers; `null` = "Not checked yet" |
| `dismissedFlags` | flag ids | `[]` | plausibility flags the user kept |

The label-check fields, the per-barcode `labelCorrections` store (synced, id = barcode) and the rules R1–R13 are specified in [`design/label-check.md`](design/label-check.md) §3 and §5, which is binding like this document.

Indexes: `barcode`, `categoryId`, `needsDetails`, `essentialId`.

A product with no live batch is a **placeholder** (created by "Start from the recommended checklist", or left after its last unit was used). Placeholders stay in the inventory list with quantity 0 and are excluded from the "N products" count, the print sheet and every cover figure.

There are no product photos (owner decision with T30): the product tile shows the category illustration through `ImageSlot` (§13).

### 4.7 Batch (store `batches`, sync)

| Field | Type / unit | Default | Invariant |
|---|---|---|---|
| `productId` | id | — | existing product |
| `quantity` | int, units | — | ≥ 0; live batch ≥ 1 |
| `expiryDate` | `LocalDate \| null` | — | `month` precision ⇒ last day of its month; null ⇔ precision `none` |
| `expiryPrecision` | `'day' \| 'month' \| 'none'` | `'month'` | — |
| `locationId` | id | — | live location |
| `filledOn` | `LocalDate \| null` | null | non-null ⇔ product `kind = 'waterContainer'`; then `expiryPrecision = 'none'`; not in the future |
| `snoozedUntil` | `LocalDate \| null` | null | set by "Remind me in 7 days" to `today + 7` |

Indexes: `productId`, `locationId`, `expiryDate`, `filledOn`.

When an operation brings `quantity` to 0 the batch is tombstoned in the same transaction (quantity stays 0). Undo restores `quantity` and clears `deletedAt`. Among live batches of one product, no two share a merge key (§8.6); the add and edit operations keep this true by merging.

### 4.8 StockEvent (store `stockEvents`, sync) — the item History

One row per batch touched by a user action. Rows of one action share `groupId`. Indexes: `productId`, `batchId`, `groupId`, `occurredAt`.

| `type` | Written by | `quantityDelta` |
|---|---|---|
| `add` | add flow, Add batch, checklist | + added |
| `use` | Use button, "Used" swipe | − used |
| `replace` | "Replaced" swipe (the removal; the new stock is a separate `add`) | − removed |
| `donate` | More → Donate | − removed |
| `discard` | item detail → Remove batch; Edit item → Delete item (one per live batch) | − removed |
| `refill` | "Refilled today" on a self-filled batch | 0; `previousFilledOn` set |
| `move` | batch edit → location changed | 0; `previousLocationId` set |
| `adjust` | batch edit → quantity corrected | ± difference |
| `import` | import, for each batch inserted or changed | ± difference |

**Undo** (toast, 6 s): `operations/undo(groupId)` restores each batch to `quantityBefore` (and `filledOn`, `locationId`, `deletedAt = null`) and tombstones the group's events. Undo is refused (toast "Could not undo") if any touched batch has a later `updatedAt` than the event.

**Delete item** (`operations/deleteProduct(productId)`, Edit item → "Delete item", after a confirm that names the batch count and quantity): in one transaction the product and every live batch are tombstoned (batches with quantity 0, as above), each batch gets a `discard` event, and all share one `groupId`, which is returned. The product's tombstone and the group are remembered in `meta.deletedProducts` (device-local, entries older than a day are dropped) so that `undo(groupId)` can bring the product back even when it had no batch, and refuses (`changed`) if the product was written after the delete, its barcode now belongs to another live product, or its category is gone; a usual place that was deleted meanwhile becomes `null`. Undo then restores each batch as above. `labelCorrections` are per barcode and are not touched. Reminders follow the usual data-change reconcile (§10.3.4); the item screen asks for one at once. The item screen leaves without the "no longer here" notice and the Inventory screen shows "Deleted <name>" with Undo (`ui/components/DeletedItemToast`).

History lines (item detail) are live events of the product, newest first: "Added 12 bottles · Garage · expires 30 Nov 2027 · 12 Sep 2026", "Used 2 bottles · From the Pantry batch (oldest) · 3 Aug 2026".

### 4.9 ScanCacheEntry (store `scanCache`, key `barcode`, device-local)

One row per barcode ever looked up. `status: 'found'` rows never expire (they are what makes a rescan work offline). `status: 'notFound'` rows are trusted for 30 days, then the barcode may be looked up again. Not exported: the inventory itself carries name and barcode. Policy in §10.2.

### 4.10 PendingLookup (store `pendingLookups`, key `barcode`, device-local)

A barcode saved while offline (or when the lookup timed out), waiting for a retry. Index `nextAttemptAt`. Removed on success, on a definite "not found", when the product is deleted, when lookup is switched off, or after 6 failed attempts.

### 4.11 KitReview (store `kitReviews`, sync)

At most one row has `completedOn = null` (the review in progress; "Saved as you go"). `checkIds` is frozen when the review starts: `loc:<id>` for each live location in `sortOrder`, then `dates`, `waterRefill`, `lightPower`, `essentials`. With the four seeded locations that is 8 checks ("3 of 8 checks done"). `waterRefill` is omitted when there is no `waterContainer` batch.

- Next review date = `addMonths(anchor, kitReviewIntervalMonths)`, where `anchor` is the latest `completedOn`, or the local date of `onboardingCompletedAt` if no review was ever completed.
- Examples: last done 14 Sep 2026 → 14 Mar 2027. A review marked done on 24 Nov 2026 → 24 May 2027.

### 4.12 PlannedReminder and NotificationState (store `reminders`, key `key`; `meta['notificationState']`; device-local)

See §10.3. `reminders` is a cache of what the scheduler last planned; it can be dropped and rebuilt at any time.

### 4.13 ChangeLogEntry (store `changeLog`, key `++seq`, device-local)

See §7.3.

### 4.14 Meta (store `meta`, key `key`, device-local)

Key-value rows typed by `MetaValues`: `deviceId`, `initialisedAt`, `notificationState`, `snapshot` (`SnapshotMeta`), `lastExportAt`, `storagePersisted`, `offBackoffUntil`, `syncCursor`, `bagSplitDismissed`, `deletedProducts`, `shopping` (the shopping list's plan or shop mode, scope and queue size on this device, §4.17).

**Sync (1.x), not in v1:** adds `syncState` (on/off, household id, epoch, relay list, cursors, last sync, cached plan status; [`sync/spec.md`](sync/spec.md) SYNC-170). It holds no secret: on iOS and Android the keys are in secure storage, on the web in a separate wrapped-key database (SYNC-27).

### 4.15 CountryPreset and EssentialItem (static data in `presets/`, not stored)

Shape in `types.ts`. T6 supplies the Portugal values (`waterMlPerPersonPerDay`, the essentials list, the source title, URL and verification date) from official ANEPC guidance; this spec treats them as **inputs** and invents none. The canvas shows an 8-item list with "Battery radio" and "Whistle" among them. The `custom` preset has `countryCode: null`, `source: null`, 3000 ml, 7 days and a neutral essentials list that T6 proposes. From T35 each preset also has a `kit` list for go-bags (Portugal: the 11 non-food lines of the ANEPC "kit de emergência"; custom: its 6 linked essentials), sharing ids and labels with `essentials` ([`design/go-bag.md`](design/go-bag.md) G 3.5, sources in [`presets.md`](presets.md)).

### 4.16 Sync (1.x): data-model changes

**Not in v1.** Made by task S2 in one schema version (`SYNC_BASE`), all additive; binding text in [`sync/spec.md`](sync/spec.md) sections 6 and 8.

| Change | Rule |
|---|---|
| `SyncFields` gains `updatedBy: Id \| null`, the device that wrote this version. A row's **stamp** is `(updatedAt, updatedBy)`. | SYNC-91 |
| **Authored and derived fields.** Only authored fields are sent and merged. Derived, recalculated after every write and merge: `batches.quantity`, `batches.deletedAt`, `batches.mergedInto`, `batches.countCheck`; `products.mergedInto`, `products.needsDetails`; `kitReviews.mergedInto`. | SYNC-90 |
| **Batch quantity is the sum of its stock-event deltas.** A change of quantity writes an event and no new batch version. A sum of 0 tombstones the batch, a later positive sum revives it, a negative sum shows 0 and "Check the count". A one-time migration writes an `adjust` event where the stored quantity and the sum differ. | SYNC-98 to SYNC-100 |
| `mergedInto` (Product, Batch, KitReview): a derived pointer from a duplicate to its survivor (the lowest id). Live queries treat a row with `mergedInto` as not live. An edit that makes two batches share a merge key (§8.6 rule 7) writes only the edit; the fold is derived. | SYNC-103, SYNC-104, SYNC-106 |
| `Settings` gains `fieldStamps` and merges per field; `Household` merges as a whole row. The per-device fields (§4.3) are never sent. | SYNC-96 |
| `KitReview` gains `undone` beside `done`, so an untick survives a merge; while sync is on a review gets the extra check `recoveryCode`. | SYNC-111, SYNC-48 |
| Rows may carry `eraStamps`, used only when devices on different schema versions edit the same row (the sync form of the import rule "keep fields an older file predates"). | SYNC-95 |
| New synced store `devices` (id = `deviceId`): `name`, `platform`, `deviceKey`, `addedOn`, `lastSeenOn`, `removedAt`, `memberId`. | SYNC-160 |
| `ChangeLogEntry` gains `origin: 'local' \| 'remote' \| 'repair'`. | SYNC-117 |

### 4.17 ShoppingItem (store `shoppingItems`, sync, schema version 4)

The shopping list ([`design/shopping-list.md`](design/shopping-list.md), binding like this document; owner approval 2 Dec 2026). The list is **worked out, not stored**: water, food and pet-food gaps as whole packs, replacements for what is expired or due within the middle reminder threshold, buyable checklist and kit lines, and a bag's water and food on request are computed by `domain/shopping.ts` from the same rows as the Dashboard every time the list is shown. The store holds only what the user chose:

| Field | Type | Default | Invariant |
|---|---|---|---|
| `kind` | `'manual' \| 'product' \| 'auto'` | | never changes |
| `name` | string \| null | null | `manual`: 1–120 chars; else null |
| `categoryId` | id \| null | null | `manual` only; a live category or null (the aisle) |
| `productId` | id \| null | null | `product`: an existing product. `auto`: the pack choice of a `water_*`, `food_*` or `pet_*` line |
| `anyProduct` | 0 \| 1 | 0 | `auto` gap lines only ("Any water / food"; then `productId` is null) |
| `quantity` | int \| null | null | `manual`, `product`: 1–9,999 or null; `auto`: null |
| `replacesBatchId` | id \| null | null | `product` only (added from Expiring) |
| `checkedAt` | instant \| null | null | set by a tick ("in the basket") |
| `leftOut` | 0 \| 1 | 0 | `auto` only ("Not this trip") |

Ids: the user's own lines are UUIDv7; an `auto` row's id is its line id (`water_home`, `food_home`, `pet_<type>_home`, `rep_<productId>`, `ess_<essentialId>`, `water_<bagId>`, `food_<bagId>`), so two devices name a line the same way. An `auto` row exists only while it carries something; one that carries nothing is tombstoned, and a later write revives the same id. A bag's `water_<bagId>` / `food_<bagId>` rows are the request itself. When the list opens and on resume, `auto` rows whose line is no longer worked out and that are more than 24 hours old, and `product` rows whose product is gone, are tombstoned in one transaction; "Delete item" tombstones the product's rows. No index beyond the key (tens of rows, filtered in memory). Operations: `data/operations/shopping.ts`.

`EssentialItem` gains the static field `shop: boolean` (preset data, not stored): `false` for `documents`, `contacts`, `cash` and `clothes`, which are prepared rather than bought and are named under the list instead (owner, 2 Dec 2026).

---

## 5. Units and dates

### 5.1 Units

1. **Stored:** volume in millilitres, mass in grams, energy in kcal, counts as integers. No imperial value is ever stored.
2. **Input:** fields accept the display unit and convert on blur. Metric volume fields accept `ml` and `L`; mass fields `g` and `kg`.
3. **Display** (`domain/units.ts`, `formatVolume(ml, system)`, `formatMass(g, system)`):

| Quantity | Metric | Imperial |
|---|---|---|
| Volume < 1000 ml | `500 ml` | `16.9 fl oz` (÷ 29.5735) |
| Volume ≥ 1000 ml | litres, at most 1 decimal, trailing zero dropped: `1.5 L`, `70 L`, `52.5 L` | US gallons, 1 decimal: `13.9 gal` (÷ 3785.41) |
| Mass < 1000 g | `250 g` | `8.8 oz` (÷ 28.3495) |
| Mass ≥ 1000 g | `3 kg` | `6.6 lb` (÷ 453.592) |
| Energy | `32,480 kcal` | same |

4. Display values are **rounded half-up for stock and targets** and never feed back into calculations. "Days" figures are computed from canonical integers (§8.2) and are identical in both systems.
5. **[Owner decision, 24 Nov 2026]** "Imperial" means US customary units (Q6).
6. Counting units (`UnitId`) are translated with plurals: `units.bottle` → "bottle" / "bottles" / "garrafa" / "garrafas". `custom` shows `unitLabel` unchanged.

### 5.2 Dates and time zones

1. **Two kinds of time, never mixed.**
   - `LocalDate` (`YYYY-MM-DD`): expiry, fill, review and snooze dates. It is a calendar date with no zone. A carton that expires on 28 Nov expires on 28 Nov wherever the phone is.
   - `IsoInstant` (UTC): `createdAt`, `updatedAt`, `deletedAt`, `occurredAt`, `fetchedAt`. Used for ordering and sync only.
2. **Today** is `clock.today()`: the device's current local calendar date. `domain/` receives `today` as an argument. `ui/hooks/useToday` re-renders at local midnight and on app resume.
3. **Day arithmetic** uses the proleptic Gregorian calendar on the date parts only (implement with `Date.UTC(y, m - 1, d)`; never parse a `LocalDate` with `new Date(string)`):
   - `daysBetween(a, b)` = whole days from `a` to `b`. `daysBetween('2026-11-24', '2026-11-28') = 4`; `daysBetween('2026-11-24', '2026-10-31') = -24`.
   - `addDays(d, n)`.
   - `addMonths(d, n)`: same day number in the target month, clamped to its last day. `addMonths('2026-06-12', 6) = '2026-12-12'`; `addMonths('2026-08-31', 6) = '2027-02-28'`.
   - `lastDayOfMonth('2027-11') = '2027-11-30'`; `lastDayOfMonth('2028-02') = '2028-02-29'`.
4. **Expiry precision.**
   - `month`: the user picked a month. Stored `expiryDate = lastDayOfMonth(month)`, `expiryPrecision = 'month'`. Shown as "Nov 2027" in lists and chips, and as "Expires 30 Nov 2027" where a full date is shown (item detail, print sheet).
   - `day`: the user picked an exact day. Shown as "30 Nov 2027" everywhere.
   - `none`: `expiryDate = null`. Shown as "No expiry".
5. **A batch is expired** when `today > expiryDate`, i.e. `daysLeft < 0`. On the expiry date itself `daysLeft = 0` and the batch is "within 7 days".
6. **Time-zone changes and travel** do not alter stored dates. `today` follows the device zone, so `daysLeft` can shift by one while travelling; that is correct behaviour. Notifications are scheduled at local wall-clock time and re-planned on resume (§10.3), so they follow the device zone and daylight-saving changes. The scheduler stores the zone and offset it scheduled in and reschedules everything when they change (checked at start, on resume and every minute while the app is open).
7. **Clock set wrong:** `updatedAt` is forced to increase (§7.2); nothing else depends on instants.

---

## 6. Dexie schema and migrations

Decision record: [ADR-0002](adr/0002-dexie-with-snapshot-file.md). Database name `myprepstock`. Version 1 is declared in `data/schema.ts` as `STORES_V1`:

| Store | Dexie string | Kind |
|---|---|---|
| `household` | `id` | synced, single row |
| `pets` | `id` | synced |
| `settings` | `id` | synced, single row |
| `categories` | `id` | synced |
| `locations` | `id` | synced |
| `products` | `id, barcode, categoryId, needsDetails, essentialId` | synced |
| `batches` | `id, productId, locationId, expiryDate, filledOn` | synced |
| `stockEvents` | `id, productId, batchId, groupId, occurredAt` | synced |
| `kitReviews` | `id, startedOn` | synced |
| `changeLog` | `++seq, [table+recordId]` | local |
| `scanCache` | `barcode, fetchedAt` | local |
| `pendingLookups` | `barcode, nextAttemptAt` | local |
| `reminders` | `key, notificationId, fireAtLocal` | local |
| `meta` | `key` | local |

**Version 3** (label check and batches): `STORES_V3` = `STORES_V2` plus `labelCorrections: 'id'` (one synced row per barcode, its id is the barcode). The upgrade gives every product its number sources (`off` when the product came from Open Food Facts and the value equals this device's scan cache, else `user`), `massKind: null`, `checkedAt: null`, `dismissedFlags: []`, and every stock event `previousExpiryDate` / `previousExpiryPrecision: null`; `ROW_MIGRATIONS[3]` (`liftV2toV3`) lifts v2 files the same way (a file has no cache: an Open Food Facts product's size and per-100 energy count as `off`) and adds an empty `labelCorrections`. Like version 2 it bumps no `updatedAt`. Details: [`design/label-check.md`](design/label-check.md) §5, §6.5.

**Version 4** (the shopping list): `STORES_V4` = `STORES_V3` plus `shoppingItems: 'id'` (§4.17). The upgrade is additive: it creates the empty store and touches no existing row, bumps no `updatedAt` and writes no change-log row. `ROW_MIGRATIONS[4]` (`liftV3toV4`) adds an empty `shoppingItems` list to a v3 file, and `TABLE_SINCE.shoppingItems = 4` lets older files leave it out. Details: [`design/shopping-list.md`](design/shopping-list.md) SL 9.2.

**Version 2** (T35, go-bags): `STORES_V2` equals `STORES_V1` (no index change); its upgrade adds the bag fields to every `locations` row with `ROW_MIGRATIONS[2]` (`liftV1toV2`), the same transform that lifts v1 export files. The lift is deterministic, so it bumps no `updatedAt` and writes no change-log row (a refinement of §6.2 rule 3 for deterministic lifts). Details: [`design/go-bag.md`](design/go-bag.md) G 2.3.

Notes: `deletedAt` is not indexed (IndexedDB does not index `null`); live rows are filtered in memory, which is fine at this size (§18.1 budgets for 2,000 batches). Flags that need an index are `0 | 1`.

### 6.1 First run (`data/seed.ts`)

In one transaction, if `meta['initialisedAt']` is missing: write `deviceId` (UUIDv7), `initialisedAt`, the 7 categories, the 4 locations, default `settings` and `household` rows (with `onboardingCompletedAt: null`), default `notificationState` and `snapshot` meta. Seeded rows get `createdAt = updatedAt = '1970-01-01T00:00:00.000Z'` so that any real edit on any device wins a later merge.

### 6.2 Migration policy

1. `SCHEMA_VERSION` is an integer that only increases. Each release that changes stores, indexes or the meaning of a field adds `db.version(n).stores(STORES_Vn).upgrade(tx => …)` in `data/db.ts` and keeps every earlier `version()` call. Old `STORES_Vn` constants are never edited.
2. Upgrades are **additive where possible**: new optional field with a default, new store, new index. A field is never repurposed; a renamed field is copied then the old one removed in the upgrade function.
3. Upgrade functions are pure data transforms on rows; they do not call repositories and do not write the change log, except that they bump `updatedAt` on rows whose synced content changed.
4. **Before** opening a database whose stored version is lower than `SCHEMA_VERSION`, the app copies the newest snapshot file to `pre-upgrade-v<old>.json` (native only). If the upgrade throws, Dexie aborts the transaction and the old data is intact; the app shows the blocking "Could not update your data" screen (§16, E12) with Retry and Export.
5. If the stored version is **higher** than the code's (a downgrade), the app opens nothing and shows "This data was saved by a newer version" (E13).
6. Each version has a test that builds a version n−1 database from a fixture, opens it with the current code and asserts the result.
7. The export file carries `schemaVersion`. Import runs the same row transforms (`data/migrations/rows.ts`, shared with the Dexie upgrade functions) to lift older files; a file with a higher `schemaVersion` or `formatVersion` is rejected with "made by a newer version".
8. `blocked` / `versionchange` events (PWA open in two tabs): the old tab closes its connection and shows "Reload to finish the update".

---

## 7. Sync readiness

Nothing here talks to a server. It fixes the shapes a later sync needs so that v1 data never has to be migrated for it.

> **Sync (1.x), not in v1.** The sync that §7.4 anticipates is now specified in [`sync/spec.md`](sync/spec.md) (ADR-0010, ADR-0011). §7.1 to §7.4 describe v1 as built; §7.5 lists what the sync release changes in them. Where §7.4 and the sync spec differ, the sync spec governs for 1.x.

### 7.1 Ids

- `data/ids.ts` exports `newId(): Id`, UUIDv7 (RFC 9562) from the `uuid` package (`v7`), lower-case. Monotonic within a millisecond.
- Fixed ids (`household`, `settings`, `cat_*`, `loc_*`) are the same on every device, so singletons and seeds merge instead of duplicating.
- `deviceId` is a UUIDv7 created at first run and stored in `meta`. It is not an identifier of the person; it never leaves the device except inside an export file the user shares.

### 7.2 The single write path (`data/write.ts`)

Every write to a synced store goes through `write(tx, table, record, op)`:

```
now      = clock.now()
previous = tx.table.get(record.id)
record.createdAt = previous?.createdAt ?? now
record.updatedAt = max(now, previous ? previous.updatedAt + 1 ms : now)
if op == 'delete': record.deletedAt = record.updatedAt        // tombstone, row is kept
validate(table, record)                                        // domain/validation.ts
tx.table.put(record)
tx.changeLog.add({ table, recordId: record.id, op, at: record.updatedAt, deviceId })
```

Rules: the record write and the log entry are in the same transaction. Repositories and operations are the only callers. Nothing else calls `table.put`.

### 7.3 Change log

| Field | Meaning |
|---|---|
| `seq` | auto-increment; the device-local order of writes |
| `table`, `recordId` | which row changed |
| `op` | `'put'` (created or updated) or `'delete'` (tombstoned) |
| `at` | the row's `updatedAt` after the write |
| `deviceId` | this device |

Semantics:

1. **Append-only.** Entries are never updated. They say *that* a row changed, not *what* changed: the log is a list of dirty rows, and the row itself is the state.
2. **Pruning.** At start-up, if the log has more than `CHANGE_LOG_MAX_ENTRIES` (5,000) rows, the oldest are deleted. This is safe: a device with `syncCursor = null` does a full-state first sync.
3. The snapshot writer uses `seq` to know whether anything changed since the last file (`SnapshotMeta.lastSeq`).

### 7.4 What a future sync would consume

1. **Push:** entries with `seq > meta.syncCursor`, de-duplicated by `(table, recordId)`; for each, the current row is sent whole. Then `syncCursor` advances.
2. **Merge:** per row, last writer wins on `updatedAt`; ties broken by the greater `deviceId`. A tombstone is a write like any other.
3. **Batches** are the one place where LWW loses information (two devices each use one can). A sync design may replay `stockEvents` (which are immutable apart from Undo) to rebuild quantities; that is why events store `quantityDelta` and a `groupId`.
4. **Per-device fields** (`language`, `appearance`, `remindersEnabled`, `notificationTime`, `lastUsedLocationId`, `onboardingCompletedAt`) and all local stores are excluded.
5. **Uniqueness after merge:** two devices may create a product for the same barcode, or two batches with the same merge key. A sync must run the product de-duplication of §10.5 rule I3 and the batch merge of §8.6.

### 7.5 Sync (1.x): what changes in this section

**Not in v1.** Rule numbers are those of [`sync/spec.md`](sync/spec.md).

1. **Write path (§7.2).** `write` also sets `updatedBy = deviceId`. Recomputing a derived field (a batch's quantity, liveness or `mergedInto`) writes neither a stamp nor a change-log entry (SYNC-90, SYNC-98). Rows applied from another device go through the same path, keep their own stamp, and are logged with `origin: 'remote'` so they are not published back (SYNC-117).
2. **Change log (§7.3).** Still a list of dirty rows. Pruning (rule 2) may freely delete entries at or below `meta.syncCursor`; if it has to delete an unpublished entry, the device sets `checkpointDue` and its next publish is a full copy (SYNC-86).
3. **Push (§7.4 rule 1)** becomes a journal of encrypted segments per device plus periodic checkpoints (SYNC-68 to SYNC-79).
4. **Merge (§7.4 rule 2).** Last writer wins on the stamp `(updatedAt, updatedBy)`, whole row, for pets, categories, locations, products, label corrections, devices and the household row; per field for settings (SYNC-93 to SYNC-96). A row stamped more than 24 hours in the future is held, not applied (SYNC-92).
5. **Batches (§7.4 rule 3).** Decided: quantity is the sum of stock-event deltas; events are merged as a set and Undo tombstones them (SYNC-97 to SYNC-101).
6. **Uniqueness (§7.4 rule 5).** Duplicate products and batches are folded by a derived `mergedInto` pointer to the lowest id; duplicate category and location names, and rows left pointing at something deleted, are fixed by deterministic repairs (SYNC-103 to SYNC-108).
7. **A device with data that joins a household** chooses between taking the household's data and adding its own items (SYNC-114).

---

## 8. Domain rules

All functions are pure and live in `domain/`. Inputs are plain arrays of **live** rows plus `today`. Every worked example below is an assertion T5 must turn into a unit test, using `tests/fixtures/sample-household.ts` (Appendix A). The arithmetic was checked by script (see the T1 report).

Integer maths only: water in ml, food in kcal, pet food in g. Convert to litres or kg for display, never before dividing.

### 8.1 Daily needs and targets

```
people          = household.adults + household.children
waterPerDayMl   = people × settings.waterMlPerPersonPerDay + Σ pets.waterMlPerDay
kcalPerDay      = adults × settings.kcalPerAdultPerDay + children × settings.kcalPerChildPerDay
petFoodPerDayG[type] = Σ foodGPerDay of pets of that type
target          = perDay × settings.targetDays            (for each of the three)
```

| Example | Calculation | Result |
|---|---|---|
| Water a day | 3 × 3000 + 1 × 1000 | **10,000 ml = 10 L** |
| Water target | 10,000 × 7 | **70,000 ml = 70 L** |
| Food a day | 2 × 2000 + 1 × 1400 | **5,400 kcal** |
| Food target | 5,400 × 7 | **37,800 kcal** |
| Dog food a day | 250 | **250 g** (target 1,750 g) |

The dashboard prints the arithmetic: "3 people × 3 L + 1 dog × 1 L = 10 L a day", "2 adults × 2,000 + 1 child × 1,400 = 5,400 kcal a day". With no pets the pet term is omitted; with no children the child term is omitted.

### 8.2 Stock and "covered for X days"

A batch is **countable** when it is live, `quantity ≥ 1`, and not expired (`expiryDate === null || expiryDate >= today`). Self-filled water is always countable, also past its refill-by date (overdue water is still water; the Expiring list handles the nudge). **[Owner decision, 24 Nov 2026]** expired stock is excluded from cover (Q3).

```
waterStockMl = Σ over countable batches of products with category.role = 'water' and volumeMl ≠ null:
                 batch.quantity × product.volumeMl
foodStockKcal = Σ over countable batches of products with category.role = 'food' and unitKcal(product) ≠ null:
                 batch.quantity × unitKcal(product)
petFoodStockG[type] = Σ over countable batches of products with role = 'petFood', massG ≠ null,
                 and (product.petType = type, or product.petType = null and the household has exactly one pet type):
                 batch.quantity × product.massG

unitKcal(p) = p.kcalPerUnit                                   if not null
            = round(p.kcalPer100 × p.massG   / 100)           if kcalBasis = 'g'  and massG ≠ null
            = round(p.kcalPer100 × p.volumeMl / 100)          if kcalBasis = 'ml' and volumeMl ≠ null
            = null                                            otherwise

days(stock, perDay) = perDay = 0 ? null : floor(stock × 10 / perDay) / 10       // rounds DOWN to one decimal
short(stock, target) = max(0, target − stock)
met = stock ≥ target
```

`days` is not capped at the target. The meter fill is `min(1, stock / target)`.

| Example | Calculation | Result |
|---|---|---|
| Water stock | 2 × 10,000 + 18 × 1,500 + 1 × 500 + 1 × 5,000 | **52,500 ml = 52.5 L** |
| Water days | floor(52,500 × 10 / 10,000) / 10 = floor(52.5) / 10 | **5.2** (not 5.3) |
| Water short | 70,000 − 52,500 | **17.5 L** |
| Food stock | 6×470 + 4×880 + 5×1,750 + 3×600 + 3×3,500 + 6×465 + 10×230 | **32,480 kcal** |
| Food days | floor(32,480 × 10 / 5,400) / 10 = floor(60.148…) / 10 | **6.0** |
| Food short | 37,800 − 32,480 | **5,320 kcal** |
| Dog food | floor(3,000 × 10 / 250) / 10 | **12.0**, shown "12 days" |
| Água mineral alone (item detail) | 18 × 1,500 = 27,000; floor(270,000 / 10,000) / 10 | **27 L, 2.7 days** |
| Quantity-step hint, 12 bottles | 12 × 1,500 = 18,000; floor(180,000 / 10,000) / 10 | **18 L, 1.8 days** |
| After adding 12 bottles | 70,500; floor(705,000 / 10,000) / 10 | **7.0 days; 70.5 L of 70 L; met** |
| Atum, 10 cans then use 1 | 10 × 230 → 9 × 230 | **2,300 → 2,070 kcal** |

The per-unit kcal values in the food row are fixture values chosen so the canvas total holds (only Atum's 230 kcal is on the canvas). They are test data, not nutrition facts.

### 8.3 Overall cover, limiting factor, "not counted"

```
candidates = [water.days, food.days] ++ [p.cover.days for p in petFood if p.cover.days ≠ null]
coverDays  = null if water.days = null or food.days = null else min(candidates)
limiting   = every resource in candidates whose days = coverDays   // 'water' | 'food' | { petFood: petType }
headlineDays = floor(coverDays)                         // the big number: whole days, rounded down
filledDayCells = min(targetDays, headlineDays)          // the row of day cells
```

Example: `min(5.2, 6.0, 12.0) = 5.2`, limiting `[water]`. Headline "Covered for **5** days of your 7-day target"; sub-line "Water runs out first. Food would last 6 days." (`floor(6.0) = 6`). The Coverage rows show the one-decimal values "5.2 days" and "6.0 days" (always one decimal; pt-PT "5,2 dias"). If dog food were the lowest, the sub-line would read "Dog food runs out first." (pt-PT "A comida do cão acaba primeiro."). When several resources tie, the sub-line names them in the order water, food, pet food ("Water and food run out first."). A pet type with `days = null` (no daily food set) is not a candidate.

Owner decisions (24 Nov 2026): the headline shows whole days while `coverDays` stays at one decimal (Q1); **pet food is part of the household and can limit the headline** (Q2).

**Not counted.** `notCounted` lists each product that has at least one live batch and cannot be counted:

| Role | Condition | Reason | Row text |
|---|---|---|---|
| `water` | `volumeMl = null` | `noVolume` | "Not counted in water cover yet" |
| `food` | `unitKcal = null` | `noKcal` | "No kcal yet" |
| `petFood` | `massG = null` | `noMass` | — |
| `water`, `food`, `petFood` | every live batch is expired | `expired` | "Expired" |

Example: Mel 500 g and Barras de cereais have no kcal → "2 food items not counted · No kcal yet: Mel 500 g, Barras de cereais".

### 8.4 Due dates and expiry buckets

```
dueDate(batch, product, settings) =
    addMonths(batch.filledOn, settings.waterRotationMonths)   if product.kind = 'waterContainer'   → kind 'refill'
    batch.expiryDate                                          otherwise                            → kind 'expiry' (or 'none')
daysLeft = dueDate = null ? null : daysBetween(today, dueDate)

t1 > t2 > t3 = settings.alertThresholds[0..2].days            // defaults 90, 30, 7; the enabled switches are ignored here
bucket = 'none'     if daysLeft = null
       = 'expired'  if daysLeft < 0
       = 'd7'       if daysLeft ≤ t3
       = 'd30'      if daysLeft ≤ t2
       = 'd90'      if daysLeft ≤ t1
       = 'later'    otherwise
snoozed = batch.snoozedUntil ≠ null and today < batch.snoozedUntil
```

Bucket names are positional (`d7` = the smallest threshold) whatever the configured numbers. Section titles use the configured numbers ("Within 7 days").

| Batch (Appendix A) | Due date | `daysLeft` on 24 Nov 2026 | Bucket | Badge |
|---|---|---|---|---|
| Paracetamol 500 mg | 2026-10-31 | −24 | `expired` | "Expired" / "24 days ago" |
| Leite UHT, 2 cartons | 2026-11-28 | 4 | `d7` | "4 days" |
| Bolachas Maria, 1 pack | 2026-11-30 | 6 | `d7` | "6 days" |
| Jerrican 10 L, filled 2026-06-12 | 2026-12-12 (refill) | 18 | `d30` | "Refill 18 days" |
| Barras de cereais | 2026-12-15 | 21 | `d30` | "21 days" |
| Esparguete, 2 packs | 2026-12-31 | 37 | `d90` | "37 days" |
| Pêssego em calda, 1 can | 2027-01-31 | 68 | `d90` | "68 days" |
| Ração para cão | 2027-02-15 | 83 | `d90` | "83 days" |
| Kit de primeiros socorros | 2027-02-28 | 96 | `later` | "96 days" |
| Água mineral, Pantry | 2027-03-31 | 127 | `later` | "127 days" |
| Água mineral, Garage | 2027-11-30 | 371 | `later` | — |
| Atum em azeite | 2029-09-30 | 1,041 | `later` | — |

Derived figures:

- Expiring header: "8 batches to act on in the next 90 days" = count of unsnoozed batches in `expired`, `d7`, `d30`, `d90` = 1 + 2 + 2 + 3.
- Tab badge = `expired` + `d7`, unsnoozed = 1 + 2 = **3**. Hidden when 0.
- "Next after that" shows the first 5 `later` batches by due date.
- Inventory row badge = the bucket of the product's earliest due date; `later` shows the month ("Mar 2027"), `none` shows "No expiry".
- A snoozed batch leaves the `expired`/`d7`/`d30`/`d90` sections and the badge count until `snoozedUntil`; its inventory badge is unchanged.
- "X of Y" in a row ("2 of 5 packs") = batch quantity of product total.

### 8.5 Oldest-first selection (Use)

```
useOrder(batches of one product) = sort live batches by
    1. dueDate ascending, null last         (expiry date, or refill-by date for self-filled water)
    2. createdAt ascending
    3. id ascending
planUse(batches, n):                         // 1 ≤ n ≤ Σ quantity; the stepper enforces the range
    for b in useOrder(batches):
        take = min(b.quantity, n); if take > 0: emit { batchId: b.id, take }; n −= take
```

The first batch in `useOrder` carries the "Use first" label. The same order drives the Expiring screen's "Use oldest first" list (all batches, by due date).

Examples with Água mineral 1.5 L (Pantry 6, due 2027-03-31; Garage 12, due 2027-11-30):

| Use | Plan | After |
|---|---|---|
| 1 | Pantry −1 | Pantry 5, Garage 12 |
| 6 | Pantry −6 | Pantry tombstoned, Garage 12 |
| 8 | Pantry −6, Garage −2 | Pantry tombstoned, Garage 10 |

`operations/useStock` applies the plan, writes one `use` event per line with a shared `groupId`, and returns the `groupId` for Undo. Helper text: "Taken from the oldest batch first: Pantry, expires 31 Mar 2027."

### 8.6 The batch merge rule

```
mergeKey(b) = (b.productId, b.expiryDate, b.locationId, b.filledOn)

decideMerge(liveBatchesOfProduct, incoming):
    match = the live batch with mergeKey equal to mergeKey(incoming)        // at most one exists (§4.7)
    if match: return { action: 'merge', batchId: match.id,
                       quantityBefore: match.quantity, quantityAfter: match.quantity + incoming.quantity }
    else:     return { action: 'create' }
```

1. `expiryDate` is the **effective** date (§5.2 rule 4), so precision is not part of the key.
2. A month-only answer equals the last day of that month, so it merges with an exact date on that day.
3. A mid-month exact date never merges with a month-only batch, because the dates differ.
4. "No expiry" (`null`) merges with "no expiry" in the same place.
5. Self-filled water merges only on the same `filledOn` and location: "each container keeps its fill date".
6. After a merge, `expiryPrecision` becomes `'day'` if either side was `'day'`, else it is unchanged. `snoozedUntil` is cleared.
7. The same rule runs when a batch is **edited** (date or location changed) and now collides with another batch: the edited batch is merged into the other and tombstoned.

Existing batch for all examples: Água mineral 1.5 L, Garage, `2027-11-30` (`month`), 12 bottles.

| Incoming (12 bottles) | Key match? | Result | Saved line |
|---|---|---|---|
| Nov 2027 (month), Garage | yes | merge, 12 → 24 | "Added to your Garage batch (Nov 2027): 12 → 24 bottles" |
| 30 Nov 2027 (exact), Garage | yes | merge, 12 → 24, precision becomes `day` | same |
| 15 Nov 2027 (exact), Garage | no | new batch | "New batch · Garage · 15 Nov 2027" |
| Nov 2027 (month), Pantry | no | new batch | "New batch · Pantry · Nov 2027" |
| Dec 2027 (month), Garage | no | new batch | "New batch · Garage · Dec 2027" |
| No expiry, Garage | no | new batch | "New batch · Garage · No expiry" |

### 8.7 The "usual place?" question

```
askUsualPlace = kind = 'known'
            and product.usualLocationId ≠ null
            and chosen locationId ≠ product.usualLocationId
```

- Asked once, inline on Saved: "Make Pantry the usual place for Água mineral 1.5 L?" with **Yes** and **Not now**.
- Yes → `product.usualLocationId = chosen`; confirmation "Pantry is now the usual place for this product."
- Not now, or leaving the screen → unchanged; "Garage stays the usual place."
- Never changed silently. The question reappears the next time the place differs.
- A product **without** a usual place (new product, or its location was deleted) gets `usualLocationId = chosen` on save without a question ("Next time this product goes here without asking").
- "Add batch" on item detail uses the add flow with `kind = 'known'`, so the same rule applies.

### 8.8 Self-filled water containers

1. One `Product` with `kind = 'waterContainer'`, `categoryId = cat_water`, `unit = 'container'`, `volumeMl` = container size (5, 10, 20 L or another value), no barcode.
2. One `Batch` per (fill date, location): `quantity` = number of containers, `filledOn`, `expiryPrecision = 'none'`.
3. Counted volume = `quantity × volumeMl`. Example: 2 × 10 L = **20 L** ("2 containers · 20 L · Garage"), "about 2.0 days of water" at 10 L a day.
4. Refill-by date = `addMonths(filledOn, settings.waterRotationMonths)`. It is computed, never stored, so changing the interval moves every due date.

| Filled on | Interval | Refill by |
|---|---|---|
| 2026-06-12 | 6 months | **2026-12-12** (18 days after 24 Nov) |
| 2026-11-24 (today) | 6 months | **2027-05-24** |
| 2026-11-23 (yesterday) | 6 months | **2027-05-23** |
| 2026-11-17 (a week ago) | 6 months | **2027-05-17** |

5. **Refill** (`operations/refill(batchId, count, date)`): `count` containers of the batch get `filledOn = date`. If `count = quantity` the batch's `filledOn` changes; otherwise the batch is split (`quantity − count` stay, a new batch gets `count`), and the result is merged per §8.6. One `refill` event.
6. Sealed bottled water is an ordinary product and follows its label date.

### 8.9 Defaults for unknown products

A product created from an unknown barcode, a not-found barcode or no barcode gets `unit = 'unit'` ("units"), `volumeMl = massG = kcalPerUnit = kcalPer100 = null`, `source = 'manual'`. A product created from an Open Food Facts hit also gets `unit = 'unit'` (the label quantity is not a counting unit), with `volumeMl` / `massG` / `kcalPer100` filled from the cache entry and `source = 'off'`. The unit is changed under "Add details" or Edit.

### 8.10 `missingDetails` and the "To complete" badge

```
missingDetails(product, category) =
    ['volume']  if category.role = 'water'   and volumeMl = null
    ['kcal']    if category.role = 'food'    and unitKcal(product) = null
    ['mass']    if category.role = 'petFood' and massG = null
    []          otherwise
needsDetails = missingDetails.length > 0 ? 1 : 0
```

- Water entered by hand does not count toward cover until it has a volume; food not until it has kcal. Saved says "Not counted in water cover yet · Add the volume under details and it will count" or "Not counted in food cover yet · Add kcal under details and it will count. Food stays at 6.0 days".
- For every other role Saved says "Water and food cover unchanged · This category counts toward the essentials checklist".
- `needsDetails = 1` shows the "To complete" badge in the inventory and matches the "To complete only" filter. A product with `suggestionState = 'available'` also shows the badge.
- Example: Barras de cereais (Food, no kcal) → `['kcal']` → "To complete". Mel 500 g → `['kcal']`, listed with "no kcal".

### 8.11 Essentials checklist

```
for item in preset.essentials:
    needed = item.rule.kind = 'linkedProducts' ? item.base + item.perPerson × people : 1
    have   = 'linkedProducts': Σ quantity of live batches of live products with essentialId = item.id
             'waterTarget':    water.met ? 1 : 0
             'foodTarget':     food.met  ? 1 : 0
    met    = have ≥ needed
essentialsMet = count(met);  essentialsTotal = preset.essentials.length
```

- Expired batches still count for `linkedProducts` (an expired first-aid kit exists; the Expiring list deals with the date).
- A product is linked to a checklist line by `essentialId`, set when it is created from a missing checklist line (dashboard gap → add flow with name, category and `essentialId` pre-set) or in Edit ("Checklist item").
- "Start from the recommended checklist" creates one placeholder product per `linkedProducts` item that has no linked product: `name` = translated label, `source = 'preset'`, no batches.
- Changing the country preset keeps `essentialId` values; ids that the new preset does not have simply stop counting.
- Example (test preset `tests/fixtures/preset-test.ts`, 8 items, not the Portugal preset): radio and whistle have no stock → "2 essentials missing · Battery radio: 0 of 1 · Whistle: 0 of 1 · 6 of 8".

### 8.12 Gap list ("To reach 7 days")

Rows, in this order, each present only when its condition holds:

| # | Condition | Title | Sub-line |
|---|---|---|---|
| 1 | `!water.met` | "Add 17.5 L of water" | "For example 12 bottles of 1.5 L": `ceil(short / volumeMl)` of the `standard` water product with the largest countable stock. Omitted when there is none. Example: ceil(17,500 / 1,500) = **12**. |
| 2 | `!food.met` | "Add 5,320 kcal of food" | "About one more day for your household": `max(1, round(short / kcalPerDay))` = round(0.985) = **1**. |
| 3 | per pet type, `!met` | "Add 1 kg of dog food" | — |
| 4 | `essentialsMet < essentialsTotal` | "2 essentials missing" | names with "have of needed"; trailing "6 of 8" |
| 5 | `notCounted.length > 0` | "2 food items not counted" | reason and names |

The count beside the heading ("4 gaps") is the number of rows. With all targets met and nothing missing, the card reads "Your 7-day target is met".

### 8.13 Actions on the Expiring list

Swipe left on a row, or press and hold. All act on **the whole batch** and show the Undo toast. **[Owner decision, 24 Nov 2026]** "direct" is read as "the whole batch, no amount prompt" (Q5).

| Action | Effect |
|---|---|
| **Used** | `use` event for the batch quantity; batch tombstoned |
| **Replaced** | `replace` event for the batch quantity; batch tombstoned; then the add flow opens with `kind = 'known'` at the expiry step so the new stock gets its date |
| **More → Donate** | `donate` event for the batch quantity; batch tombstoned |
| **More → Remind me in 7 days** | `snoozedUntil = addDays(today, 7)`; a `snooze` reminder is planned (§10.3) |
| Self-filled water row | "Replaced" reads **Refilled** and runs `refill(batchId, quantity, today)` (§8.8); "Donate" is hidden |

---

## 9. Add flow state machine

Source of truth: `docs/design/canvas/Add-Flow-Prototype.dc.html`. Implemented as a pure reducer `addFlowReducer(state: AddFlowState, event: AddEvent, ctx): AddFlowState` in `domain/addFlow.ts`; the UI (T16) renders `state.step` and dispatches events. `ctx` carries `today` and nothing else.

### 9.1 Entry: resolving a barcode

`services/off/resolveBarcode(barcode)` decides the variant. It never throws.

```
1. barcode = normalise(barcode); invalid → stay on Scan with "That does not look like a barcode"
2. product = live product with this barcode             → kind 'known'     (works offline)
3. cache = scanCache[barcode]
     cache.status = 'found'                             → kind 'foundNew'  (works offline)
     cache.status = 'notFound', younger than 30 days    → kind 'online'
4. settings.lookupEnabled = false                       → kind 'online'    (copy variant "lookup off")
5. platform offline                                     → enqueue PendingLookup; kind 'offline'
6. look up, UI deadline 4 s:
     found                                              → write cache; kind 'foundNew'
     not found                                          → write cache; kind 'online'
     network error, rate-limited, or deadline passed    → enqueue PendingLookup; kind 'offline'
```

Other entries: "Add without barcode" → `manual` or `water` (see 9.6); "Add batch" on item detail → `known` with that product; a missing checklist line → `manual` with name, category and `essentialId` pre-set; "Replaced" swipe → `known`.

### 9.2 Step order per kind

| Kind | Steps (`order(kind)`) |
|---|---|
| `known` | `found → exp → qty → saved` (+ `loc` before `saved` if the product has no usual place) |
| `foundNew` | `found → [cat] → exp → qty → loc → saved` (`cat` only when `cache.categoryHint` is null) |
| `offline`, `online` | `nf → name → cat → exp → qty → loc → saved` |
| `manual` | `name → cat → exp → qty → loc → saved` |
| `water` | `name → exp → qty → loc → saved` |

Label check ([`design/label-check.md`](design/label-check.md) §3.1): for the roles `food`, `water` and `petFood`, `chk` sits right before `exp` while the product is not checked (always for a new product, unless its barcode has a checked label correction). Several dates in one add (§6.1): "Add another date" on `qty` keeps the answered date in `lines` and asks `exp` and `qty` again, up to six dates; `addStock` writes one batch per date in one group.

`day` is a sub-step of `exp` and is not in the order. `scan` is the state before `start`.

**[Owner decision, 24 Nov 2026]** `foundNew` (found in Open Food Facts or the cache but not yet in the inventory) is described in the canvas overview note but not drawn in the prototype; the order above follows the note (Q9).

### 9.3 Initial state on `start`

| Field | `known` | `foundNew` | `offline` / `online` | `manual` | `water` |
|---|---|---|---|---|---|
| `name` | product name | cache name | `''` | `''` (or checklist label) | `''`; the field shows the default "Jerrican 10 L" text, replaced as the size changes, until the user types |
| `categoryId` | product's | `categoryHint` or null | null | null | `cat_water` |
| `locationId` | product's usual place | null | null | null | null |
| `quantity` | quantity of the product's latest `add` event, else 1 | 1 | 1 | 1 | 1 |
| `containerMl` | — | — | — | — | 10000 |
| `expiry` | null | null | null | null | null |

### 9.4 Transitions

`cur` = `'exp'` when `step = 'day'`, else `step`.

```
advance(patch):  step ← returnTo ?? next step after cur in order(kind);  returnTo ← null;  apply patch
jump(to):        step ← to;  returnTo ← cur                        // a summary chip was tapped
back:            if returnTo: step ← returnTo; returnTo ← null
                 else if step = 'day': step ← 'exp'
                 else if cur is first in order: restart
                 else step ← previous step in order
restart:         state ← initial (step 'scan')
```

| Step | Event | Effect | Auto-advance? |
|---|---|---|---|
| `found` | `next` ("Yes, add more" / "Yes, add it") | `advance` | button |
| `found` | "Not this?" | `start('manual')` without the barcode | — |
| `nf` | `next` ("Name it") | `advance` | button |
| `nf` | "Scan again" | `restart` | — |
| `name` | `setName` | updates the name | no (typing) |
| `name` | `setContainerMl` (water only: 5 L / 10 L / 20 L / Other) | updates the size | no |
| `name` | `next` (Continue or Return) | `advance`; ignored while the trimmed name is empty | button |
| `cat` | `pickCategory` | `advance({categoryId})` | **yes** |
| `exp` | `pickMonth`, `exact` off (grid or quick row) | `advance({expiry: {type:'month'}})` | **yes** |
| `exp` | `pickMonth` from the grid, `exact` on | `pendingMonth ← month; step ← 'day'` | — |
| `exp` | quick row (+6 mo, +1 yr, +2 yr), `exact` on | month precision, `advance` (as in the prototype) | **yes** |
| `exp` | `toggleExact` | flips `exact`; stays | — |
| `exp` | `pickNoExpiry` | `advance({expiry: {type:'none'}})` | **yes** |
| `exp` (water) | `pickFillDate` | `advance({expiry: {type:'filled'}})` | **yes** |
| `day` | `pickDay(d)` | `advance({expiry: {type:'day', date: pendingMonth-d}})` | **yes** |
| `qty` | `setQuantity` (stepper, pack chips) | `quantity ← max(1, n)` | no |
| `qty` | `confirmQuantity` (Done) | `advance({quantityConfirmed: true})` | button |
| `loc` | `pickLocation` | `advance({locationId})` | **yes** |
| `saved` | `answerUsual` | records the answer | — |
| `saved` | "Scan next" / "Done" | `restart` and open the scanner / close the flow | — |

Details:

1. **Quick rows** are computed from `today`: `+6 mo` = month of `addMonths(today, 6)`, `+1 yr` = 12, `+2 yr` = 24. On 24 Nov 2026: **May 2027, Nov 2027, Nov 2028**.
2. **Year pager:** starts at `today`'s year + 1; cannot go below `today`'s year. Months before the current month in the current year are allowed (an item can already be expired).
3. **Fill-date rows** (water): Today, Yesterday, A week ago, each with "refill by" (§8.8), plus "Another date" opening the date picker (past dates only). **[Owner decision, 24 Nov 2026]** the fourth row is not in the prototype (Q10).
4. **Pack chips:** 6 / 12 / 24; for water 1 / 2 / 4.
5. **Quantity hint:** water with a volume → "12 bottles = 18 L, about 1.8 days of water for your household."; `water` kind → "2 × 10 L = 20 L, about 2.0 days of water. Each container keeps its fill date."; otherwise "You can change the unit under Add details."
6. **Location step:** live locations in `sortOrder`; highlighted = `locationId ?? settings.lastUsedLocationId`, tagged "Last used"; for `known` the usual place is tagged "Usual place"; last row "New location" opens a name prompt, creates the location and picks it.
7. **Category step:** the seven built-ins then custom categories. A suggestion may be highlighted ("Suggested"), but only a tap answers.

### 9.5 Summary chips

Shown on steps `name`, `cat`, `exp`, `day`, `qty`, `loc`, in this order. Each chip dispatches `jump`; after the edited step is answered the flow returns to where it was (`returnTo`).

| Chip | Shown when | Label | Jumps to |
|---|---|---|---|
| Name | `name ≠ ''` and `step ≠ 'name'` | the name | `found` for `known` and `foundNew`, else `name` |
| Category | `categoryId ≠ null`, kind not `known` / `water`, `step ≠ 'cat'` | category name | `cat` |
| Expiry | `expiry ≠ null` and `cur ≠ 'exp'` | "Nov 2027", "15 Nov 2027", "No expiry", "Filled 24 Nov" | `exp` |
| Quantity | `quantityConfirmed` and `step ≠ 'qty'` | "12 bottles", or "2 × 10 L" for water | `qty` |
| Location | `locationId ≠ null` and `step ≠ 'loc'` | location name | `loc` |

For `known` the Location chip is present from the first step (the usual place), which is how the place is changed on that path. A not-yet-answered step shows no chip. For an unnamed barcode the chip row shows the barcode number as plain text.

### 9.6 Variants

| Variant | Sheet / first step | Copy | Saved sub-line |
|---|---|---|---|
| Known | Found sheet over the camera: "Recognised from this phone · works offline", "You have 2 batches · 18 bottles", "Kept as Water, in bottles, usually in the Garage. We will only ask the date and how many." | — | merge or new-batch line (§8.6) |
| Found, new | Found sheet: "Found in Open Food Facts"; button "Yes, add it" | — | "New product · first batch" |
| Not found, offline | "New barcode, saved" + Offline chip | "…the name cannot be looked up without internet… Details are suggested next time the app is open and online, and never overwrite what you typed." | "Barcode saved. Details are suggested when you are next online" |
| Not found, online | "We don't know this product yet" | "Open Food Facts has no entry for this barcode. Give it a name and this phone will remember it…" + "Add it to Open Food Facts later (optional)" | "Barcode remembered on this phone" |
| Lookup switched off | as "not found, online" without the Open Food Facts sentence and link | "Online lookup is off. Give it a name and this phone will remember it." | "Barcode remembered on this phone" |
| No barcode | Name step | — | "No barcode. Remembered by name" |
| Self-filled water | Name step with size chips; "When did you fill it?"; "How many containers?" | "Self-filled water is rotated 6 months after the fill date." (the configured interval) | "Garage · each container keeps its fill date for rotation" |

- **Entry to self-filled water:** "Add without barcode" opens an action sheet with "An item" and "A water container you fill yourself". **[Owner decision, 24 Nov 2026]** the Scan artboard shows only two secondary actions while the prototype lists water as its own entry (Q11).
- **"Add it to Open Food Facts later":** opens `https://world.openfoodfacts.org/product/<barcode>` in the system browser. The app uploads nothing. **[Owner decision, 24 Nov 2026]** (Q12).
- **Manual barcode entry** ("Enter barcode manually"): a numeric field; on submit it goes through §9.1 exactly like a scan.

### 9.7 Saving

The save happens once, on the transition into `saved`, in `operations/addStock(input)`: one transaction that

1. creates the product if needed (§8.9; `usualLocationId = locationId`; `barcode`; `needsDetails`);
2. applies `decideMerge` (§8.6) and writes the batch;
3. writes an `add` event;
4. sets `settings.lastUsedLocationId`;
5. links a `PendingLookup` to the new product (`offline` kind);
6. returns `AddResult`: the merge decision, the cover line computed before and after (§8.2), `askUsualPlace` (§8.7) and `firstDatedSave`.

Saved shows three rows (product line, batch line, cover line), the usual-place question when asked, a collapsed "Add details" (note, kcal, volume or mass, unit, exact day: all write to the product or batch immediately), and the pinned "Scan next" (primary) and "Done".

Cover line cases: `water` → "Water cover: 5.2 → 7.0 days" / "70.5 L of 70 L. Your 7-day water target is met" or "… 5.5 L still short"; `food` → the same with kcal; `notCounted` and `unchanged` → §8.10.

`firstDatedSave` is true when the saved batch has a due date and `notificationState.prePermissionShownAt` is null; the pre-permission sheet then opens over Saved (§10.3.5).

Leaving the flow before `saved` (Cancel, Start over, system back from the first step) writes nothing, except a `PendingLookup` already queued.

---

## 10. Services

Each subsection gives the interface (to be copied into `services/<name>/types.ts` by the owning task) and the behaviour. All methods return promises that reject only for programming errors; expected failures are values in the result type.

```ts
// services/types.ts
export interface Services {
  platform: PlatformService;
  scanner: ScannerService;
  off: OffClient;
  lookupQueue: LookupQueue;
  notifications: NotificationScheduler;
  backup: BackupService;
  exportImport: ExportImportService;
  pdf: PdfService;
  purchases: PurchasesService;
}
```

### 10.1 Scanner

Decision record: [ADR-0003](adr/0003-wasm-barcode-scanner.md). One implementation for all three targets: `barcode-detector/ponyfill` (zxing-wasm) reading frames from `getUserMedia` inside the WebView or browser.

```ts
export type CameraPermission = 'granted' | 'denied' | 'prompt' | 'unavailable';
export type ScannerError = 'permissionDenied' | 'noCamera' | 'cameraInUse' | 'engineFailed';

export interface ScanSession {
  /** Emits each newly decoded barcode once (debounced, see rule 6). */
  onDetect(cb: (barcode: Barcode, format: string) => void): () => void;
  /** True when the active track supports the torch constraint. */
  readonly torchAvailable: boolean;
  setTorch(on: boolean): Promise<boolean>;
  pause(): void;      // keep the stream, stop decoding (a sheet is open)
  resume(): void;
  stop(): void;       // stop tracks and release the camera
}

export interface ScannerService {
  checkPermission(): Promise<CameraPermission>;
  /** Loads the wasm engine without opening the camera. Safe to call repeatedly. */
  preload(): Promise<void>;
  start(video: HTMLVideoElement): Promise<{ ok: true; session: ScanSession } | { ok: false; error: ScannerError }>;
}
```

Behaviour:

1. **Formats:** `ean_13`, `ean_8`, `upc_a`, `upc_e` only. A UPC-A result (12 digits) is stored as scanned; lookup (§9.1) also tries the 13-digit form with a leading zero for product and cache matches.
2. **Wasm bundling:** the `.wasm` file from `zxing-wasm` (reader build) is imported with Vite's `?url` suffix so it is emitted as a hashed asset of the app, and passed through `prepareZXingModule({ overrides: { locateFile: () => wasmUrl } })` before the first detector is created. No request to jsDelivr or any CDN may ever occur; a Playwright test asserts it. The service worker precaches the file. The engine is loaded lazily (`preload()` on first visit to Scan, or idle after start-up), not in the main bundle.
3. **Never the native `BarcodeDetector`.** Always import `barcode-detector/ponyfill`.
4. **Camera:** `getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })`. The video element has `playsinline` and `muted`.
5. **Decode loop:** `requestVideoFrameCallback` (fallback `requestAnimationFrame`), at most one decode in flight, target ≥ 8 decodes a second, cropping to the central viewfinder band before decoding.
6. **Accept rule:** a code is emitted when the same value is decoded in 2 consecutive frames and its check digit is valid (`domain/barcode.ts`). The same value is not emitted again for 3 s. On emit: light haptic, then `pause()` while the result sheet is open.
7. **Permissions.**
   - iOS (WKWebView): `NSCameraUsageDescription` (en and pt-PT `InfoPlist.strings`). The system prompt appears on the first `getUserMedia`; Capacitor grants the web-level request without a second prompt.
   - Android: `<uses-permission android:name="android.permission.CAMERA"/>` and `<uses-feature android:name="android.hardware.camera" android:required="false"/>`. Capacitor maps the WebView request to the runtime permission.
   - PWA: the browser prompt.
   - `checkPermission()` uses `navigator.permissions.query({name:'camera'})` where supported, else `'prompt'`.
8. **Denied state:** `start()` returning `permissionDenied` (a `NotAllowedError`) shows artboard 25: explanation, "Open Settings" (`platform.openAppSettings()`; hidden on the PWA, where the text names the browser's site settings instead) and "Enter barcode manually". `noCamera` and `engineFailed` show the same layout with their own sentence and only the manual button.
9. **Torch:** `track.getCapabilities().torch` decides `torchAvailable`; `setTorch` applies `{ advanced: [{ torch: on }] }`. Where unsupported (notably iOS WebViews before the constraint is available) the torch button is hidden, not disabled.
10. **Lifecycle:** the session stops when the page leaves the screen, when the app goes to the background, and when the add flow moves past the result sheet. The Scan screen is dark in both themes.
11. **Manual entry and "Add without barcode"** are always visible on the Scan screen, in every state.
12. T24 may later add an iOS implementation of the same interface using Apple Vision; nothing else changes.

### 10.2 Open Food Facts client

```ts
export type LookupResult =
  | { status: 'found'; entry: ScanCacheEntry; fromCache: boolean }
  | { status: 'notFound'; fromCache: boolean }
  | { status: 'disabled' }                                   // lookup switch is off
  | { status: 'offline' }
  | { status: 'rateLimited'; retryAt: IsoInstant }
  | { status: 'error'; kind: 'timeout' | 'http' | 'parse' };

export interface OffClient {
  /** Cache first, then network if allowed. Never throws. */
  lookup(barcode: Barcode, opts?: { signal?: AbortSignal; cacheOnly?: boolean }): Promise<LookupResult>;
  /** §9.1: decides the add-flow variant. */
  resolveBarcode(barcode: Barcode): Promise<
    | { kind: 'known'; product: Product }
    | { kind: 'foundNew'; cache: ScanCacheEntry }
    | { kind: 'online' | 'offline' }
    | { kind: 'invalid' }>;
  readonly attribution: OffAttribution;
}

export interface OffHttp {   // http.native.ts (CapacitorHttp) and http.web.ts (fetch)
  get(url: string, headers: Record<string, string>, timeoutMs: number):
    Promise<{ status: number; body: unknown } | { networkError: true }>;
}

export interface LookupQueue {
  enqueue(barcode: Barcode, productId: Id | null): Promise<void>;
  /** Tries due entries. Called on start-up, resume and reconnect. Returns how many were resolved. */
  drain(): Promise<number>;
  clear(): Promise<void>;
}

export interface OffAttribution {
  name: 'Open Food Facts';
  url: 'https://world.openfoodfacts.org';
  databaseLicence: { name: 'Open Database License (ODbL) 1.0'; url: 'https://opendatacommons.org/licenses/odbl/1-0/' };
  contentsLicence: { name: 'Database Contents License 1.0'; url: 'https://opendatacommons.org/licenses/dbcl/1-0/' };
  termsUrl: 'https://world.openfoodfacts.org/terms-of-use';
}
```

1. **Request.** `GET {BASE}/api/v3.6/product/{barcode}.json?fields=code,product_name,brands,quantity,product_quantity,product_quantity_unit,nutrition,nutriments,categories_tags,lang&lc={en|pt}`
   - `BASE` = `https://world.openfoodfacts.org` in production builds; `https://world.openfoodfacts.net` (staging, basic auth `off:off`) in development and tests, selected by `VITE_OFF_BASE`. A unit test asserts that a production build contains no `.net` host.
   - Headers on native: `User-Agent: MyPrepstock/<appVersion> (hello@myprepstock.com)`, `Accept: application/json`. The call uses `CapacitorHttp.get` directly; the global `fetch` patch stays disabled (`CapacitorHttp: { enabled: false }`).
   - On the PWA the browser sets its own User-Agent; the client adds `&app_name=MyPrepstock&app_version=<appVersion>` to identify itself. **[Owner decision, 24 Nov 2026]** whether Open Food Facts accepts this as identification is unconfirmed (Q16).
   - Nothing else is sent: no cookies (`credentials: 'omit'`), no device or user id, no other query parameters.
   - Timeout 10 s. The add flow stops waiting after 4 s (§9.1) while the request continues; a late result is stored in the cache and attached as a suggestion.
2. **Response handling** (`mapProduct.ts`): HTTP 200 with a `product` object → found. HTTP 404, or a body whose result says the product was not found → not found. HTTP 429 or 503 → rate-limited. Anything else → `error`. T15 confirms the exact v3.6 body shape against staging and records it in `tests/fixtures/off/`.

| Cache field | From | Rule |
|---|---|---|
| `name` | `product_name` | trimmed; empty → treat the product as **not found** |
| `brand` | `brands` | first comma-separated value |
| `quantityText` | `quantity` | as is |
| `volumeMl` / `massG` | `product_quantity` + `product_quantity_unit` | `ml`, `cl`, `l` → ml; `g`, `kg` → g; anything else → null |
| `kcalPer100`, `kcalBasis` | `nutrition.aggregated_set` energy-kcal per 100 (API v3.5+), falling back to the legacy `nutriments['energy-kcal_100g']` (verified against staging during T15) | basis `'ml'` when a volume was parsed, else `'g'` |
| `categoryHint` | `categories_tags` | contains `en:waters` → `cat_water`; contains `en:pet-foods` (or a child tag) → `cat_pets`; any other non-empty list → `cat_food`; empty → null |
| `lang` | `lang` | as is |

3. **Rate limit.** Open Food Facts allows 15 product reads a minute per user. The client allows **10 requests in any rolling 60 s** and at least 1 s between requests (`rateLimiter.ts`, in memory). Over the limit, an interactive lookup returns `rateLimited` (the flow treats it as "offline": name it now, completed later) and queue draining pauses. HTTP 429 or 503 sets `meta.offBackoffUntil` = now + 5 min, doubling on each repeat up to 60 min, cleared by the next success; no request is sent before that time.
4. **Cache policy.**
   - Every found or not-found answer is written to `scanCache`.
   - Lookup order: live product → cache → network.
   - `found` entries never expire. If a found entry is older than 180 days and the device is online, one background refresh may run after the flow continued; it updates the cache only.
   - `notFound` entries are trusted for 30 days.
   - Cached data **never overwrites** a product. It reaches a product only (a) when the product is created from it, or (b) as a suggestion the user accepts.
   - "Delete all data" clears the cache. Switching lookup off keeps it (already-known barcodes keep working) and clears `pendingLookups`.
5. **Offline queue.** `enqueue` writes a `PendingLookup` with `nextAttemptAt = now`. `drain()` runs at start-up, on resume and on the `online` event, when lookup is enabled, the device is online and no backoff is active. It takes due entries oldest first, one at a time under the rate limiter, at most 10 per drain.
   - Found → cache written; if the product still exists and is live: `suggestionState = 'available'`; entry removed. Item detail then shows "Details found for this barcode" with the suggested name, size and kcal and two actions: **Use these** (fills only fields the user chooses; name is unticked by default) and **Dismiss**.
   - Not found → cache written; entry removed.
   - Error → `attempts += 1`, `nextAttemptAt = now + min(24 h, 5 min × 4^(attempts−1))`; removed after 6 attempts.
6. **Lookup switch off** (`settings.lookupEnabled = false`): `lookup` returns `disabled` without touching the network; `drain` does nothing; the Scan and Settings screens say "every new barcode is named by hand".
7. **Attribution.** `source = 'off'` products show "Product name from Open Food Facts, saved on this device." on item detail. Settings → About → Open Food Facts shows `attribution` with both licences and the terms link. The PDF footer says "Product names from Open Food Facts (ODbL)." when at least one listed product has `source = 'off'`.

### 10.3 Notification scheduler

Decision record: [ADR-0006](adr/0006-notification-scheduling.md). Two layers: a **pure planner** (`domain/reminders.ts`) that turns data into the full list of reminders, and a **scheduler** (`services/notifications/scheduler.ts`) that reconciles that list with the OS through a small backend interface.

```ts
// domain/reminders.ts
export function planReminders(input: {
  today: LocalDate; nowLocal: string;               // 'YYYY-MM-DDTHH:mm'
  settings: Settings; batches: Batch[]; products: Product[]; locations: Location[];
  nextKitReviewOn: LocalDate | null;
}): PlannedReminderDraft[];                          // PlannedReminder without notificationId, contentHash, state

// services/notifications/types.ts
export interface NotificationBackend {
  readonly supportsSystemNotifications: boolean;     // false on the PWA
  checkPermission(): Promise<NotificationPermission>;
  requestPermission(): Promise<NotificationPermission>;
  getPending(): Promise<Array<{ id: number }>>;
  schedule(items: Array<{ id: number; title: string; body: string; at: Date; extra: { key: string; route: string } }>): Promise<void>;
  cancel(ids: number[]): Promise<void>;
  onAction(cb: (extra: { key: string; route: string }) => void): () => void;
}

export interface NotificationScheduler {
  /** Recomputes the plan and makes the OS match it. Idempotent; calls are serialised and coalesced. */
  reconcile(reason: 'start' | 'resume' | 'dataChange' | 'settingsChange' | 'permissionChange' | 'midnight'): Promise<void>;
  getPermission(): Promise<NotificationPermission>;
  /** Called by the pre-permission sheet and by the Settings switch. */
  enableReminders(): Promise<NotificationPermission>;
  disableReminders(): Promise<void>;
  /** Reminders that are due and not dismissed, for the in-app list (always available, all platforms). */
  dueInApp(): Promise<PlannedReminder[]>;
  dismissInApp(key: string): Promise<void>;
  /** True once: after the first dated save, if the sheet was never shown and permission is 'prompt' or 'granted'. */
  shouldShowPrePermission(): Promise<boolean>;
  markPrePermissionShown(answer: 'allow' | 'notNow'): Promise<void>;
}
```

#### 10.3.1 What is planned

All reminders fire at `settings.notificationTime` local time on their fire date. That is the app's quiet-hours rule: **no notification is ever scheduled for another time of day.**

| Kind | One reminder per | Key | Fire date | Condition |
|---|---|---|---|---|
| `expiry` | (expiry date, threshold) | `exp:<dueDate>:<days>` | `dueDate − days` | threshold `enabled`; at least one live, unsnoozed batch of a `standard` product with that expiry date |
| `refill` | (refill-by date, threshold) | `refill:<dueDate>:<days>` | `dueDate − days` | same, for `waterContainer` batches, using §8.8. **[Owner decision, 24 Nov 2026]** refill reminders reuse the three thresholds (Q14) |
| `kitReview` | next review date | `kit:<date>` | the review date | `kitReviewEnabled` |
| `snooze` | (batch, date) | `snooze:<batchId>:<date>` | `snoozedUntil` | batch still live |

Rules:

1. Only reminders with `fireAtLocal > nowLocal` are planned. A threshold that has already passed when an item is added is skipped, not fired late. Example: Leite (4 days left) gets no reminder; Água mineral Pantry (due 2027-03-31) gets **2026-12-31**, **2027-03-01** and **2027-03-24**, each at 09:00.
2. **Grouping:** batches that share a due date and threshold share one notification ("Items that expire on the same day are grouped into one notification").
3. **Text** (translated at scheduling time in the current language; changing the language triggers a reconcile):

| Case | Title | Body |
|---|---|---|
| 1 batch, threshold 90 | "Plan a replacement: Água mineral 1.5 L" | "8 bottles in Pantry expire in 90 days." |
| 1 batch, threshold 30 | "Use soon: Água mineral 1.5 L" | "8 bottles in Pantry expire in 30 days." |
| 1 batch, threshold 7 | "Use this week: Água mineral 1.5 L" | "8 bottles in Pantry expire in 7 days." |
| n > 1 batches | "Use soon: 3 items" | "Leite UHT, Bolachas Maria and 1 more expire in 30 days." |
| refill | "Refill soon: Jerrican 10 L" | "2 containers in Garage are due for a refill in 30 days." |
| kit review | "Time for your kit review" | "Check quantities, dates, water and batteries. About 10 minutes." |
| snooze | "Reminder: Leite UHT meio-gordo 1 L" | "2 cartons in Pantry expire in 4 days." (or "expired 3 days ago") |

   Title verbs are positional (first / second / last threshold), matching the Reminders screen ("Time to plan a replacement", "Use it or swap it this month", "Use it this week").
4. **Tap action:** `extra.route` — expiry, refill and snooze open the Expiring tab; kit review opens the Kit review screen.

5. **Go-bags** (T35) add no reminder kind: bag batches get the expiry and refill reminders above; grouped bodies and the kit-review body mention the bags; keys, ids and the budget are unchanged ([`design/go-bag.md`](design/go-bag.md) G 7).

#### 10.3.2 The 64-pending cap and priority

iOS keeps at most 64 pending local notifications per app. The scheduler hands the OS at most **`NOTIFICATION_BUDGET = 60`** reminders, on every platform (one code path; Android's alarm limit is far higher).

```
select(plan):
    kit   = the kitReview reminder, if any            // always kept
    rest  = plan without kit, sorted by (fireAtLocal asc, thresholdDays asc, key asc)
    return [kit] + first (60 − |kit|) of rest
truncated = |plan| > 60                               // stored in notificationState
```

Soonest first means the reminders that could be missed are the furthest in the future; each app open tops the list up long before they are due. The kit review is pinned because it is also the event that brings a dormant user back, which refills the schedule.

#### 10.3.3 Stable ids

`notificationId = fnv1a32(key) & 0x7fffffff`, with 0 mapped to 1. Example: `exp:2027-03-31:30` → **1228675351**; `kit:2027-03-14` → **1509084362**. If two different keys in one plan collide, the later key (in sort order) takes `id + 1`, repeated until free; the assignment is stored in `reminders`, and an existing row keeps its id. Stable ids make scheduling idempotent: scheduling the same key again replaces the pending notification instead of duplicating it.

#### 10.3.4 Reconcile

```
reconcile(reason):
    if a reconcile is running: mark dirty and return (it reruns once afterwards)
    permission = backend.checkPermission(); store lastKnownPermission
    plan = planReminders(...)
    if backend.supportsSystemNotifications and permission = 'granted' and settings.remindersEnabled:
        wanted  = select(plan) with ids and contentHash
        pending = backend.getPending()
        cancel  pending ids not in wanted                          // includes orphans from older versions
        schedule wanted items that are not pending, or whose contentHash differs from the stored row
            (contentHash covers title, body, fireAtLocal, the absolute instant and the route)
        if the device zone or UTC offset differs from notificationState.scheduledZone: schedule all wanted
        store wanted in `reminders` with state 'scheduled'
    else:
        cancel all pending
        store plan in `reminders` with state 'inApp'
    keep rows with state 'dismissed'; delete rows whose key is no longer planned and whose fire date is over 30 days old
```

**Triggers (top-ups):**

| Trigger | How |
|---|---|
| App start | after the database opens |
| Resume | `platform.onResume` |
| Data change | `data/live.ts` `observe` over `batches`, `products`, `kitReviews`, debounced 2 s |
| Settings change | thresholds, time of day, intervals, switches, language: immediately |
| Permission change | after `enableReminders()`, and on resume when `checkPermission()` differs from `lastKnownPermission` |
| Local midnight | timer while the app is open |
| Time-zone change | the zone and UTC offset are compared every minute while the app is open and on resume; a change forces a full reschedule |
| Reboot | the plugin restores its pending alarms after boot on Android (it declares `RECEIVE_BOOT_COMPLETED`); iOS keeps pending requests across reboots. No app code runs at boot; the next app open reconciles. T17 verifies the restore on a real de-Googled device and documents the result. |

#### 10.3.5 Permission flow

1. Onboarding never asks. After `addStock` returns `firstDatedSave` and `shouldShowPrePermission()` is true, the pre-permission sheet (artboard 19) opens over Saved, previewing the real notification for the item just saved.
2. **Allow reminders** → `markPrePermissionShown('allow')` → `enableReminders()`: calls `backend.requestPermission()` (the system prompt on iOS and on Android 13+; granted without a prompt on Android ≤ 12); on `granted` sets `settings.remindersEnabled = true` and reconciles.
3. **Not now** → `markPrePermissionShown('notNow')`. Nothing else changes; the sheet never appears again. Settings → Reminders → "Allow reminders" runs step 2 later.
4. On the PWA the sheet is not shown. Reminders → "Allow reminders" is replaced by the note "In the browser, reminders appear inside the app when you open it."
5. **Denied state** (`permission = 'denied'`, artboard 28): banner "Notifications are off for MyPrepstock" with "Open Settings" (`platform.openAppSettings()`); threshold rows stay visible and inactive (switches shown as not available); stored choices are kept; expiry badges, the Expiring tab and the kit review keep working. Returning from Settings triggers a resume reconcile.
6. Turning the master switch off calls `disableReminders()`: `remindersEnabled = false`, all pending cancelled.

#### 10.3.6 Android specifics

1. **Inexact alarms.** The app does not hold `SCHEDULE_EXACT_ALARM` or `USE_EXACT_ALARM`: T3 removes the plugin's declaration with `<uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" tools:node="remove"/>`. Notifications are scheduled with `schedule: { at, allowWhileIdle: true }`; without the exact-alarm permission the plugin falls back to inexact alarms, which may arrive later than the chosen time (minutes, or longer in Doze). That is acceptable for day-level reminders. T17 verifies the fallback on a device.
2. **`POST_NOTIFICATIONS`** is declared; the runtime request happens only in step 2 above.
3. One notification channel, id `reminders`, name translated, default importance.
4. Settings (Android) shows "Reminders arriving late? Battery optimisation can delay them. Let MyPrepstock run unrestricted", which opens the app's system settings page.
5. No FCM, no Play Services: everything is `AlarmManager` on the device.

#### 10.3.7 In-app reminders (PWA, and any platform when system notifications are off)

`dueInApp()` returns rows with `fireAtLocal ≤ now`, state not `dismissed`, whose due date is not more than 30 days in the past. The Dashboard shows them as a "Reminders" card above "Expiring soon" (one row each, tap → Expiring or Kit review, swipe or ✕ → `dismissInApp`). The tab badge and expiry badges need no reminder state. The PWA uses neither the Notification API nor web push.

### 10.4 Backup snapshot and restore

Purpose: guard against the WebView's IndexedDB being evicted or corrupted. It is automatic and separate from the user's Export.

```ts
export interface SnapshotFiles {              // files.native.ts (Filesystem, Directory.Data) / files.web.ts (unsupported)
  readonly supported: boolean;
  list(): Promise<Array<{ name: string; size: number; modifiedAt: IsoInstant }>>;
  read(name: string): Promise<string>;
  writeAtomic(name: string, text: string): Promise<void>;   // write `<name>.tmp`, then rename over `<name>`
  remove(name: string): Promise<void>;
}

export interface BackupService {
  /** Start listening for changes. Called once after the database opens and the restore check is done. */
  start(): void;
  /** Write now if anything changed (app going to background, before a schema upgrade). */
  flush(): Promise<void>;
  /** Start-up check: is the database empty while a usable snapshot exists? */
  findRestorable(): Promise<{ file: string; exportedAt: IsoInstant; counts: ExportFileV1['counts'] } | null>;
  restore(file: string): Promise<void>;
  removeAll(): Promise<void>;                 // part of "Delete all data"
  /** PWA: navigator.storage.persist(); result stored in meta.storagePersisted. */
  requestPersistentStorage(): Promise<boolean | null>;
}
```

1. **Format:** exactly the export file (§10.5.1) with `kind: 'snapshot'`, minified. One format means one validator and one restore path.
2. **Location:** `Directory.Data`, folder `snapshots/`.
   - iOS: the app's Documents directory, included in iCloud and computer backups. `UIFileSharingEnabled` stays off, so the folder is not shown in the Files app.
   - Android: the app's internal files directory, private to the app. `android:allowBackup="true"` with `android:dataExtractionRules` (API 31+) and `android:fullBackupContent` (API ≤ 30): **device-to-device transfer** includes `files/snapshots/` and excludes the WebView's data; **cloud backup excludes everything** (so nothing goes to Google Drive). Consequence: OS cloud-backup transports (Google Drive, and Seedvault, which uses the same channel) carry no inventory; users back up with the export file. **Owner decision (24 Nov 2026, Q15).**
   - iOS: the normal iCloud/device backup includes the snapshot folder (Apple-controlled, user-controlled). The privacy policy states both platform behaviours.
   - PWA: `supported = false`. The PWA calls `navigator.storage.persist()` once after onboarding and shows the "Last backup … ago" nudge on Export & import; Export is its backup path.
3. **Files and retention:**
   - `latest.json`: rewritten on every snapshot.
   - `daily-YYYY-MM-DD.json`: a copy written with the first snapshot of each local day; the newest **7** are kept.
   - `pre-upgrade-v<n>.json`: written before a schema upgrade (§6.2); the newest 2 are kept.
4. **Triggers:**
   - any committed write to a synced store (the change log's `seq` moved past `SnapshotMeta.lastSeq`): debounced **5 s** after the last write, and at most **60 s** after the first unwritten change;
   - app start, if no snapshot was written today;
   - app going to the background (`platform.onPause` → `flush()`);
   - never while an import or restore transaction is running.
5. **Safety rules:**
   - Never write a snapshot when `settings.onboardingCompletedAt` is null **and** there are no products. An empty database must not overwrite a good file.
   - Writes are atomic (temp file, then rename). A failed write sets `SnapshotMeta.lastError` and is retried at the next trigger; it is never shown as an error to the user unless three consecutive attempts fail (then Export & import shows "Automatic safety copy failed. Export a backup.").
6. **Restore detection** (start-up gate in `App.tsx`, before routing):

```
open db → seed if new
if db is "empty" (onboardingCompletedAt = null and no products) and backup.findRestorable() ≠ null:
    show the Restore screen: "We found a safety copy from 23 Nov 2026 · 20 products, 25 batches"
        [Restore]      → backup.restore(file) → continue to the app
        [Start fresh]  → continue to onboarding (files are kept until the first new snapshot)
else continue
```

   `findRestorable` picks the newest file that parses, validates (§10.5.4) and has at least one product or a completed onboarding; it tries `latest.json`, then the daily files newest first. `restore` runs `dump.replaceAll(data)` in one transaction, keeps this device's `deviceId`, then triggers a notification reconcile.
7. **Delete all data** stops the snapshot writer and waits for a write in flight, removes every snapshot file and lists the folder again (failing if anything is left), and only then clears every store and re-seeds, with snapshot writes held back throughout (`BackupService.wipe`). It then cancels pending notifications, removes delivered ones and empties the share cache. A failed step is reported with a retry; success is shown only when every step has checked its result.

### 10.5 Export and import

Decision record: [ADR-0007](adr/0007-export-format.md).

```ts
export interface ExportImportService {
  exportJson(): Promise<{ fileName: string; text: string }>;         // MyPrepstock-backup-YYYY-MM-DD.json
  exportCsv(): Promise<{ fileName: string; text: string }>;          // MyPrepstock-inventory-YYYY-MM-DD.csv
  /** Parse + validate + classify. Changes nothing. */
  preview(file: { name: string; text: string }): Promise<
    | { ok: true; preview: ImportPreview; token: string }
    | { ok: false; error: ImportError }>;
  /** Apply a previewed file in one transaction. */
  apply(token: string, rule: ConflictRule): Promise<{ added: number; updated: number; skipped: number }>;
}
export type ImportError =
  | 'notJsonOrCsv' | 'notMyPrepstock' | 'newerVersion' | 'invalid' | 'empty' | 'tooLarge';
```

Sharing: the screen passes the result to `platform.shareFile(fileName, text, mimeType)`. After a JSON export is handed to the share sheet, `meta.lastExportAt = now` ("Last backup 2 Nov 2026, 22 days ago").

#### 10.5.1 JSON backup format (`ExportFileV1`)

```json
{
  "format": "myprepstock-backup",
  "formatVersion": 1,
  "schemaVersion": 4,
  "appVersion": "1.0.0",
  "kind": "export",
  "exportedAt": "2026-11-24T10:15:30.123Z",
  "deviceId": "0193…",
  "counts": { "household": 1, "pets": 1, "settings": 1, "categories": 7, "locations": 4,
              "products": 20, "batches": 27, "stockEvents": 61, "kitReviews": 1 },
  "data": { "household": [], "pets": [], "settings": [], "categories": [], "locations": [],
            "products": [], "batches": [], "stockEvents": [], "kitReviews": [], "labelCorrections": [],
            "shoppingItems": [] }
}
```

- Every row of every synced store, **tombstones included** (they are needed to merge correctly). Local stores are not exported.
- UTF-8, pretty-printed with 2 spaces for `export`, minified for `snapshot`.
- `services/exportImport/schema.ts` holds a JSON Schema (draft 2020-12) for the envelope and each row type, written by hand from `types.ts`, published in the repo at `docs/export-format.schema.json` (T18), and used by the validator.
- `formatVersion` changes only if the envelope changes; row changes are covered by `schemaVersion` (§6.2 rule 7).

#### 10.5.2 CSV (one row per live batch)

UTF-8 with BOM, comma-separated, CRLF line ends, RFC 4180 quoting. The header row is fixed English, whatever the app language. Rows are sorted by location, then product name, then expiry date.

| # | Column | Content |
|---|---|---|
| 1 | `product_name` | text |
| 2 | `brand` | text or empty |
| 3 | `barcode` | digits or empty (written as text; never as a number) |
| 4 | `category` | built-in key (`water`, `food`, `medicine`, `lightPower`, `fuelCooking`, `pets`, `toolsOther`) or the custom name |
| 5 | `kind` | `standard` or `waterContainer` |
| 6 | `quantity` | integer |
| 7 | `unit` | `UnitId`, or the custom label |
| 8 | `volume_ml` | integer or empty |
| 9 | `mass_g` | integer or empty |
| 10 | `kcal_per_unit` | `unitKcal` (§8.2) or empty |
| 11 | `location` | location name as shown |
| 12 | `expiry_date` | `YYYY-MM-DD` or empty |
| 13 | `expiry_precision` | `day`, `month` or `none` |
| 14 | `filled_on` | `YYYY-MM-DD` or empty |
| 15 | `notes` | product notes |
| 16 | `product_id` | id |
| 17 | `batch_id` | id |
| 18 | `updated_at` | batch `updatedAt` |

Numbers use `.` and no thousands separators in every language. A text cell that starts with `=`, `+`, `-` or `@` is prefixed with `'` (spreadsheet formula injection).

**CSV import** accepts files with at least `product_name` and `quantity`; unknown columns are ignored; missing optional columns take defaults (`category` → `toolsOther`, `unit` → `unit`, `location` → the first live location, no expiry). A `location` or custom `category` name that does not exist is created.

#### 10.5.3 Import: classification and conflict rules (`domain/importMerge.ts`)

**I1. Pre-checks.** Size ≤ 20 MB; parses; `format` and versions accepted; every row valid (§10.5.4). Otherwise an `ImportError` and nothing else happens.

**I2. Restore mode.** If this device is "empty" (no products and onboarding not completed), a JSON import replaces everything (`replaceAll`), including household and settings; the preview says so (`restoresSettings: true`). Otherwise household, pets and settings in the file are **ignored**, and the preview footer says "Household and settings on this phone are kept." **[Owner decision, 24 Nov 2026]** (Q13).

**I3. Matching** (non-empty device). Locations and categories match by id, else by name ignoring case, else they are created. Each imported **live** product matches a local live product by, in order: same `id`; same non-null `barcode`; same name ignoring case and accents **and** same category. Imported batches of a matched product match local live batches by `id`, else by merge key (§8.6, after mapping ids).

**I4. Classification per product** (what the preview counts):

| Class | Rule | Preview row |
|---|---|---|
| **New** | no local match | "New · Velas, Manta térmica, Sal 1 kg · 3" |
| **Unchanged** | matched; product fields equal (ignoring timestamps, `needsDetails`, `suggestionState`); every imported live batch has a matching local batch with the same quantity; no local live batch is unmatched | "Unchanged · Same as on this phone; left alone · 17" |
| **Conflict** | matched and not unchanged. Reason `quantity` (batch sets or quantities differ), `details` (product fields differ) or `both` | "Conflicts · Leite UHT 1 L, Pilhas AA: quantities differ · 2" |

**I5. Applying.** New products are always inserted with their live batches. Unchanged products are untouched. For conflicts:

| | **Keep newest** (default) | **Keep both** |
|---|---|---|
| Product fields | the side with the later `updatedAt` wins as a whole row, except the fields the file predates (below) | local kept |
| Batch matched, quantities or dates differ | the side with the later `updatedAt` wins | local kept **and** the imported batch is inserted as a separate batch with a new id (it is not merged, even with an equal merge key: this is the documented "can duplicate stock" case) |
| Imported live batch with no local match | inserted | inserted |
| Local batch not in the file | kept | kept |
| Imported tombstone for a row that is live locally | applied only if its `deletedAt` is later than the local `updatedAt` (for a product: later than the product's and every live batch's `updatedAt`; its live batches are deleted with it) | ignored |
| Imported live row whose id is a tombstone locally (used up, donated, discarded or deleted here) | stays deleted unless the imported `updatedAt` is later than the local `deletedAt`; then it comes back | inserted |
| A field the file predates (its `schemaVersion` is older than the version that added the field) | the local value is kept; the fields the file knows follow the rows above | local kept (a product deleted here that comes back keeps its own value too) |

- **Fields an older file predates** **[Owner decision, 27 Nov 2026]**. A v1 or v2 file is lifted to the current rows (§6.2 rule 7), so it carries defaults, not the user's choice, for the fields added later: the bag fields (version 2) and the label-check fields `sizeSource`, `energySource`, `massKind`, `checkedAt`, `dismissedFlags` (version 3). Whenever such a file's row replaces a local row (Keep newest, and a product deleted here that comes back under either rule), those fields keep the local value; a kept number source or net/drained kind that no longer fits the file's numbers (§5.1 invariants) takes the file's value. They are also left out of the I4 comparison, so they never make a conflict. Rows that exist only in the file are inserted with the lifted defaults, a v3 file is merged as before, and restore mode (I2) replaces everything as before. The list is `FIELDS_SINCE` in `domain/importMerge.ts`; a later version adds one entry. When this keeps something, the preview footer adds "This file was made by an older version of MyPrepstock, so the go bag settings and label checks on this phone are kept."

- A product deleted locally whose id is in the file is classified as a **Conflict** (reason `quantity`, or `both`), not as New. An imported product tombstone that Keep newest would apply is listed as a Conflict too; one it would ignore is not listed. A batch matched to a local tombstone by id is never matched to another batch by merge key.
- CSV rows have no reliable timestamps when edited by hand; a CSV row without `updated_at` counts as older than local data, so under Keep newest it only adds what is missing.
- Imported `stockEvents` and `kitReviews` are inserted when their id is not present locally (history is a union). Each batch the import inserts or changes also gets an `import` event.
- Everything is one transaction through `data/write.ts`; any failure rolls back and shows "Nothing was imported".
- The button text comes from the counts: "Import 3 new and 2 updated". With no new and no conflicts: "Nothing to import" (disabled).
- "Nothing on this phone changes until you tap Import."
- **Shopping list** (schema version 4, [`design/shopping-list.md`](design/shopping-list.md) SL 9.3): the list is history-like, a union by id. A row whose id is not on this device is inserted (both rules; a tombstone that exists only in the file is not). A row on both sides: under Keep newest the later `updatedAt` wins as a whole row (a tombstone is a version); under Keep both the local row is kept. `productId`, `categoryId` and `replacesBatchId` are remapped with the matching of I3; a `product` row whose product is not live after the import is dropped, a missing aisle or replaced batch becomes `null`, and a pack choice whose product is gone is forgotten. List rows never make a product a conflict and are not in the I4 counts; when the file adds any, the preview footer says "Also adds 3 shopping list items." `FIELDS_SINCE[4]` names every shopping field, so a file written before version 4 never writes over a list line here. Restore mode (I2) replaces the list with everything else.
- **Locations and their bag settings** (schema version 2): matched by id, the later `updatedAt` wins as a whole row under Keep newest (from a v1 file, the bag fields stay local, as above); matched by name only, the local row is kept; a location tombstone is applied only when no live batch is left in it. Full rows: [`design/go-bag.md`](design/go-bag.md) G 6. v1 files are lifted first (§6.2 rule 7).

#### 10.5.4 Validation

Per row: the JSON Schema, then `domain/validation.ts` invariants (§4), then referential checks inside the file (batch → product, product → category, batch → location; a dangling reference is an `invalid` file). Strings are length-checked and control characters are stripped. A file is accepted or rejected as a whole; the error screen names the first problem ("Row 14 of batches: expiry date is not a date"). The cross-row rules are those of the write path, for **live rows only** (a tombstone never conflicts): one live product per barcode, unique live category and location names, live product → live category, live batch → live product and live location, at most one kit review in progress. References that can be repaired safely are repaired instead of rejected: a missing or deleted `usualLocationId` or `settings.lastUsedLocationId` becomes `null`, and a stock event pointing at no product or batch of the file is dropped. Ids match `^[A-Za-z0-9_-]{1,64}$`. Every check is linear in the file size, and the import yields to the UI between steps.

### 10.6 PDF sheet

```ts
export interface PdfService {
  /** Builds the A4 inventory sheet. Lazy-loads pdfmake and its fonts on first call. */
  buildInventorySheet(): Promise<{ fileName: string; blob: Blob }>;   // MyPrepstock-inventory-YYYY-MM-DD.pdf
  /** The shopping list in `scope` (all, home, bag:<id>), by aisle with tick boxes (shopping-list.md SL 10). */
  buildShoppingList(scope?: string): Promise<{ fileName: string; blob: Blob }>; // MyPrepstock-shopping-YYYY-MM-DD.pdf
}
```

Content, per the Print-Sheet artboard (light only, A4 portrait, 15 mm margins, body 12 pt, 1 px rules):

1. **Header:** title "Emergency supplies inventory"; line 1 "Household: 2 adults, 1 child, 1 dog · Target: 7 days · Printed 24 Nov 2026"; line 2 "Water 52.5 of 70 L (5.2 days) · Food 32,480 of 37,800 kcal (6.0 days) · 20 products, 25 batches".
2. **Legend:** "EXPIRED = past its date. SOON = within 30 days. Tick the box once you have seen the item and checked the quantity. Correct by hand, then update the app." "30" is the middle threshold.
3. **One table per location**, in location `sortOrder`, locations without live batches omitted. Heading = location name. Columns: **Item** (product name; self-filled: "Jerrican 10 L (self-filled 12 Jun 2026)") · **Qty** · **Unit** (plural form for the quantity) · **Expiry** (full date "28 Nov 2026" also for month precision; "No expiry"; "Refill by 12 Dec 2026") · **status word** (`EXPIRED` for bucket `expired`; `SOON` for `d7` and `d30`; else empty) · **Check** (an empty box).
4. **Row order inside a location:** due date ascending, no-date rows last, then name. One row per batch.
5. **After the tables:** "Missing from the essentials checklist: Battery radio (0 of 1) · Whistle (0 of 1)", omitted when nothing is missing.
6. **Footer on every page:** "Made with MyPrepstock on this phone." plus the Open Food Facts line (§10.2 rule 7), and "Page 1 of 2".
7. **Pagination:** table header rows repeat on each page (`headerRows: 1`); a location heading is kept with at least its first two rows.
8. Statuses are words, never colour. Text is in the app language; numbers and dates use §14.4.
9. **Fonts:** pdfmake's bundled Roboto, cut to Latin (`services/pdf/fonts/`), which covers Portuguese and the other Latin-script languages. pdfmake and the font file are a separate lazy chunk (§18.1). Russian uses a Latin + Cyrillic cut loaded as a ru language file; Japanese and Simplified Chinese print as HTML instead of a PDF (§14.7).
10. The screen passes the blob to `platform.shareFile`; for the HTML sheet (ja, zh-Hans) it calls `platform.printHtml` (§10.8, §14.7).
11. **The shopping list** (`services/pdf/shopping.ts`) reuses the page frame, fonts, header style and footer: title "Shopping list", the household line, "14 lines to buy. Amounts are rounded up…", then one table per aisle (category `sortOrder`) with the columns **Got** (an empty box) · **Item** · **Qty** · **Unit** · **Why**. Only what is still to buy (not ticked, not left out). Japanese and Chinese print it as HTML like the inventory sheet.

### 10.7 Purchases (iOS tip jar)

```ts
export type TipId = 'small' | 'medium' | 'large';
export interface TipProduct { id: TipId; storeId: string; localizedPrice: string }
export interface PurchasesService {
  readonly available: boolean;                          // true on iOS only
  loadProducts(): Promise<{ ok: true; products: TipProduct[] } | { ok: false; error: 'storeUnavailable' }>;
  purchase(id: TipId): Promise<'purchased' | 'cancelled' | 'pending' | 'failed'>;
}
```

1. iOS only. `cordova-plugin-purchase` is listed only in `ios.includePlugins`; `purchases.none.ts` (`available: false`) is used on Android and the PWA, and the plugin's code is not imported there.
2. Three **consumable** products: `com.myprepstock.app.tip.small`, `com.myprepstock.app.tip.medium`, `com.myprepstock.app.tip.large`.
3. Prices are never in the app: `localizedPrice` comes from StoreKit. Until products load, each row shows a spinner in place of the price; if loading fails (offline, store unavailable), the sheet says "The App Store cannot be reached right now" and the buttons are disabled.
4. A purchase is finished (acknowledged) immediately on approval. There is no receipt validation server, no restore button (consumables), and **no effect on any feature**: nothing is stored except that the sheet shows "Thank you" for that session.
5. `pending` (Ask to Buy) shows "Waiting for approval". `cancelled` shows nothing.
6. Android: Settings → "Support MyPrepstock" opens the external donation link in the browser (`platform.openExternal`). The link is a build-time constant `VITE_DONATION_URL`; **if it is empty the row is not rendered** (no placeholder). PWA: no support row at all (hosting decision: no donation asks on Vercel-hosted pages).
7. `capabilities.tips` and `capabilities.donationLink` drive which row appears.

### 10.8 Platform

```ts
export interface PlatformCapabilities {
  systemNotifications: boolean; snapshotFiles: boolean; tips: boolean; donationLink: boolean;
  openAppSettings: boolean; haptics: boolean; shareFiles: boolean;
}
export interface PlatformService {
  readonly platform: 'ios' | 'android' | 'web';
  readonly appVersion: string;          // "1.0.0"
  readonly buildNumber: string;         // "1"
  readonly capabilities: PlatformCapabilities;
  // connectivity
  isOnline(): boolean;
  onOnlineChange(cb: (online: boolean) => void): () => void;
  // lifecycle
  onResume(cb: () => void): () => void;
  onPause(cb: () => void): () => void;
  onBackButton(cb: () => boolean): () => void;          // Android; return true when handled
  // feedback
  haptic(kind: 'selection' | 'success' | 'warning'): void;
  // leaving the app
  shareFile(fileName: string, data: string | Blob, mimeType: string): Promise<'shared' | 'saved' | 'cancelled' | 'failed'>;
  printHtml(html: string, fileName: string): Promise<'printed' | 'shared' | 'saved' | 'cancelled' | 'failed'>;  // §14.7
  shareText(text: string, title?: string): Promise<'shared' | 'copied' | 'cancelled' | 'failed'>;           // rule 9
  copyText(text: string): Promise<boolean>;                                                                // rule 9
  keepAwake(on: boolean): Promise<boolean>;                                                                // rule 10
  openExternal(url: string): Promise<void>;
  openAppSettings(): Promise<void>;
  // chrome
  setStatusBarStyle(style: 'light' | 'dark'): void;
  hideSplash(): void;
}
```

1. **Connectivity** is `navigator.onLine` plus the `online` / `offline` window events on all three targets (they are reliable inside both WebViews). It is a hint for copy and for skipping doomed requests; correctness never depends on it, because every lookup has a timeout. No `@capacitor/network` plugin.
2. **Lifecycle:** native uses `@capacitor/app` (`appStateChange`, `backButton`); web uses `visibilitychange`.
3. **Haptics** (`@capacitor/haptics`; no-op on web): `selection` on single-tap answers and steppers, `success` on Saved and on a decoded barcode, `warning` on a destructive confirmation.
4. **shareFile:** native writes the file to `Directory.Cache/share/` and calls `Share.share({ files: [uri] })`; the cache folder is emptied at start-up. Web uses `navigator.share({ files })` when `navigator.canShare` allows it, else a download link; `'saved'` is returned for the download path.
5. **openExternal:** `window.open(url, '_blank')`, which Capacitor hands to the system browser on native (T20 verifies on both devices) and which opens a new tab on web. No in-app browser plugin. Used for the ANEPC source link, Open Food Facts, licences, source code and the donation link. These are navigations by the user, not app network calls (§15).
6. **openAppSettings:** opens the app's page in system Settings (native only).
7. **Back button (Android):** closes the top sheet or modal, else goes back in the add flow (§9.4 `back`), else navigates back, else (on a root tab) minimises the app. As built in T20 (`ui/components/AppShell/back.ts`, Ionic's own hardware-back handling off): app sheets register a handler while open (`useBackClose`), Ionic overlays are dismissed by the shell; with no history left a page goes to the Dashboard; the press is declined only on the Dashboard root and Welcome, and the platform then minimises the app. The behaviour table is `back.test.ts` (unit) and `tests/e2e/native-polish.spec.ts` (end to end).
8. **Status bar and splash:** `@capacitor/status-bar`, `@capacitor/splash-screen`; the splash is hidden after the start-up gate finishes.
9. **shareText / copyText** (the shopping list, [`design/shopping-list.md`](design/shopping-list.md) SL 10): native `Share.share({ text })`; web `navigator.share({ text })` when the browser has it, else the clipboard (`'copied'`). The app sends nothing itself.
10. **keepAwake** (shopping list SL 7, "in the shop"): web, the Screen Wake Lock API, feature-detected, else `false`; iOS, `UIApplication.shared.isIdleTimerDisabled` through the app's own `KeepAwake` plugin (`ios/App/App/KeepAwakePlugin.swift`, registered in `MainViewController`); Android, `FLAG_KEEP_SCREEN_ON` on the activity window through the same plugin (`KeepAwakePlugin.java`, registered in `MainActivity`; no permission, no Gradle dependency, no Play Services). Requested when shop mode opens, released on leaving it, on pause and after 30 minutes without a touch; asked again on resume. "Screen stays on" is shown only when it returned `true`.

### 10.9 Label reader ("Read from label")

Decision record: [ADR-0009](adr/0009-label-ocr.md); design: [label-check.md §4](design/label-check.md). `services/labelReader/`, the same shape as the scanner:

1. **Contract** (`types.ts`): `status(langs)` (what must be downloaded), `download(langs, onProgress, signal)`, `read(photo, langs, signal)` → a page of lines and words with boxes and confidence, `clearData()`. Created lazily (`index.ts`): nothing is in the initial JS.
2. **Engines:** iPhone uses Apple Vision only, through the app's own iOS-only plugin `LabelReader` (`ios/App/App/LabelReaderPlugin.swift`, registered in `MainViewController` like AppSettings; `VNRecognizeTextRequest`, accurate level; `visionReader.ts`). Vision covers all ten app languages on iOS 16 and later (Polish with the English model). Its languages are read at run time; a label language Vision lacks (iOS 15: Japanese, Russian, Chinese) ends on the could-not-read screen with "Type it instead". The iPhone never downloads the engine and never runs the WebAssembly reader (owner decision, 1 Dec 2026). Android and the PWA use tesseract.js 7 (LSTM only, relaxed-SIMD/SIMD/plain core chosen at run time) in a Web Worker.
3. **One engine at a time**, terminated after every reading; a reading stops after 15 s and ends as "could not read" (`reader.ts`).
4. **Files:** `dist/ocr/` (engine about 1.1 MB gz, language data 0.7–3 MB each), versioned paths, checked against the SHA-256 recorded at build time. Never a CDN: `workerPath`, `corePath` and `langPath` are always our own. PWA: left out of the precache and cached at run time in `mp-ocr`, with the reader's own chunks. Android: downloaded on first use from the web app's origin (`OCR_ORIGIN`, https://app.myprepstock.com) by `@capacitor/file-transfer` into `Directory.Data/ocr/` and loaded back through Capacitor's file URL on the WebView's own origin; `scripts/strip-native-ocr.mjs` keeps `ocr/` out of both binaries. iPhone: none. After an app update, the files of an earlier version are pruned (the `mp-ocr` cache's `ocr/` entries, Android's older folders), lazily on the first use and never while a reading or a download runs.
5. **Languages:** the app language plus English at first use; another alphabet (Cyrillic, Japanese, Chinese) from the could-not-read screen, downloaded when needed (Android and the PWA; on iPhone Vision has it built in or the reading ends as "could not read").
6. **Preprocessing** before Tesseract (`preprocess.ts`, pure): grayscale, 3×3 median, auto-contrast, deskew by projection profile of the ink edges, scale only when the print is small; single-block segmentation. No adaptive threshold.
7. **The photo** lives in memory from the shutter to the end of the result screen and is never stored or sent. The values go through `domain/labelRead.ts` to the result screen, and only the confirmed ones reach the check card (source `label`), where rules R1–R13 run.

---

## 11. State management and UI data flow

Decision record: [ADR-0005](adr/0005-state-management.md). **The database is the store.** There is no Redux, Zustand or other global state library.

### 11.1 Rules

1. **Persistent state** lives in Dexie. Screens read it with `useLive(query, deps)` (`ui/hooks/useLive.ts`, a thin wrapper over `useLiveQuery` from `dexie-react-hooks`) and re-render when any row the query touched changes, whoever wrote it (this screen, another screen, an import, the lookup queue).
2. **Writes** call a function from `data/operations` or a repository, through a hook (`useOperations()`), and do not update any local copy: the live query delivers the new state. No optimistic UI layer is needed, because a local IndexedDB write commits in a few milliseconds.
3. **Derived state** (readiness, buckets, gaps, use order) is computed in render with `useMemo` from live rows and `today`, by calling `domain/` functions. It is never stored.
4. **Ephemeral UI state** (the add-flow reducer, filter sheet, search text, stepper values, toasts) is React state: `useReducer` for the add flow, `useState` elsewhere. It is not persisted, except the inventory filter, which is kept for the session in memory.
5. **Services** come from `useServices()` (React context filled in `main.tsx`). Components never import a service implementation.
6. `useLive` returns `undefined` while loading; pages render their skeleton (list placeholders with the same row heights) for that frame, never a spinner page.

### 11.2 Read models (`data/queries.ts`)

| Query | Returns | Used by |
|---|---|---|
| `inventorySnapshot()` | live `{ household, pets, settings, categories, locations, products, batches }` | Dashboard, add flow, PDF, reminders planner. One read of all small tables; everything else derives from it in memory. |
| `productWithBatches(id)` | product, its live batches, its live events | Item detail |
| `findProductByBarcode(barcode)` | product or null | resolveBarcode |
| `currentKitReview()` / `lastCompletedKitReview()` | row or null | Kit review, Reminders, planner |
| `counts()` | products with stock, live batches, locations in use | Inventory header, PDF header |

Hooks built on them: `useInventory()`, `useReadiness()` (= `computeReadiness(useInventory(), useToday())`), `useDueList()`, `useEssentials()`, `useProduct(id)`, `useSettings()`, `useOnline()`, `useToday()`.

### 11.3 Flow of one user action ("Use 1 bottle")

```
ItemDetailPage ── tap ──▶ ops.useStock(productId, 1)
                              └─ rw transaction: planUse (domain) → write batches + events (data/write) → changeLog
Dexie liveQuery fires ──▶ useProduct(id), useReadiness(), useDueList() recompute ──▶ screens re-render
side effects, each subscribed to the same change: BackupService (5 s debounce) · NotificationScheduler (2 s debounce)
ItemDetailPage shows UndoToast(groupId) for 6 s ──▶ ops.undo(groupId)
```

### 11.4 Start-up sequence (`App.tsx`)

```
1. apply appearance from localStorage mirror (avoids a theme flash)        2. open db, seed if new
3. restore check (§10.4.6)                                                 4. i18n init with settings.language
5. hide splash                                                             6. route: onboarding if not completed, else tabs
7. after first paint: backup.start(), notifications.reconcile('start'), lookupQueue.drain(), scanner.preload() when idle
```

`localStorage` holds only a mirror of `appearance` and `language` for the first paint; the database stays the source of truth.

### 11.5 Routes

| Path | Screen | Artboard(s) |
|---|---|---|
| `/welcome` | Welcome | Main |
| `/onboarding/household`, `/onboarding/preferences` | Onboarding | Onboarding-Household, Onboarding-Preferences |
| `/tabs/dashboard` | Dashboard | Dashboard, -Empty, -PT, -Android |
| `/tabs/inventory` | Inventory | Inventory, Inventory-Empty |
| `/tabs/inventory/:productId` | Item detail | Item-Detail, Item-Detail-Undo |
| `/tabs/scan` (iOS and PWA tab) · `/scan` (Android, full screen from the FAB) | Scan | Scan, Scan-Android, Scan-Camera-Denied |
| `/add` (modal over the current tab) | Add flow | Add-1 … Add-7, prototype |
| `/tabs/expiring` | Expiring | Expiring |
| `/tabs/settings` | Settings | Settings, Settings-Android |
| `/tabs/settings/household`, `/targets` | Household and target editors | reuse onboarding components |
| `/tabs/settings/reminders` | Reminders | Reminders, Reminders-Denied |
| `/tabs/settings/data` | Export & import | Export-Import |
| `/tabs/settings/about` | Licences, attributions, version | Settings (About group) |
| `/kit-review` (modal) | Kit review | Kit-Review |
| `/restore` | Restore (start-up gate only) | — (uses the Empty-state layout) |
| `/shopping` (page over the current tab; `?scope=`, `?mode=shop`, `?line=`) · `/shopping/bought` | Shopping list, "Add what you bought" ([`design/shopping-list.md`](design/shopping-list.md) SL 4) | 129–145 |
| `/tabs/shopping`, `/tabs/shopping/bought` (desktop: a sidebar section, key 4; Settings is key 5) | Shopping list on the desktop layout | 145 |

Tab bar on iOS: Dashboard / Inventory / Scan (centre) / Expiring / Settings. Android: a four-destination navigation bar (Dashboard / Inventory / Expiring / Settings) plus an extended "Scan" FAB on Dashboard and Inventory.

---

## 12. Theming

### 12.1 Token layers (`ui/theme/`)

1. **`tokens.css`** copies the `kit.css` custom properties under an `--mp-` prefix (`--mp-bg`, `--mp-card`, `--mp-ink`, `--mp-pine`, `--mp-b7b` …), unchanged in value, with the light set and the dark set. `material.css` adds the `android.css` overrides (`--mp-bg`, `--mp-card`, `--mp-nbar`, `--mp-fabb`, `--mp-fabt`, `--mp-mout`) under Ionic's `.md` mode class.
2. **`ionic-map.css`** points Ionic's variables at the tokens. Ionic's own dark palette files are **not** imported.

| Ionic variable | Token | Light | Dark |
|---|---|---|---|
| `--ion-background-color` | `--mp-bg` | `#EEF1EF` (md `#F4F7F5`) | `#0E1412` (md `#101513`) |
| `--ion-text-color` | `--mp-ink` | `#14201C` | `#F1F5F3` |
| `--ion-color-primary` | `--mp-pine` | `#0F5C4D` | `#6FCDB5` |
| `--ion-color-primary-contrast` | `--mp-onpine` | `#FFFFFF` | `#06241D` |
| `--ion-color-primary-shade` / `-tint` | `--mp-pined` / mix | `#0A4338` | `#BFEBDD` |
| `--ion-color-danger` | `--mp-danger` | `#8C2A1A` | `#FF9B88` |
| `--ion-color-medium` | `--mp-ink2` | `#4D5A55` | `#A9B5AF` |
| `--ion-card-background`, `--ion-item-background` | `--mp-card` | `#FFFFFF` | `#1A2320` (md `#1C2421`) |
| `--ion-item-border-color`, `--ion-border-color` | `--mp-line` | `#DCE2DE` | `#2F3A36` |
| `--ion-toolbar-background` | `--mp-bg` | | |
| `--ion-tab-bar-background` | `--mp-tabbg` (md `--mp-nbar`) | `rgba(255,255,255,.96)` | `rgba(20,28,25,.96)` |
| `--ion-tab-bar-color` / `-selected` | `--mp-ink2` / `--mp-pine` | | |
| sheets (`ion-modal` `--background`) | `--mp-sheet` | `#EEF1EF` | `#161E1B` |
| toast (`--background`, `--color`, `--button-color`) | `--mp-toastb`, `--mp-toastt`, `--mp-toasta` | | |
| `--ion-font-family` | ios: `-apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", system-ui, sans-serif`; md: `Roboto, "Noto Sans", "Inter", system-ui, sans-serif` | | |

   Each `--ion-color-*` also needs its `-rgb`, `-contrast-rgb`, `-shade` and `-tint` companions; T2 generates them from the token values. Status badges (`bx`, `b7`, `b30`, `b90`, `bok`, `bto`), meters, chips and summary chips are app components styled directly with `--mp-*` tokens, not Ionic colours.
3. **Shape and size constants:** card radius 12 px (md 16 px), control radius 10 px, gutters 16 px, minimum target 44 px (md 48 px), tabular numerals (`font-variant-numeric: tabular-nums`) on every quantity.

### 12.2 Appearance setting

```css
:root { /* light tokens */ }
@media (prefers-color-scheme: dark) { :root:not(.theme-light) { /* dark tokens */ } }
:root.theme-dark { /* dark tokens */ }
```

`ui/theme/appearance.ts` sets the class on `<html>`: `system` → no class; `light` → `theme-light`; `dark` → `theme-dark`. It also sets `color-scheme`, the `theme-color` meta tag and the status bar style (`platform.setStatusBarStyle`), and re-applies them when the system scheme changes. The default is System. The Scan screen and the camera sheet use fixed dark colours in both themes. The PDF is always light.

### 12.3 iOS and Material modes

Ionic picks the mode from the platform: `ios` on iPhone and iPad, `md` on Android. The PWA follows Ionic's default (iOS mode on Apple devices, Material elsewhere). The mode is never overridden per component. Mode-specific structure (tab bar with a centre Scan tab, versus navigation bar + FAB; large titles versus top app bar; toast versus snackbar position) is decided once in `ui/components/AppShell`.

### 12.4 Fonts

System fonts are the design: San Francisco on iOS, Roboto on Android. Inter (SIL OFL) is bundled as variable `woff2` cuts in `public/fonts/` (latin and Latin Extended-A precached; Cyrillic only while Russian is active) and declared as the fallback for PWA users on systems with neither. Japanese and Chinese use the system CJK fonts. No font is loaded from the network. Details per script: §14.7.

---

## 13. Illustrations

Illustrations are delivered by task T30 (SVG, light and dark variants, bundled). Until then every slot renders a neutral category icon, so screens are built now and T30 only adds assets. No 3D, no remote images. Photographs appear as tiles where they aid recognition and at the hero moments of §13.6 (owner decisions, 25 and 26 Nov 2026); never in rows, chips or buttons, which keep the flat SVG drawings and line icons.

### 13.1 Registry (`ui/illustrations/registry.ts`)

```ts
export interface IllustrationEntry {
  /** Bundled asset URLs (Vite imports), or null until T30 delivers. */
  light: string | null;
  dark: string | null;
  /** i18n key in the `illustrations` namespace; ignored when decorative. */
  altKey: string;
  /** True = hidden from assistive technology (alt=""). */
  decorative: boolean;
  /** Fallback icon name from the app's icon set. */
  fallbackIcon: IconName;
  /** The photograph shown in place of the drawing at the hero sizes, and at the tile sizes on request (§13.6), or null. */
  photo: PhotoId | null;
}
export const ILLUSTRATIONS: Record<IllustrationId, IllustrationEntry>;
export const PHOTOS: Record<PhotoId, PhotoEntry>; // { src, srcSet, altKey }
```

`IllustrationId` (in `types.ts`): `goBag`, `waterTank`, `bottledWater`, `cans`, `riceBucket`, `firstAidKit`, `batteries`, `headlamp`, `radio`, `stove`, `waterFilter`, `clipboard`, `petFood`, `toolbox`. T30 may add ids; it must not rename these.

### 13.2 Image slot (`ui/illustrations/ImageSlot.tsx`)

```ts
export interface ImageSlotProps {
  id: IllustrationId;
  /** hero ≈ 240 px tall · empty ≈ 160 px · tileL = 96 px · tile = 72 px · tileS = 56 px · row = 40 px (all square) */
  size: 'hero' | 'empty' | 'tileL' | 'tile' | 'tileS' | 'row';
  /** Overrides the registry's decorative flag for this use. */
  decorative?: boolean;
  /** Photograph variant (§13.6): unset = the id's own photograph at hero and empty only;
   *  true = also at the tile sizes; a PhotoId = that photograph; false = always the drawing. Never at row. */
  photo?: boolean | PhotoId;
}
```

Contract:

1. Picks `light` or `dark` from the resolved theme (§12.2). The Scan sheets always use `dark`.
2. If the asset for the theme is `null`, renders the **fallback**: a rounded tile (`--mp-pinet` background, `--mp-pined` icon) with `fallbackIcon`, at the same outer size. Layout never shifts when T30's assets arrive.
3. Reserves its box (fixed `width` / `height` or `aspect-ratio`) before the image loads; `loading="lazy"` for `row` and the tile sizes.
4. Accessibility: decorative → `alt=""` and `aria-hidden`; otherwise `alt = t(altKey)`.
5. SVGs are loaded as `<img>` files (not inlined), so they are cached by the service worker and cannot run scripts.

### 13.3 Where slots appear

| Screen | Slot | Id | Size | Decorative |
|---|---|---|---|---|
| Welcome hero | above the headline | `goBag` (photo `welcome`) | hero | no |
| Dashboard, empty | in the readiness card | `clipboard` (photo `water`) | empty | yes |
| Inventory, empty | above "No items yet" | `riceBucket` (photo `riceBucket`) | empty | yes |
| Inventory, no results | inset card | `clipboard` (photo `headlamp`) | tile | yes |
| Expiring, empty ("Nothing to act on") | centre | `cans` (photo `clipboard`) | empty | yes |
| Kit review header | beside the progress | `clipboard` (photo `firstAidKit`) | tile | yes |
| Add flow, Saved | in place of the tick circle's background art | category illustration of the saved product (its photo when it has one) | tile | yes |
| Add flow, Found sheet | the 72 px product tile | category illustration (photo) | tile | yes |
| Dashboard, Water and Food cards | beside the name and the amount | `bottledWater`, `cans` (photo) | tileS | yes |
| Inventory, category group headers | before the category name; only in the plain grouped list (not while searching, not sorted by date added, not with one category selected) | the category's illustration (photo) | tileS | yes |
| Item detail header (the desktop detail pane header) | before the name | `productIllustration` (photo) | tile (tileL in the pane) | yes |
| Inventory rows | product placeholder | category illustration (drawing, never a photograph) | row | yes |
| Essentials checklist rows | leading art | `EssentialItem.illustrationId` or category | row | yes |

### 13.4 Category → placeholder mapping

Stored on the category (`Category.illustrationId`, §4.4): water → `bottledWater`, food → `cans`, medicine → `firstAidKit`, light & power → `headlamp`, fuel & cooking → `stove`, pets → `petFood`, tools & other and custom categories → `toolbox`. `productIllustration(product, category)` in `ui/illustrations` returns `waterTank` for `kind = 'waterContainer'`, else the category's id.

### 13.5 Budget

All illustration assets together ≤ **300 KB** uncompressed on disk (both themes), each file ≤ 30 KB, SVG optimised with SVGO, no embedded raster images or fonts, no external references. CI checks this with `npm run check:illustrations` (`app/scripts/check-illustrations.mjs`), which also rejects scripts, text, CSS styling, a missing `viewBox` and a missing theme variant. The files are generated by `app/scripts/gen-illustrations.mjs` (one drawing per id, one palette per theme) and are emitted as separate hashed files, never inlined, so the service worker precaches them.

### 13.6 Photographs

Owner decisions, 25 and 26 Nov 2026 (`docs/design/photo-tiles.md`): the gear photographs made for the website are used in the app as **photos as tiles where they aid recognition; never in rows, chips or buttons**. Two kinds of place:

- **Hero moments**, the photograph is the default: the Welcome hero, the empty states (Dashboard, Inventory, Expiring), the Kit review header and the add flow's Saved confirmation, plus Inventory no-results.
- **Tiles of 56 to 96 px**, the photograph is opt-in (`photo`): the Dashboard Water and Food cards and the Inventory category group headers (`tileS`, 56 px), the item detail header, the Found sheet and Saved (`tile`, 72 px) and the desktop detail pane header (`tileL`, 96 px). Every tile is decorative (`alt=""`): the name is always in text beside it. The 320 px file serves all three tile sizes at 3x.

Never a photograph: rows (Inventory, Expiring, checklist, Settings, the desktop table), category chips, tab bar, sidebar and every button. They keep the flat drawings and line icons. A category without a photograph (`toolbox`: Tools & other and every custom category) shows its drawing in the tile, at the same size.

The Water card shows `bottledWater` and the Food card the single tin, `cans`. `goBag` is the packed backpack alone, for the go-bag card and its empty state (`photo="goBag"`: the registry keeps `welcome` as the Welcome hero's photograph of the `goBag` id).

| Photo id | Shows | Used at |
|---|---|---|
| `welcome` | go bag, with stacked jerricans behind and the first aid kit in front | Welcome hero (not decorative: alt `photoWelcome`) |
| `water` | stacked jerricans and a pack of bottled water | Dashboard, empty |
| `riceBucket` | two sealed food buckets | Inventory, empty |
| `clipboard` | a blank checklist on a clipboard | Expiring, empty |
| `headlamp` | a headlamp | Inventory, no results |
| `firstAidKit` | the first aid kit | Kit review header; Saved (medicine) |
| `goBag` | the packed go-bag alone | Go-bag card and empty state (`photo="goBag"`) |
| `bottledWater`, `waterTank`, `cans`, `stove`, `petFood` | water pack, jerricans, one tin, the stove, a pet food bag | Saved, and the tiles (Dashboard cards, group headers, item detail, Found sheet), by the product's illustration id |

Saved and the tiles show the photograph of the product's illustration id; ids without one (`batteries`, `radio`, `waterFilter`, `toolbox`) keep their drawing there.

Rules:

1. **Files.** `ui/illustrations/photo-assets/<photo>-<width>.webp`: transparent square cut-outs with a baked contact shadow, built by `app/scripts/gen-photos.py` from `docs/site/gear-originals/`. Every photograph has a 320 px file (`goBag` is cut by `gen-photos.py` from `go-bag.png`, the same original as the Welcome scene); the three empty-state photographs add 480 px and the Welcome hero 640 px. One file serves both themes.
2. **Frame.** The panel is CSS on the `<img>` (`.mp-slot--photo`): the same rounded square as the drawings (15 % corner, `#DBEAE4` light, `#1F3D35` dark), with a soft light behind the object so the pine-green gear separates from the dark panel. No text, logos or faces in any image.
3. **Markup.** `<img>` with `src` (320), `srcset` in `w` units, `sizes` equal to the slot edge (240, 160, 96, 72 or 56 px), `width` and `height` set, `decoding="async"`, and `loading="lazy"` for the tile sizes. The photograph is a square as tall as the slot, so the layout is the same as with the drawing.
4. **Offline.** The files are Vite assets (hashed, never inlined, never remote) and are in the PWA precache; nothing is fetched from the network. `tests/e2e/photos.spec.ts` checks it.
5. **Budget.** All photograph files together ≤ **300 KB**, each ≤ 60 KB; `npm run check:illustrations` checks names, sizes and the budget. The PWA precache budget was raised to 4.5 MB for them, and later to 5 MB (§18.1).
6. **Licence.** The photographs are AI-generated, so they are not GPL: they are **generated third-party assets**. The record (tool, date, prompt source, the owner-confirmed terms, the processing of each file) is `ui/illustrations/photo-assets/NOTICE.txt`; Settings > About lists them with the third-party licences (`scripts/licenses.mjs`). A new image needs the same record before it ships.

---

## 14. i18n

### 14.1 Setup, the locale model and loading

`i18next` + `react-i18next` + `i18next-icu` (ICU MessageFormat for plurals and selects, CLDR plural rules through `Intl.PluralRules`: `pl` and `ru` use one / few / many / other, `ja` and `zh-Hans` other only). `fallbackLng: 'en'`. Language comes from `settings.language`; changing it calls `setLanguage`, which loads the language's files, calls `i18n.changeLanguage`, updates `<html lang>` and `dir`, and triggers a notification reconcile.

**Locale model** (`domain/languages.ts`, the single source of truth). v1 has ten languages: `en`, `pt-PT`, `es`, `fr`, `de`, `it`, `pl`, `ru`, `ja`, `zh-Hans` (no pt-BR). Each has its code (the stored `Settings.language`), its native name ("Deutsch", "Русский", "日本語", "简体中文", never translated), a BCP 47 tag for `Intl` (`en-GB`, `de-DE`, `zh-Hans-CN` …), a script (`latin`, `cyrillic`, `cjk`) and a direction (all `ltr`; the field exists for a future RTL language). `Language` is derived from the list; the export schema's enum, the settings validation, the picker, detection, fonts and the PDF path all read it.

**Offered languages** (`i18n/languages.ts`). A build offers the languages in `VITE_LANGS` (`en,pt-PT,de` or `all`; default all ten, which is what production ships since 25 Nov 2026; English is always in). A store build (`vite build` without the test flags) also drops every locale still marked untranslated (§14.5), with a build warning, so production never shows English under another language's name. All ten are translated, so production offers all ten; `en` and `pt-PT` are bundled and precached (`BUNDLED_LANGUAGES`), the other eight are lazy packs that are not precached. The Vite plugin `scripts/language-packs.ts` computes the list and injects it as `__MP_LANGUAGES__`, with each locale's status as `__MP_LANGUAGE_STATUS__`. A stored language the build does not offer (a backup from a dev build) is kept in settings and shown as English.

**Device language on first run** (`matchLanguage`): the first device locale that maps to an offered language wins, else English. `es-MX` → `es`, `pt-BR` → `pt-PT`, `zh-CN`, `zh-SG` and `zh-Hans-*` → `zh-Hans`; Traditional Chinese (`zh-TW`, `zh-HK`, `zh-Hant-*`) has no match and falls through to the next locale. The country preset is independent (region PT → `pt`, else `custom`, `docs/presets.md`).

**Loading.**

1. **en and pt-PT** are bundled and precached. Only the shell's namespaces (`common`, `units`, `categories`, `locations`, `illustrations`, `presets`, `startup`) are imported statically in `i18n/index.ts`. Each screen namespace (`onboarding`, `dashboard`, `inventory`, …) is its own lazy chunk, listed in `LAZY`: `withNamespaces` loads it in en and pt-PT together with the page chunk that uses it (AppShell), so a page never paints raw keys and the initial JS stays within §18.1. Keys stay typed from the `en` files through type-only imports.
2. **Every other offered language is a language pack.** The plugin serves `virtual:mp-language-packs` (a lazy chunk; empty in a build that offers only en and pt-PT) mapping each pack language and namespace to a hashed JSON file emitted under `assets/i18n/<lang>/` (identical placeholder files are emitted once and shared). `i18n/packs.ts` fetches a file only when its language is the app language: the shell namespaces before the first paint (`initI18n` awaits them), the screen namespaces with their page chunk. Nothing of a language that is not active is fetched.
3. **Not precached.** The PWA precache excludes `assets/i18n/**` and the Cyrillic font (`globIgnores`). When a pack language becomes active, `cacheLanguageFiles` stores all of its files (namespaces, its script font, ru's Cyrillic PDF font) in the `mp-languages` cache, reads from that cache first, and drops files of older builds; a Workbox `CacheFirst` route serves the same cache to the service worker, so the language works offline from then on. Native builds serve the files from inside the app. A file that cannot be loaded (offline before it was ever cached) never blocks the UI: its strings fall back to English.
4. **Missing keys** fall back to `en` (`fallbackLng`). Dev builds log `[i18n] missing <lng>:<ns>:<key>; showing en` once per key (an i18next post-processor).
5. **Pseudo-locale `en-XA`** (`i18n/pseudo.ts`, dev and test-flag builds, `?pseudo=1`): every message is accented, about 40% longer (with a 12-letter word, like German compounds) and bracketed. `tests/e2e/overflow.spec.ts` uses it (§14.7). `?lang=<code>` sets the app language at start-up in the same builds.

Measured with T31 (`npm run budget`): initial JS 323.1 → 325.7 KB gzip; precache 3918.5 → 3947.1 KB (118 → 121 files: the Latin Extended-A Inter cut, the empty pack chunk and the CJK print writer). A build with every language offered adds nothing to the precache: the packs are runtime-cached.

### 14.2 File layout

```
i18n/locales/en/     common.json  onboarding.json  dashboard.json  inventory.json  item.json  scan.json
                     add.json  expiring.json  settings.json  reminders.json  kitReview.json
                     exportImport.json  pdf.json  notifications.json  support.json  errors.json
                     units.json  categories.json  locations.json  presets.json  illustrations.json
i18n/locales/pt-PT/  the same files
i18n/locales/{es,fr,de,it,pl,ru,ja,zh-Hans}/  the same files (T31: English placeholders, see 14.5)
```

One namespace per file, named after the screen or domain. `common` holds shared words (Back, Cancel, Done, Undo, Offline).

### 14.3 Key naming

1. `namespace:section.element[.variant]`, camelCase segments, English meaning in the key, never the English sentence: `dashboard:cover.headline`, `add:nf.offline.title`, `add:saved.batch.merged`, `expiring:actions.remindIn7`.
2. Accessibility labels end in `.a11y`: `dashboard:offline.a11y`.
3. No string concatenation in code. Variables are named ICU arguments: `"merged": "Added to your {location} batch ({date}): {before} → {after} {unit}"`.
4. **Plurals** use ICU: `"toActOn": "{count, plural, one {# batch to act on} other {# batches to act on}} in the next {days} days"`. pt-PT has `one` and `other` (and `many` for millions, which may copy `other`).
5. **Units** are plural messages: `units:bottle` = `"{count, plural, one {bottle} other {bottles}}"`; pt-PT `"{count, plural, one {garrafa} other {garrafas}}"`. `formatQuantity(count, unit)` in `i18n/format.ts` produces "12 bottles".
6. Built-in categories and seeded locations: `categories:<nameKey>`, `locations:<nameKey>`.
7. Keys are typed: `i18n/index.ts` declares the resource type from the `en` files so a missing key is a compile error.

### 14.4 Dates and numbers (`i18n/format.ts`)

All formatting goes through these helpers, which wrap `Intl` with the **formatting locale**: the device locale if its language matches the app language (so an American reading English gets "Nov 24, 2026"), otherwise `en-GB` for English and `pt-PT` for Portuguese.

| Helper | en (en-GB) | pt-PT |
|---|---|---|
| `formatDate(d)` | 24 Nov 2026 | 24 nov. 2026 |
| `formatMonth(ym)` | Nov 2027 | nov. 2027 |
| `formatNumber(32480)` | 32,480 | 32 480 |
| `formatNumber(5320)` | 5,320 | 5 320 |
| `formatDays(5.2)` | 5.2 | 5,2 |
| `formatVolume(52500)` | 52.5 L | 52,5 L |
| `formatTime('09:00')` | 09:00 (device 12/24 h preference) | 09:00 |

Other languages use their own CLDR data through `Intl` with the language's tag (or the device locale when its language matches: `de-AT` for an Austrian device): `formatDate` "24. Nov. 2026" (de), "24 nov. 2026" (fr), "24 нояб. 2026 г." (ru), "2026年11月24日" (ja, zh-Hans); `formatDays(5.2)` "5,2" (de, fr, es, it, pl, ru), "5.2" (ja, zh); `formatNumber(32480)` "32.480" (de, es, it), "32 480" with narrow no-break spaces (fr) or no-break spaces (pl, ru); `formatPercent(0.85)` "85 %" (de, fr, ru), "85%" (en, it, pl, ja, zh). Only English cuts short months to three letters; en and pt-PT outputs are unchanged by T31.

- Numbers use `useGrouping: 'always'` so pt-PT four-digit numbers are grouped ("5 320", as on the Dashboard-PT artboard). On engines that ignore the option (iOS < 15.4) "5320" is acceptable.
- `LocalDate` values are formatted with `timeZone: 'UTC'` on a `Date.UTC` value, so the printed day never shifts.
- Relative phrases ("24 days ago", "in 127 days") are ICU plural messages fed by `daysLeft`, not `Intl.RelativeTimeFormat`, so wording matches the design.
- Lists, sentences, counters and unit symbols are never joined by hand in screens or services:
  - `formatList(parts, 'and' | 'enumeration', language?)` uses `Intl.ListFormat` (`conjunction`) with the language's own tag: "Water, food and pet food" (en-GB, never a serial comma), "水、食料" (ja), "水和食物" (zh); `enumeration` joins with the list's middle separator and no conjunction: "2 adults, 1 child", "大人2人、子ども1人".
  - `joinSentences(parts, language?)` puts one space between sentences, none in ja and zh-Hans or after a CJK full stop; `sentenceSpace()` is that gap before a link.
  - `formatQuantity` / `countText` write a counter straight after the number in ja and zh-Hans ("12本", "12瓶"); every other language keeps the space ("12 bottles").
  - `unitSymbol`, `formatVolume`, `formatMass`, `formatKcal` show the international symbols (L, ml, g, kg, kcal) except in Russian (л, мл, г, кг, ккал). Input parsing (`domain/units.ts`) accepts the Latin symbols and the localised ones of every shipped language (л, мл, г, кг; リットル, ミリリットル, グラム, キロ, キログラム; 升, 毫升, 克, 千克, 公斤), any case, full-width forms and the decimal comma. Storage stays canonical ml and g.

### 14.5 Adding strings, and adding a language

1. A change that adds an `en` key adds the `pt-PT` key in the same commit, then runs `npm run i18n:placeholders`, which rewrites every placeholder locale from `en`. The parity test (`i18n/parity.test.ts`) compares the files, the key sets and the ICU argument names of every **translated** locale with `en` and fails on any difference; untranslated locales are reported, not failed.
2. Feature tasks write a careful first pt-PT translation in European Portuguese (the Dashboard-PT artboard is the reference for vocabulary: Painel, Inventário, Ler código, Validades, Definições, Sem ligação, agregado). T22 reviews every string.
3. **Placeholder locales.** Each new language starts as copies of the `en` files with `"_status": "untranslated"` as their first key (`scripts/placeholder-locales.mjs`). The app runs in that language showing English (never keys); the picker marks it "(untranslated)" in dev and test-flag builds; a store build never offers it. A locale counts as translated when none of its files carries the marker.
4. **Translating a placeholder locale (T32).** Translate each file of `i18n/locales/<code>/` in place, keeping keys and ICU arguments (plural categories per CLDR: `pl` and `ru` need `one`, `few`, `many`, `other`; `ja` and `zh-Hans` only `other`), and delete the `_status` line of each finished file. **Tab labels** have two keys each: `common:nav.<tab>` is the full name (screen title and the tab's accessible name) and `common:nav.tabShort.<tab>` is the word shown in the tab bar, where five iOS tabs get about 70 px each at 360 px: give a short word when the full name is longer than about 9 Latin characters (German: "Ablaufende Artikel" → "Ablauf", "Einstellungen" → "Optionen"); `tests/e2e/tab-labels.spec.ts` checks one line per label (T20). When no file has it, the parity test checks the locale strictly and a store build with that code in `VITE_LANGS` offers it. `VITE_LANGS` stays an override (for example `en,pt-PT` for a smaller build); the default is all ten.

**Community review note.** `LANGUAGE_INFO[code].reviewed` is `true` for `en` and `pt-PT` and `false` for the eight machine-translated languages. While the active language is not reviewed, Settings → Language shows, under the list, "This translation hasn't been reviewed by a native speaker yet. Spot something? Tell us." (`settings:language.reviewNote` and `reviewLink`, in all ten locales); the link opens the GitHub issues page through `PlatformService.openExternal`. Set `reviewed: true` when a native review lands and the note disappears for that language.
5. **Adding an eleventh language.** Add its entry to `LANGUAGE_CODES` and `LANGUAGE_INFO` in `domain/languages.ts` (code, native name, BCP 47 tag, script, direction) and to the written-out list in `services/exportImport/schema.ts` (a compile-time check keeps them equal; then `npm run gen:schema`), add the code to `PACK_LANGUAGES` in `scripts/placeholder-locales.mjs`, run `npm run i18n:placeholders`, and check `languageForTag` maps its device tags. A new script needs its fonts (§14.7). No other code changes. A right-to-left language also needs `dir: 'rtl'` and a layout review.

### 14.6 Country presets and their texts

Preset **data** (`presets/pt.ts`) holds numbers, ids, the source URL and i18n **keys**. Preset **texts** live in `presets.json` in every locale: `presets:pt.name`, `presets:pt.basedOn` ("Based on ANEPC guidance."), `presets:pt.disclaimer` ("MyPrepstock is not affiliated with ANEPC."), `presets:pt.sourceTitle`, and `presets:essentials.<id>.label`. Essentials shared by several presets share the label key. The source document may exist in one language only; the link opens it as is.

### 14.7 Fonts, the printable sheet per script, and the overflow check

1. **Latin** (en, pt-PT, es, fr, de, it, pl): the bundled Inter cuts (`public/fonts/`, §12.4): `inter-latin-wght.woff2` and `inter-latin-ext-wght.woff2` (Latin Extended-A, cut from Inter's latin-ext subset: Polish ą ć ę ł ń ś ź ż, also Czech and Romanian; 14 KB). Both precached; `unicode-range` makes the browser fetch a cut only when a page uses it.
2. **Cyrillic** (ru): `inter-cyrillic-wght.woff2` (19 KB), declared from `i18n/fonts.ts` with the FontFace API only while Russian is the app language, excluded from the precache and stored with ru's language files.
3. **CJK** (ja, zh-Hans): system fonts only, chosen by `:lang()` in `ui/theme/fonts.css` (`system-ui, -apple-system, "Hiragino Sans", "Noto Sans CJK JP" …` for ja; `… "PingFang SC", "Noto Sans CJK SC" …` for zh-Hans) so that unified Han characters take their regional forms. No CJK font is bundled.
4. **PDF sheet** (§10.6): Latin languages use the Latin Roboto cut inlined in the pdfmake chunk. Russian uses a Latin + Cyrillic Roboto cut (`Roboto-*-cyrillic.ttf`, 43 KB each), emitted as ru language files under `assets/i18n/ru/`, fetched or read from the language cache the first time a Russian sheet is made (`render.ts`, `{ cyrillic: true }`).
5. **CJK print path:** Japanese and Simplified Chinese get **no pdfmake** (a CJK font would be megabytes). `PdfService.buildInventorySheet()` returns `{ kind: 'html' }`: the same document definition written out by `services/pdf/printHtml.ts` as a print-styled A4 HTML document in the system CJK fonts: header lines, the boxed legend, one table per location whose `<thead>` (location and column titles) repeats on every printed page, tick boxes, the essentials line, and the footer (its page numbers become an `@page` margin box with CSS counters; the "Made with … / Open Food Facts" line closes the document). `PlatformService.printHtml` then opens the system print dialog on the web (`window.print()` on a copy of the sheet shown only to print media, so the user can "Save as PDF"); on native, where WebViews do not implement `window.print()`, it shares the `.html` file through `shareFile`, from where it can be printed or opened in a browser. A print plugin would be needed for a direct native print dialog; none is added in v1. The Print screen says "Print or save as PDF" for these languages.
6. **Overflow check:** `tests/e2e/overflow.spec.ts` renders onboarding (with the language sheet), dashboard, inventory, item, expiring, every settings page, export, print, about, kit review, scan and each add-flow step at 360×800 in the pseudo-locale (iOS and Material) and in the `de` placeholder locale, and fails on horizontal page scroll, an element past the viewport edge, text spilling out of its box, or text cut by a clipping container. Screenshots: `tests/screenshots/t31/`. Layouts fix overflow by wrapping (`overflow-wrap: anywhere`, `min-width: 0`, flexible chips and segments that grow in height, rows whose control moves to its own line), never by truncating safety text.

---

## 15. Network inventory

### 15.1 Calls the app makes

| # | Call | When | Sent | Platforms |
|---|---|---|---|---|
| N1 | `GET https://world.openfoodfacts.org/api/v3.6/product/{barcode}.json?fields=…` | a barcode unknown to this device is scanned or typed, or the pending queue drains; only while "Look up product names online" is on | the barcode; the app language (`lc`) and the field list; the app name and version (User-Agent with a generic contact address on native, query parameters on the PWA); the IP address and the HTTP stack's own headers (on the PWA the browser's User-Agent, `Accept-Language`, `Origin`), as with any request. A barcode is sent again only after months: "not found" is retried after 30 days, a found entry is refreshed once at 180 days | all |

| N2 | `GET https://app.myprepstock.com/ocr/{engine or language file}` (static files, versioned paths) | the first "Read from label" that needs them, after the screen showed the size and the user tapped Download; never again once they are on the device | nothing but the request itself (no query, no identifier, no cookie); the IP address and the HTTP stack's own headers, as with any request | Android only (never iPhone, which reads with Apple Vision); the PWA loads the same files from its own origin |

That is the complete list for the native apps. The shopping list (schema version 4) adds **no** network call: it is worked out on the device, sharing goes through the user's own share sheet or clipboard, printing through the on-device PDF, and keeping the screen on is a local platform call. The sync release (1.x) adds two calls, made only after the user switches sync on; they are listed in §15.4.

The PWA additionally loads **its own files** from its own origin (`app.myprepstock.com`): the app shell, and service-worker update checks. That is hosting, not an app feature, and the privacy policy mentions it.

Not network calls by the app, but worth stating: links the user taps open the system browser (ANEPC source, Open Food Facts pages, licence texts, source code, the Android donation page, system Settings). iOS tips go through StoreKit, operated by Apple.

**Forbidden**, and checked in review (T29) and by a Playwright test that fails on any request to another host: remote fonts, remote images (including Open Food Facts product photos), CDNs (including the zxing `.wasm` default), analytics, crash reporting, update checks on native, remote configuration.

### 15.2 Content Security Policy

For the PWA, as an HTTP header (T25), and the same policy as a `<meta http-equiv>` in `index.html` so the native WebViews get it too (without `frame-ancestors`, which a meta tag cannot set):

```
default-src 'self';
script-src 'self' 'wasm-unsafe-eval';
style-src 'self' 'unsafe-inline';
img-src 'self' data: blob:;
font-src 'self';
connect-src 'self' https://world.openfoodfacts.org;
media-src 'self' blob: mediastream:;
worker-src 'self' blob:;
manifest-src 'self';
object-src 'none';
base-uri 'self';
form-action 'none';
frame-ancestors 'none'
```

- `'wasm-unsafe-eval'` is needed to compile the bundled scanner module and the label reader's engine. The reader's worker and files come from `'self'` (the PWA's own origin, or the native app's file URL on the WebView origin), so "Read from label" needs no change to this policy (ADR-0009). `'unsafe-inline'` for styles is needed by Ionic's component styles; scripts get no inline allowance.
- On native, the Open Food Facts call goes through the native HTTP bridge and is not subject to `connect-src`; the host stays listed for the PWA. The WebView origins (`capacitor://localhost`, `https://localhost`) are `'self'`.
- Development builds add the staging host through an environment-specific policy; production never contains it.
- Other PWA headers (T25): `Permissions-Policy: camera=(self), microphone=(), geolocation=()`, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`.

### 15.3 What the privacy policy must therefore say

1. All inventory, household and settings data is stored only on the device. There is no account and no server run by the project.
2. No analytics, advertising, tracking or crash reporting. The app collects nothing.
3. The one exception: when a barcode new to the device is scanned, its number is sent to Open Food Facts (a third party, with its own terms and privacy policy) to fetch the product name, size and nutrition values. Open Food Facts receives the barcode, the app's name and version, and the device's IP address. This can be switched off in Settings; nothing is sent while the device is offline or the switch is off.
4. Camera: used to read barcodes and, when you ask, the text of a label, on the device; no image is stored or sent.
4a. "Read from label" needs reading data once on Android: it is downloaded from app.myprepstock.com, our own site, as plain files; nothing about the user is sent. On iPhone, labels are read by the phone's built-in reader and nothing is downloaded.
5. Notifications are created on the device; no push service is involved.
6. Backups: export files go only where the user sends them through the share sheet. On iPhone and Android the app keeps an automatic safety copy in its private storage, which is included in the user's own iPhone backup (iCloud or computer) if they have one enabled. On Android it is carried only by a direct transfer to a new phone; it is never sent to Google Drive or any other cloud backup.
7. Tips on iOS are processed by Apple; the project receives no personal data from them. The Android donation link opens an external site.
8. Web app: the hosting provider (Vercel) receives the usual request data (IP address, user agent) when the app's files are loaded.
9. Deleting the app, or "Delete all data", removes everything.
10. App Store privacy label: **Data Not Collected**.

### 15.4 Sync (1.x): additions to this section

**Not in v1.** These apply from the first build that contains sync, and only for a user who switched sync on. Until then §15.1 to §15.3 are complete. Specified in [`sync/spec.md`](sync/spec.md); task S10 applies them to the policy and store texts.

**Calls.**

| # | Call | When | Sent | Platforms |
|---|---|---|---|---|
| N3 | A secure WebSocket (`wss://`) to the household's relay: the project relay `relay.myprepstock.com`, or a relay the user typed | while the app is open and sync is on; never in the background | encrypted envelopes that only the household's devices can open, under a random mailbox key; opaque addresses; padded sizes; the time of writing; the IP address, as with any connection (SYNC-65, sync spec section 9.3). No product, quantity, date, place, name, barcode or device name is readable by the relay | all |
| N4 | `https://relay.myprepstock.com/v1/entitlement…` | at most once an hour at sync start, and when a plan is activated or moved; **never** with a user's own relay | a request signed by the mailbox key; on activation an App Store signed transaction or an activation code, of which the relay keeps only a hash, the plan and the expiry (SYNC-140 to SYNC-142) | all |

Pairing a new device uses N3 on the relay named in the pairing code (SYNC-50 to SYNC-55). With "Use my own relay", no project host is contacted for sync (SYNC-151).

**Content Security Policy.** `connect-src` becomes:

```
connect-src 'self' https://world.openfoodfacts.org https://relay.myprepstock.com wss://relay.myprepstock.com wss:;
```

- `wss:` (any host) is needed because a user may name their own relay (ADR-0010 decision 7). It widens where a compromised page could send data; the sync spec records this as threat T-9. No `https:` wildcard is added: the web app does not fetch a user relay's information document (SYNC-123).
- The native WebViews open the WebSocket themselves, so the same `connect-src` applies to them through the `<meta>` policy.
- `form-action 'none'` stays; the "save to password manager" form never navigates (SYNC-44).
- The "no request to another host" test (§15.1) allows exactly: the Open Food Facts host, the relay host over `wss` and `https`, and, in the own-relay test, the test relay.

**Privacy policy** (replacing or adding to §15.3 for users who sync):

1. Statement 1 becomes: data is stored on the device; **if sync is switched on**, an end-to-end encrypted copy is also stored on the sync relay (run by the project in the EU, or the user's own), which cannot read it.
2. What the relay can see: that a mailbox exists, its approximate size, when it is written, and the connecting IP address while connected, which is not logged (SYNC-126).
3. Retention: the encrypted copy is deleted 90 days after a plan ends, or at once with "Stop syncing and delete synced data"; backups of the relay keep deleted data for up to 30 days (SYNC-125, SYNC-127, SYNC-165).
4. Payment: the relay keeps a hash of the purchase, the plan and its expiry. A code paid by card can be connected to the buyer's email at the payment provider for as long as the refund record is kept (SYNC-152; the period is an owner decision).
5. Recovery: only the user's recovery code or a linked device can restore synced data; the project cannot (SYNC-46).
6. Statement 10 becomes: App Store privacy label **Data Not Linked to You: User Content** (ADR-0010 decision 9), plus Purchases as handled by Apple.

---

## 16. Error, offline and empty states catalogue

"Artboard" names the design to follow; "—" means the state reuses the listed component with new copy.

### 16.1 Empty states

| Id | Screen | Condition | What is shown | Artboard |
|---|---|---|---|---|
| S1 | Dashboard | no product with stock | "Nothing added yet · 0 of 7 days covered", targets already calculated (0 of 70 L, 0 of 37,800 kcal), three starts: Scan your first item / Start from the recommended checklist / Or add an item by hand | Dashboard-Empty |
| S2 | Dashboard | all targets met, nothing missing | gap card replaced by "Your 7-day target is met" | — |
| S3 | Dashboard | nothing in `expired`…`d90` | "Expiring soon" card says "Nothing expires in the next 90 days" | — |
| S4 | Inventory | no products | "No items yet" + Scan barcode / Add manually | Inventory-Empty |
| S5 | Inventory | search or filter matches nothing | "No items match "radio"" + the active filter + "Clear search and filters"; if the text matches a missing essential: "It is on your essentials checklist as missing." | Inventory-Empty (inset) |
| S6 | Expiring | no dated batches, or none within 90 days | illustration + "Nothing to act on" + next due date if any | — (EmptyState) |
| S7 | Item detail | product has no batches (placeholder) | tiles show 0; Use card hidden; "Add batch" row | — |
| S8 | Item detail | no history | History group hidden | — |
| S9 | Kit review | no self-filled water | the water check is omitted | Kit-Review |
| S10 | Export & import | never exported | "No backup yet" in place of the last-backup line | Export-Import |
| S11 | Add flow, location step | no locations (all deleted) | only "New location" | Add-6-Location |

### 16.2 Offline states

| Id | Screen | Behaviour | Artboard |
|---|---|---|---|
| O1 | Dashboard | quiet "Offline" icon and word; a11y "Offline. Everything works. Only new barcode lookups wait for a connection." Shown only while offline | Dashboard |
| O2 | Scan | Offline chip + card "Scanning works offline. Products you have scanned before fill in from this phone. A new one can be named by hand and completed later." | Scan, Scan-Android |
| O3 | Add flow | unknown barcode offline → "New barcode, saved" | Add-1-Product-NotFound-Offline |
| O4 | Add flow | lookup slower than 4 s, or failed → same as O3 without the Offline chip: "The lookup is taking too long" | — |
| O5 | Support sheet (iOS) | products cannot load → "The App Store cannot be reached right now"; buttons disabled | Support-Sheet |
| O6 | External links | tapping a link offline opens the browser, which shows its own error. No in-app handling | — |
| O7 | Every other screen | no indicator, no change | — |

### 16.3 Permission states

| Id | State | Behaviour | Artboard |
|---|---|---|---|
| R1 | Camera not yet asked | Scan opens, the system prompt appears over the viewfinder placeholder | Scan |
| R2 | Camera denied | "Camera access is off" + Open Settings + Enter barcode manually | Scan-Camera-Denied |
| R3 | No camera / in use / engine failed | R2 layout, own sentence, manual entry only | — |
| R4 | Notifications not yet asked | pre-permission sheet after the first dated save | Notif-Prepermission |
| R5 | Notifications denied | banner + inactive rows | Reminders-Denied |
| R6 | Notifications unsupported (PWA) | note about in-app reminders; no master switch | — (Reminders) |
| R7 | Android battery optimisation | help row in Settings | Settings-Android |

### 16.4 Errors

| Id | Where | Cause | Behaviour |
|---|---|---|---|
| E1 | Manual barcode entry | not 8–14 digits or bad check digit | inline "That does not look like a barcode. Check the number under the bars." The user may continue with "Use it anyway" (some store codes have no valid check digit) |
| E2 | Scan | decoded code fails the check digit | ignored silently; scanning continues |
| E3 | Add flow, name | empty | Continue disabled |
| E4 | Edit product | barcode already used by another product | inline "This barcode belongs to <name>" with a link to it |
| E5 | Use | amount above stock | stepper stops at the total |
| E6 | Undo | batch changed since (§4.8) | toast "Could not undo. The item changed." |
| E7 | Delete location | has batches | sheet "Move its N batches to…" |
| E8 | Import | `ImportError` | full-width message in the preview card: wrong file type / not a MyPrepstock file / made by a newer version / invalid at row N / empty / too large. Nothing changes |
| E9 | Import apply | transaction failed | "Nothing was imported." + Retry |
| E10 | Export, PDF | share cancelled | nothing; share failed → toast "Could not share the file" + Retry |
| E11 | Any write | storage quota or IndexedDB error | toast "Could not save. Free some space and try again."; the form keeps its values |
| E12 | Start-up | database upgrade failed | blocking screen "Could not update your data" + Retry + Export what can be read |
| E13 | Start-up | database from a newer app version | blocking screen "This data was saved by a newer version. Update MyPrepstock." |
| E14 | Start-up | database empty, snapshot found | Restore screen (§10.4.6) |
| E15 | Start-up | IndexedDB unavailable (private browsing in some browsers) | blocking screen "Your browser is not letting MyPrepstock store data" |
| E16 | Snapshot | three failed writes | line on Export & import (§10.4.5) |
| E17 | Tip purchase | `failed` | "The purchase did not go through. You were not charged." |
| E18 | PWA | new version waiting | toast "Update ready" + Reload (T25) |
| E19 | Delete all data | — | two-step confirmation: a sheet offering "Export a backup first" and "Delete everything", then a destructive alert "Yes, delete". Removes the snapshot files first, then runs `operations/deleteAllData`, cancels pending and delivered notifications and empties the share cache (§10.4 rule 7); any failure shows "Could not delete everything. Try again." with the alert still open; returns to Welcome |
| E20 | Anything unexpected | uncaught error in a page | error boundary: "Something went wrong on this screen" + Reload; the tab bar stays usable. Nothing is reported anywhere |

---

## 17. Testing strategy

| Layer | Tool | Scope | Owner |
|---|---|---|---|
| Unit: domain | Vitest | Every rule in §5, §8, §9 and the planner of §10.3, with the worked examples as literal assertions. Property tests (fast-check) for `days` (never rounds up), `planUse` (takes exactly n, never below 0), `decideMerge` (symmetric key equality), `addMonths` (clamps). Target ≥ 95 % line coverage of `domain/`. | T5, T16, T17 |
| Unit: data | Vitest + `fake-indexeddb` | write path (stamps, change log, monotonic `updatedAt`), each operation (add, use, undo, refill, move, replace, delete-all), live-barcode uniqueness, tombstones, seeding, `dump` round-trip, migration test per version. | T4 |
| Integration: services | Vitest with fakes | OFF client against recorded fixtures through a fake `OffHttp` (found, not found, 429, timeout, cache hit, lookup off, rate limiter with a fake clock); lookup queue backoff; scheduler against a fake `NotificationBackend` (budget of 60, stable ids, reconcile diff, permission changes); snapshot against fake `SnapshotFiles` (debounce with fake timers, retention, never-overwrite-with-empty, restore detection); import classification and both conflict rules against fixture files; CSV and JSON round-trips; PDF document definition snapshot. | T15, T17, T4, T18, T19 |
| Component | Vitest + Testing Library | shared components: Meter, ExpiryBadge (label + icon per bucket), SummaryChips, Stepper, ImageSlot fallback, UndoToast timing. | screen tasks |
| i18n | Vitest | key and ICU-argument parity between `en` and `pt-PT`. | T2 |
| Architecture | ESLint | import boundaries of §3.1. | T2 |
| End to end | Playwright (Chromium + WebKit, mobile viewports) against the production PWA build | see below | T28 |
| Manual | real devices | matrix below | T14, T17, T20, T28 |

**Playwright flows** (each starts from a clean profile; the scanner and OFF are replaced by fakes through the test-only flags, the rest is real):

1. Onboarding with the sample household → Dashboard-Empty shows 70 L and 37,800 kcal.
2. Load `tests/fixtures/sample-household.ts` → Dashboard shows 5 days, 5.2, 6.0, 17.5 L short, 5,320 kcal short, 4 gaps; switch to pt-PT → "Coberto para 5 dias", "52,5 L de 70 L".
3. **Offline** (`context.setOffline(true)` after the service worker is active, then reload): app shell loads; every tab works; add a known product through the add flow → merge line "12 → 24 bottles", cover "5.2 → 7.0"; unknown barcode → "New barcode, saved"; back online → suggestion appears on the item.
4. Add flow paths: manual, water container, exact date (no merge on 15 Nov), place change → "usual place?" question.
5. Use 1 + Undo on Atum (2,300 → 2,070 → 2,300).
6. Expiring: sections and badge count 3; Used, Replaced, Remind me in 7 days.
7. Export JSON → Delete all data → import → same dashboard numbers. Import preview with the conflict fixture: 17 / 3 / 2.
8. PDF download exists and has > 1 page for the sample data.
9. Network guard: across the whole suite, any request to a host other than the app origin or the fake OFF host fails the test.
10. Accessibility: axe-core on every screen in light and dark, no serious violations.

**Manual device matrix** (results recorded in `docs/release/test-matrix.md`):

| Area | Real iPhone (current iOS, plus the oldest supported device available) | De-Googled Android (GrapheneOS or LineageOS without Play Services) |
|---|---|---|
| Install and cold start offline (airplane mode) | ✔ | ✔ |
| Scan EAN-13, EAN-8, UPC-A; poor light; torch; time to first decode | ✔ | ✔ |
| Camera permission: allow, deny, re-enable from Settings | ✔ | ✔ |
| Notifications: pre-permission, system prompt, delivery at the chosen time, tap opens the right screen, grouping | ✔ | ✔ (also: delivery after reboot, in Doze, with battery optimisation on and off) |
| Notification cap: 80 dated batches → 60 pending, top-up after opening | ✔ | ✔ |
| Snapshot file written; delete app data / reinstall from device backup → Restore screen | ✔ (iCloud or Finder backup) | ✔ via device-to-device transfer to a new phone (cloud backup is excluded by design) |
| Export through the share sheet to Files / a file manager; import back | ✔ | ✔ |
| PDF share and print | ✔ (AirPrint) | ✔ |
| Tip jar with a sandbox account | ✔ | n/a (donation link opens the browser) |
| VoiceOver / TalkBack through onboarding, add flow, dashboard | ✔ | ✔ |
| Largest text size; light and dark; rotation locked to portrait | ✔ | ✔ |
| Android back button through every flow | n/a | ✔ |
| No Google: app works with no Play Services installed; dependency check passes | n/a | ✔ |

---

## 18. Performance and accessibility budgets

### 18.1 Performance

| Metric | Budget |
|---|---|
| Initial JS (app shell, gzip), excluding lazy chunks | ≤ 350 KB |
| Lazy chunks: scanner (JS + `.wasm`) | ≤ 1.2 MB, loaded on first Scan or when idle |
| Lazy OCR engine (tesseract.js chunk, worker, core `.js` + `.wasm`, gzip) | ≤ 1.3 MB gz, loaded on first label read (ADR-0009); not in the precache. Measured 1.10 MB. Language data is extra (0.7–3 MB per language) |
| Lazy chunk: pdfmake + fonts | loaded only when a PDF is built |
| Illustrations | ≤ 300 KB total (§13.5) |
| Fonts (Inter variable: latin, latin-ext and the lazy Cyrillic cut) | ≤ 120 KB (T31: 80 KB) |
| PWA precache total | ≤ 5 MB (5120 KB; raised from 4.5 MB on 30 Nov 2026 for the essentials picker and the label-reading entry points, both needed offline; earlier raised from 4 MB on 25 Nov 2026 for the hero photographs, §13.6) |
| Hero photographs | ≤ 300 KB total (§13.6) |
| Cold start to interactive Dashboard, mid-range 2020 Android | ≤ 2.5 s |
| Cold start, iPhone from the last five years | ≤ 1.5 s |
| Tab switch | ≤ 100 ms |
| `computeReadiness` with 500 products and 2,000 batches | ≤ 10 ms |
| `planReminders` with 2,000 batches | ≤ 30 ms |
| Any single user write (transaction) | ≤ 50 ms |
| Inventory list with 500 rows | 60 fps scrolling (Ionic virtual scroll above 100 rows) |
| Scanner: camera visible | ≤ 1 s after the tab opens (engine preloaded) |
| Scanner: first decode of a clear EAN-13 | ≤ 1.5 s; decode loop ≥ 8 per second |
| Snapshot write, 2,000 batches | ≤ 300 ms, off the interaction path |
| Lookup wait in the add flow | ≤ 4 s, then continue |

CI (T2) fails the build when the initial JS, the precache total or the lazy OCR engine exceeds its budget (`scripts/check-budget.mjs`).

### 18.2 Accessibility

| Area | Requirement |
|---|---|
| Standard | WCAG 2.1 AA |
| Contrast | text ≥ 4.5:1, large text and meaningful graphics ≥ 3:1, in both themes (the kit tokens were designed to this; T28 measures) |
| Status | every expiry status has an icon and a text label as well as a lightness step; never hue alone |
| Targets | ≥ 44 × 44 px on iOS and the PWA, ≥ 48 × 48 dp on Android, including chips and summary chips (visible pill smaller, hit area full size) |
| Text size | layouts hold at 200 % (iOS Dynamic Type through `font: -apple-system-body`-relative sizing, Android font scale); no truncation of numbers; pt-PT strings fit |
| Screen readers | every control has a name (the artboards' `aria-label`s are the reference); meters expose "52.5 of 70 litres"; the add-flow chip row is labelled "Your answers so far. Tap one to change it"; step changes move focus to the question heading; toasts are announced (`role="status"`) |
| Swipe actions | every swipe action is also in a press-and-hold menu and reachable by screen-reader custom actions |
| Motion | honours `prefers-reduced-motion`: no auto-advance animation, instant transitions |
| Time limits | the Undo toast lasts 6 s, and stays for as long as it has focus or a screen reader is on it |
| Language | `<html lang>` matches the app language |
| Keyboard (PWA) | everything operable by keyboard, visible focus ring using `--mp-pine` |

---

## 19. Task contracts

How to use this section: a task brief = this contract + the sections it cites + the listed artboards. "Owns" lists the files a task creates and may change; a task that needs a change in a file it does not own asks the coordinator. Every task also: adds `en` and `pt-PT` strings together, adds the SPDX header to new source files, keeps the import rules of §3.1, and leaves lint, type-check, unit tests and build green.

Shared across all screen tasks (T7–T13, T16): pages go under `ui/pages/<area>/`; shared components under `ui/components/` are created by the first task that needs them and reused; data comes only from `ui/hooks`; **illustration slots of §13.3 are rendered with `ImageSlot`** (fallback icons until T30); each state of §16 that names the screen is implemented; light and dark, iOS and Material modes are checked against the artboards.

### Phase 0

**T2 — App scaffold**
- Owns: `app/package.json`, `vite.config.ts`, `tsconfig*.json`, ESLint/Prettier config, `index.html`, `public/`, `src/main.tsx`, `src/App.tsx`, `src/routes.ts`, `src/ui/theme/*`, `src/ui/illustrations/registry.ts` + `ImageSlot.tsx`, `src/ui/components/AppShell` (tabs / nav bar + FAB with empty placeholder pages), `src/i18n/index.ts`, `format.ts`, `locales/*/common.json` `units.json` `categories.json` `locations.json` `illustrations.json`, `src/services/types.ts`, `src/services/index.ts`, `src/services/platform/*` (web + fake + native stubs behind dynamic imports), `src/test/*`, `.github/workflows/app-ci.yml`.
- Implements: §2.1 tree (empty folders with index files), §3.1 lint boundaries, §11.4 start-up gate skeleton, §11.5 routes, §12 (tokens, Ionic map, Appearance, fonts), §13.1–13.2 (`ILLUSTRATIONS` with all assets `null`, `ImageSlot` with fallback), §14.1–14.4, `PlatformService` (§10.8) for web, CSP meta (§15.2), PWA manifest and service worker (precache app shell, fonts, later the wasm).
- Consumes: `domain/types.ts`, `data/schema.ts` (unchanged).
- Accept: `npm run lint`, `typecheck`, `test`, `build` pass in CI; the built PWA loads offline after one visit (Playwright smoke); Appearance System/Light/Dark switches tokens with no flash; iOS and md modes render the two navigation structures; token values equal `kit.css` / `android.css`; i18n parity test and bundle-budget check (§18.1) exist and pass; no request to any external host at runtime; `formatNumber(5320)` → "5,320" / "5 320".

**T3 — Capacitor iOS and Android projects**
- Owns: `app/capacitor.config.ts`, `app/ios/`, `app/android/`, native string files, the dependency-check script and its CI job.
- Implements: app id `com.myprepstock.app`; `ios.includePlugins` and `android.includePlugins` allowlists (`cordova-plugin-purchase` on iOS only); `CapacitorHttp` plugin patch disabled; iOS `NSCameraUsageDescription` in en and pt-PT; Android manifest: `CAMERA`, `POST_NOTIFICATIONS`, `RECEIVE_BOOT_COMPLETED`, `INTERNET`; `SCHEDULE_EXACT_ALARM` removed (§10.3.6); `allowBackup` and backup rules (§10.4.2); portrait only; min iOS 15, minSdk 24, targetSdk 36; native implementations of `PlatformService` (§10.8).
- Accept: both projects build (debug) from a clean checkout; the app launches to the T2 shell on a simulator and an emulator; `./gradlew :app:dependencies` contains none of `com.google.android.gms`, `com.google.firebase`, `com.google.mlkit`, `com.android.billingclient`, and CI fails when one is added (proved by a negative test); merged manifest has no exact-alarm permission; no secret or keystore in the repo.

### Phase 1

**T4 — Data layer**
- Owns: `src/data/**` except `schema.ts` (may add to it only by a new version), `src/services/backup/*`.
- Implements: `db.ts` from `STORES_V1`; §6.1 seed; §6.2 policy (upgrade scaffold, pre-upgrade copy, E12/E13 detection); §7.1 ids; §7.2 write path; §7.3 change log + pruning; repositories for every store; operations `addStock` (§9.7), `useStock` (§8.5), `undo` (§4.8), `refill` (§8.8), `moveBatch`, `editBatch` (with §8.6 rule 7), `expiringAction` (§8.13), `deleteAllData`, `applyImport` (takes the merge plan from `domain/importMerge`); `queries.ts` (§11.2); `dump.ts`; `BackupService` + `SnapshotFiles` native/web/fake (§10.4); `navigator.storage.persist()`.
- Consumes: `domain/validation.ts`, `stock.ts`, `product.ts`, `dates.ts` (from T5; if T5 is not merged, T4 codes against the signatures in §8 and uses T5's functions once merged), `PlatformService.onPause`.
- Accept: unit tests of §17 "data" row all present and green on `fake-indexeddb`; every synced write produces exactly one change-log row in the same transaction; `updatedAt` strictly increases with a clock that goes backwards; two live products with one barcode are impossible; `dump.readAll` → `replaceAll` round-trips byte-identical data; snapshot tests: debounce 5 s / max 60 s, 7 dailies kept, empty database never overwrites a snapshot, restore detection returns the newest valid file and skips a corrupt `latest.json`; a migration test harness exists with a dummy v2.

**T5 — Domain logic**
- Owns: `src/domain/*.ts` except `types.ts`, `addFlow.ts`, `reminders.ts`, `importMerge.ts`; `tests/fixtures/sample-household.ts`, `tests/fixtures/preset-test.ts`.
- Implements: §5.1 (`units.ts`), §5.2 (`dates.ts`), §8.1–8.13 pure parts (`computeReadiness`, `unitKcal`, `dueInfo`, `bucketOf`, `useOrder`, `planUse`, `mergeKey`, `decideMerge`, `shouldAskUsualPlace`, `refillBy`, `missingDetails`, `essentialsStatus`, `gapList`), `kitReview.ts` (§4.11), `validation.ts` (§4), `barcode.ts` (normalise, EAN/UPC check digit).
- Accept: every row of every example table in §5, §8 and §4.11 is a named test asserting the exact value (5.2, 6.0, 52,500, 17,500, 32,480, 5,320, 12 bottles, 12.0 dog days, the 12 `daysLeft` values, the bucket of each, badge 3, 8 to act on, the 6 merge cases, the 4 refill dates, the 3 use plans); property tests of §17; `domain/` has no forbidden import or call (§3.1); coverage ≥ 95 %.

**T6 — Country presets**
- Owns: `src/presets/*`, `locales/*/presets.json`, `docs/presets.md` (sources and verification notes).
- Implements: `CountryPreset` data for `pt` and `custom` (§4.15, §14.6); `getPreset(id)`, `listPresets()`.
- Accept: the Portugal water figure and every essentials item are traced to an official ANEPC publication with URL, title and date checked, recorded in `docs/presets.md`; if the official figure or list differs from the canvas (3 L, 8 items), the preset follows the source and the difference is reported to the owner; each essential has `id`, label in en and pt-PT, category, quantity rule and rule kind; "Not affiliated with ANEPC" text present; a schema test validates every preset; adding a country needs only a new data file and strings.

### Phase 2 (screens)

**T7 — Onboarding** · Artboards: Main, Onboarding-Household, Onboarding-Preferences.
- Owns: `ui/pages/onboarding/*`, `locales/*/onboarding.json`.
- Consumes: repositories for household, pets, settings; `PET_DEFAULTS`; `computeReadiness` (live target card: "70 L · water, at 10 L a day", "37,800 kcal"); presets; `ImageSlot('goBag','hero')`.
- Accept: steppers respect §4.1 ranges; adding a pet pre-fills by type and switching type follows §4.2; target chips 3 / 7 / 14 / Custom; under the chips, when the Portugal preset is selected, a one-line note "ANEPC recommends a reserve for at least 2–3 days; many households aim for 7 or more." (en/pt-PT, source link from the preset; owner decision 24 Nov 2026); country selection copies preset values (§4.3) and shows source link + disclaimer; water stepper in 0.5 L steps; language switch applies immediately; units toggle; **no notification prompt**; "Finish setup" sets `onboardingCompletedAt`, pinned CTA always visible at 844 px height; sample household produces 70 L and 37,800 kcal; relaunch goes straight to tabs.

**T8 — Dashboard** · Artboards: Dashboard, Dashboard-Empty, Dashboard-PT, Dashboard-Android.
- Owns: `ui/pages/dashboard/*`, `ui/components/Meter`, `OfflineIndicator`, `locales/*/dashboard.json`.
- Consumes: `useReadiness`, `useDueList`, `useEssentials`, `gapList`, `useOnline`, `notifications.dueInApp` (§10.3.7), `ImageSlot`.
- Accept: with the sample fixture the screen shows exactly the artboard's numbers in en and pt-PT (§8.1–8.3, §8.12); arithmetic lines omit absent terms; headline uses `headlineDays`; "Expiring soon" lists the 3 most urgent unsnoozed batches + "See all 8"; S1–S3 and O1 implemented; "Start from the recommended checklist" creates placeholders (§8.11); pet food row per pet type; gap rows navigate (water/food → add flow, essentials → checklist list, not counted → filtered inventory).

**T9 — Inventory** · Artboards: Inventory, Inventory-Empty.
- Owns: `ui/pages/inventory/*`, `ui/components/ExpiryBadge`, `locales/*/inventory.json`.
- Consumes: `useInventory`, `dueInfo`, `counts`.
- Accept: header "20 products · 25 batches · 4 locations" for the fixture (§4.6 placeholder rule); grouped by category with group sums ("4 products · 52.5 L", "9 products · 32,480 kcal"); row detail and badge per §8.4; search (name, brand, barcode; accent-insensitive); category chips; filter sheet with Location, Sort (name, earliest expiry, recently added) and "To complete only", with an active-filter count on the button; S4 and S5; virtualised above 100 rows.

**T10 — Item detail** · Artboards: Item-Detail, Item-Detail-Undo.
- Owns: `ui/pages/item/*`, `ui/components/UndoToast`, `Stepper`, `locales/*/item.json`.
- Consumes: `useProduct`, `useOrder`, operations `useStock`, `undo`, `editBatch`, `moveBatch`, `refill`, product repository; `OffClient.attribution`; `ImageSlot`.
- Accept: tiles (quantity, counted amount and days, earliest expiry) per §8.2; rows that do not apply are hidden (no energy for water); "Use N" takes oldest first with the helper line (§8.5) and shows the Undo toast for 6 s (snackbar on Android); fixture: Atum 10 → 9, 2,300 → 2,070, Undo restores; "Use first" label; "Add batch" opens the add flow as `known`; Edit covers every §4.6 field with validation, including "Checklist item" and E4; batch edit merges on collision; suggestion card (§10.2.5) with Use these / Dismiss; History per §4.8; Open Food Facts line when `source = 'off'`; S7, S8, E5, E6.

**T11 — Expiring** · Artboard: Expiring.
- Owns: `ui/pages/expiring/*`, `locales/*/expiring.json`, the tab badge wiring in `AppShell`.
- Consumes: `useDueList`, `expiringAction` operation, add flow entry for Replaced.
- Accept: sections and counts for the fixture: Expired 1, Within 7 days 2, Within 30 days 2, Within 90 days 3, "Next after that" 2 (§8.4), header "8 batches to act on in the next 90 days", tab badge 3; section titles use configured thresholds; "By urgency" / "Use oldest first" toggle; swipe actions Used, Replaced, More (Donate, Remind me in 7 days) and the same in a press-and-hold menu (§8.13); self-filled rows show fill date, "Refill 18 days", and Refilled; Undo toast after each action; S6.

**T12 — Settings** · Artboards: Settings, Settings-Android, Reminders (layout only; logic is T17).
- Owns: `ui/pages/settings/*` (including household, targets, categories, locations, about), `locales/*/settings.json`.
- Consumes: settings, household, pets, categories, locations repositories; presets; `appearance.ts`; `platform.capabilities`; `OffClient.attribution`; `deleteAllData`; `BackupService.removeAll`.
- Accept: every row of both artboards; no sync row; Appearance segmented control applies at once; language and units apply at once; lookup switch updates `lookupEnabled` and clears pending lookups when turned off; custom categories and locations can be added, renamed, deleted per §4.4–4.5 (E7); About shows version + build, licence (GPL-3.0), source code link, Open Food Facts attribution with both licences, third-party licence list generated at build time; Support row only where a capability allows it (§10.7.6); Android battery help row; Delete all data per E19 returns to Welcome with empty stores and no snapshot files.

**T13 — Kit review** · Artboard: Kit-Review.
- Owns: `ui/pages/kitReview/*`, `locales/*/kitReview.json`.
- Consumes: `kitReviews` repository, `domain/kitReview.ts`, `useDueList`, `useEssentials`, `ImageSlot`.
- Accept: starting creates the in-progress review with frozen `checkIds` (§4.11); fixture shows 8 checks; each check opens its filtered list (location-filtered inventory, Expiring, self-filled water, light & power category, essentials) and can be ticked; progress "3 of 8 checks done"; note field; state survives leaving ("Saved as you go"); "Mark review done" pinned with the next date (24 Nov 2026 → 24 May 2027), sets `completedOn` and triggers a notification reconcile; S9.

### Phase 3

**T14 — Scanner module** · Artboards: Scan, Scan-Android, Scan-Camera-Denied.
- Owns: `services/scanner/*`, `ui/pages/scan/*`, `locales/*/scan.json`, the wasm asset wiring in `vite.config.ts` and the service-worker precache entry.
- Implements: `ScannerService`, `ScanSession` (§10.1); the Scan screen with torch, offline chip/card (O2), manual entry (E1) and "Add without barcode" action sheet (§9.6); R1–R3. On detect it calls a callback prop; wiring to the add flow is T16.
- Accept: no network request for the wasm (Playwright); works with the PWA offline; fake scanner available under the test flag; decode of EAN-13, EAN-8, UPC-A from test images in a unit test (zxing reader on image data); performance budgets of §18.1; manual matrix rows for scanning and camera permission pass on a real iPhone and a de-Googled Android, results written to `docs/release/test-matrix.md`.

**T15 — Open Food Facts client**
- Owns: `services/off/*`, `tests/fixtures/off/*`.
- Implements: `OffClient`, `OffHttp` (native + web), `LookupQueue`, rate limiter, `mapProduct`, `resolveBarcode` (§9.1, §10.2).
- Consumes: `scanCache`, `pendingLookups`, products and meta repositories; `PlatformService.isOnline`, `onOnlineChange`, `onResume`; `settings.lookupEnabled`.
- Accept: integration tests of §17 row 3 for OFF; User-Agent header exactly `MyPrepstock/<version> (hello@myprepstock.com)` on native; production bundle contains no staging host; request URL contains only the documented parameters; lookup off → zero requests (asserted with the fake transport); a late result never changes a product's name; fixture bodies recorded from the staging server and the v3.6 shape documented in the fixtures README.

**T16 — Add flow UI** · Artboards: Add-Flow-Prototype (logic), Add-1 … Add-7, Android variants.
- Owns: `domain/addFlow.ts`, `ui/pages/add/*`, `ui/components/SummaryChips`, `locales/*/add.json`.
- Implements: §9 completely; calls `addStock` (§9.7); the Saved screen with merge line, cover line, usual-place question, Add details; opens the pre-permission sheet through `NotificationScheduler.shouldShowPrePermission()` (the sheet component itself is T17; until T17 merges, a no-op).
- Consumes: `resolveBarcode`, scanner callback, `decideMerge`, `computeReadiness`, locations and categories, `ImageSlot`.
- Accept: reducer unit tests replay the prototype: each kind's step order (§9.2), chip visibility and jump-and-return (§9.5), back rules, exact-date path, quick rows on 24 Nov 2026 = May 2027 / Nov 2027 / Nov 2028; UI tests: known + Nov 2027 → "Added to your Garage batch (Nov 2027): 12 → 24 bottles" and "Water cover: 5.2 → 7.0 days · 70.5 L of 70 L. Your 7-day water target is met"; 30 Nov exact merges; 15 Nov exact does not; Pantry → new batch + usual-place question, Yes updates the product; unknown product saved with unit "units"; manual Water without volume → "Not counted in water cover yet"; water container 2 × 10 L → 20 L, refill by 24 May 2027; single taps auto-advance, Name and Quantity need the button; Android back = `back`; reduced motion honoured.

### Phase 4

**T17 — Notification scheduler** · Artboards: Notif-Prepermission, Reminders, Reminders-Denied.
- Owns: `domain/reminders.ts`, `services/notifications/*`, `ui/pages/reminders/*` (logic and the pre-permission sheet; layout started in T12), `locales/*/reminders.json`, `notifications.json`.
- Implements: §10.3 completely; R4–R7; in-app reminder card data for T8.
- Consumes: `inventorySnapshot`, `kitReview.ts`, `reminders` and meta repositories, `PlatformService` lifecycle, `@capacitor/local-notifications` (native backend).
- Accept: planner tests: Água mineral Pantry → fire dates 2026-12-31, 2027-03-01, 2027-03-24 at 09:00; passed thresholds skipped; same-day grouping; disabled threshold removed; refill reminders from §8.8; kit review on 2027-03-14; scheduler tests with the fake backend: at most 60 scheduled, kit review always included, ids stable across runs (`exp:2027-03-31:30` → 1228675351), reconcile cancels stale and adds missing without touching unchanged ones, permission denied → nothing scheduled and rows `inApp`; pre-permission sheet appears once after the first dated save and never in onboarding; manual matrix rows for notifications (including reboot and Doze on the de-Googled Android, and the 80-batch cap test) pass and are recorded; no exact-alarm permission requested.

### Phase 5

**T18 — Export and import** · Artboard: Export-Import.
- Owns: `domain/importMerge.ts`, `services/exportImport/*`, `ui/pages/exportImport/*`, `locales/*/exportImport.json`, `docs/export-format.schema.json`, `tests/fixtures/import/*`.
- Implements: `ExportImportService` (§10.5), JSON Schema, CSV writer and parser, preview UI, conflict rule control, E8–E10, S10, last-backup line.
- Consumes: `dump.readAll`, `applyImport`, `validation.ts`, `PlatformService.shareFile`, `meta.lastExportAt`.
- Accept: export → delete all → import restores identical data (restore mode); schema validates the export; fixture file against fixture device gives Unchanged 17 / New 3 / Conflicts 2 and the button "Import 3 new and 2 updated"; Keep newest and Keep both produce the tables of §10.5.3 (tests for each cell); nothing is written before Import is tapped; newer-version and corrupt files are rejected whole; CSV: BOM, CRLF, quoting, formula guard, round-trip of the fixture; file picker accepts `.json` and `.csv`.

**T19 — Printable PDF** · Artboard: Print-Sheet.
- Owns: `services/pdf/*`, `locales/*/pdf.json`, the "Print inventory sheet" entry points.
- Implements: `PdfService` (§10.6).
- Consumes: `inventorySnapshot`, `computeReadiness`, `dueInfo`, `essentialsStatus`, `i18n/format`, `PlatformService.shareFile`.
- Accept: document-definition snapshot test for the fixture: header lines exactly as §10.6.1, four location tables in order with 15 / 4 / 5 / 1 rows, EXPIRED on Paracetamol, SOON on the four rows due within 30 days, essentials line, footer; multi-page with repeated headers for a 120-batch fixture; pdfmake loaded lazily (not in the initial chunk); pt-PT output with correct diacritics; light only.

### Phase 6

**T20 — Native polish**
- Owns: cross-cutting fixes in `ui/components/AppShell`, `ui/theme/*`, native project settings; `docs/release/test-matrix.md` (polish rows).
- Implements: status bar style per theme, safe areas, splash hand-off, haptics map (§10.8.3), Android back (§10.8.7), keyboard avoidance on Name and edit forms, largest-text audit, performance pass against §18.1 on older phones, `openExternal` verification.
- Accept: every §18.1 device budget measured and recorded; no clipped content at 200 % text on the listed screens; back button behaviour table passes; no layout jump when the keyboard opens.

**T21 — Tip jar and Support sheet** · Artboard: Support-Sheet.
- Owns: `services/purchases/*`, `ui/pages/support/*`, `locales/*/support.json`.
- Implements: `PurchasesService` (§10.7); O5, E17.
- Accept: product ids exactly `com.myprepstock.app.tip.small|medium|large`, consumable; prices only from StoreKit; a sandbox purchase of each tier completes and is finished; no feature flag, entitlement or stored state changes after a purchase; Android build has no billing dependency (T3 check still green) and shows the donation row only when `VITE_DONATION_URL` is set; PWA shows no support row.

**T22 — pt-PT language pass**
- Owns: `locales/pt-PT/*` (text only).
- Accept: every key reviewed for natural European Portuguese (not Brazilian), consistent with the Dashboard-PT vocabulary; plural forms correct; no truncation on a 390 px wide screen at default text size; parity test green; a list of any English strings that should change for clarity is reported.

**T23 — Icon, splash, store screenshots**
- Owns: `app/resources/`, generated native icon and splash assets, `docs/release/screenshots/`.
- Accept: adaptive Android icon with a non-solid foreground (Zapstore requirement); screenshots in EN and PT taken from the real app with the sample fixture; no Google or Apple trademarks.

**T24 — Optional: Apple Vision scanner spike**
- Owns: a spike branch; `services/scanner/scanner.ios.ts` if it is a go.
- Accept: a measured comparison with the WASM scanner on the same iPhone (time to first decode, success in poor light); any plugin used is restricted to `ios.includePlugins` and the Android dependency check stays green; the `ScannerService` interface is unchanged; a go/no-go note for the owner.

**T30 — In-app illustration system**
- Owns: `ui/illustrations/assets/*`, the asset entries of `registry.ts`, `locales/*/illustrations.json` texts, the size check in CI.
- Implements: SVG illustrations, light and dark, for every `IllustrationId` (§13.1); may add ids.
- Accept: every registry entry has both variants; total ≤ 300 KB and each file ≤ 30 KB, SVGO-optimised, no scripts, no external references, no embedded raster or fonts; alt texts in en and pt-PT for non-decorative uses; **no change to any page layout is needed** (slots already reserve the space); checked in both themes on the screens of §13.3; assets are in the PWA precache and the precache budget still holds.

### Phase 7

**T25 — PWA deployment**
- Owns: `app/vercel.json`, the service-worker update flow, `docs/release/pwa.md`.
- Accept: `app.myprepstock.com` serves the build with the CSP and headers of §15.2; `index.html` and the service worker are not cached by the CDN, hashed assets are immutable; update flow E18; installable (manifest, icons, `display: standalone`); offline start after one visit; no donation ask anywhere on the PWA.

**T26 — Release pipeline (Android)**
- Owns: `.github/workflows/android-release.yml`, `zapstore.yaml`, `CHANGELOG.md`, version scripts, `docs/release/zapstore.md` updates.
- Accept: version from `app/package.json`; `versionCode = major × 10000 + minor × 100 + patch`; a `v*` tag builds a release APK signed with secrets the owner configured (never printed, never in the repo), attaches it to a GitHub Release with that version's changelog section; one universal APK; the no-Google dependency check runs in the release job; no Nostr key in CI.

**T27 — iOS release setup**
- Owns: iOS project signing settings, `PrivacyInfo.xcprivacy`, `docs/release/app-store.md` updates, App Store metadata drafts in EN and PT.
- Accept: automatic signing documented; archive steps verified with Xcode 26; privacy manifest declares the required-reason APIs actually used (UserDefaults through Preferences if present, file timestamps) and no tracking; export compliance answer documented (standard HTTPS only); privacy label "Data Not Collected" justified by §15; in-app purchases created to match §10.7.

**T28 — QA**
- Owns: `app/tests/e2e/*`, `docs/release/test-matrix.md`, the accessibility report.
- Accept: the ten Playwright flows of §17 run in CI against the production build in Chromium and WebKit; the manual matrix of §17 is filled for a real iPhone and a de-Googled Android; accessibility audit against §18.2 with every finding fixed or filed; a table mapping each state id of §16 to the test or manual check that covers it.

**T29 — Final review** (for reference; not a build task): data durability and migrations (§6, §10.4), notification scheduling (§10.3), import and merge (§10.5), release and signing, and §15 against observed network traffic.

### Phase 8 (after the release candidate)

**T35 — Go-bag** · Artboards: canvas row "Home and go-bag" (29–36) and the revised Onboarding-Preferences, Dashboard, Inventory, Expiring, Kit-Review and Print-Sheet notes. A design pass (Fable) first draws the additions of `design/go-bag.md` G 12.
- Owns, implements and accepts: [`design/go-bag.md`](design/go-bag.md) G 14 (the full contract). In short: schema version 2 with the location bag fields and the `liftV1toV2` migration; `domain/bag.ts` (bag needs, whole-hour cover, `limiting` array, kit x of y, home contribution, weight estimate with unknown masses counted and never guessed, split suggestion over 10 kg per person); home readiness and the home checklist computed from home-counted batches; export `schemaVersion` 2 with the I5 location rows; reminders unchanged in keys, ids and the 60 budget, with bag wording; the Dashboard "At home | <bag>" switch, Bag setup, Settings › Locations and go-bags, Inventory/Expiring scope, add-flow bag tag and Saved-into-bag, onboarding "Do you keep a go-bag?", kit review and print additions; strings in all ten locales.
- Accept (headline): with fixture B the Go-bag shows 8 of 72 hours (water 3 of 27 L = 8 h, food 2,700 of 16,200 kcal = 12 h), kit 3 of 11, "Packed: about 3.6 kg"; adding 6 × 0.5 L gives 12 of 72 hours and home water 5.2 → 5.5 days; upgrading Appendix A changes no home figure.

---

## 20. Owner decisions (resolved 24 Nov 2026)

The owner approved all items on 24 Nov 2026. The "Choice made here" column is what gets built, except where the **Resolution** column says otherwise.

| # | Question | Choice made here | Where | Resolution |
|---|---|---|---|---|
| Q1 | The design README says overall cover is rounded down to one decimal; the dashboard headline shows a whole number ("Covered for 5 days"). | Keep `coverDays` at one decimal (5.2); the headline alone shows it floored to a whole day (5). | §8.3 | Approved. |
| Q2 | Does pet food limit the headline? | No. Pet food has its own row and gap line; the headline is the lower of water and food only. Pet water is part of the water target. | §8.3 | **Changed:** pet food CAN limit the headline (§8.3 updated, `Readiness.limiting` is now an array). |
| Q3 | Does expired stock count toward cover? | No. Expired food, water and pet food are excluded and listed as "not counted (expired)". Self-filled water past its refill date still counts. | §8.2 | Approved. |
| Q4 | **Scanner conflict.** `CLAUDE.md` and the Scan canvas notes say "native scanner plugin on iOS and Android, ZXing-wasm only as the PWA fallback". The confirmed plan says zxing-wasm on all platforms because every ready-made Capacitor scanner plugin links Google ML Kit on Android. | Follow the plan: one WASM scanner everywhere (ADR-0003), with T24 as an optional iOS-only native spike. `CLAUDE.md` should be updated by the owner to match. | §10.1 | Done: `CLAUDE.md` updated to WASM everywhere. |
| Q5 | Do "Used", "Replaced" and "Donate" on the Expiring list act on the whole batch? | Yes, the whole batch, with Undo. Partial use is done from item detail. | §8.13 | Approved. |
| Q6 | What does "Imperial" mean? | US customary units (US gallons, fl oz, lb, oz), display only. | §5.1 | Approved. |
| Q7 | Default daily amounts for a cat (the canvas only gives a dog: 1 L, 250 g). | Cat 250 ml and 70 g; other 0 and 0. App defaults, editable, not official guidance. | §4.2 | Approved. |
| Q8 | Are Pantry, Garage, Go-bag and Bathroom seeded as starting locations? | Yes, seeded with fixed ids, renamable and deletable. | §4.5 | Approved. |
| Q9 | Add-flow path for a product found in Open Food Facts but not yet in the inventory (described in the canvas overview note, not drawn in the prototype). | Found sheet → category (only if no confident hint) → expiry → quantity → location → saved. | §9.2 | Approved; the category from Open Food Facts stays editable via its summary chip. |
| Q10 | Self-filled water: the prototype offers Today / Yesterday / A week ago only. | Add a fourth row, "Another date". | §9.4 | Approved. |
| Q11 | Where is the entry to "self-filled water container"? The Scan artboard has two secondary actions; the prototype lists water as a separate entry. | "Add without barcode" opens an action sheet: "An item" / "A water container you fill yourself". | §9.6 | Approved. |
| Q12 | What does "Add it to Open Food Facts later (optional)" do? | Opens the product's Open Food Facts page in the system browser. The app uploads nothing. | §9.6 | Approved. |
| Q13 | Import into a phone that already has data: should household and settings from the file be applied? | No. They are applied only when the phone is empty (restore). | §10.5.3 | Approved. |
| Q14 | Refill reminders for self-filled water. | They use the same three thresholds and the same time of day as expiry reminders, with refill wording. | §10.3.1 | Approved. |
| Q15 | Android device backup. | `allowBackup` on, limited to the snapshot folder, so a phone transfer or Seedvault backup carries the inventory. The privacy policy says so (§15.3 item 6). | §10.4 | **Changed:** device-to-device transfer only; cloud backup excluded (no Google Drive). iOS uses the normal device backup. §10.4 updated. |
| Q16 | PWA identification to Open Food Facts (a browser cannot set the User-Agent). | Send `app_name` and `app_version` query parameters. Whether Open Food Facts treats these as identification on reads is unconfirmed (research note); T15 checks. | §10.2 | Approved; T15 verifies. |
| Q17 | Inputs still owed by the owner, carried from the design README. | Android donation URL (the row is hidden until set), tip prices (set in App Store Connect), `hello@myprepstock.com` forwarding (used in the User-Agent). | §10.7, §10.2 | Still owed by the owner. |
| Q18 | Portugal preset values (3 L, the 8-item list, the source link). | Treated as inputs from T6; nothing in this spec asserts them as official. If the official source differs from the canvas, T6 reports it. | §4.15 | T6 verifies. |

### Go-bag decisions (owner, 26 Nov 2026)

Decided by the owner for T35; the spec is [`design/go-bag.md`](design/go-bag.md).

| # | Question | Decision | Where |
|---|---|---|---|
| Q19 | Do a bag's needs include the household's pets? | Not by default. Each bag has an "Include pets" switch, off by default; when on, the pets' water **and** food needs are added to the bag's target (pet food can then limit the bag, as Q2). | G 2.1, G 3.2 |
| Q20 | Bag weight. | Show the estimated weight: water at 1 kg/L plus item masses where known, always "about". Over about 10 kg per person the bag is for, a calm suggestion to split into one bag per person; advice only, no limit. Items with unknown mass are left out of the sum and counted ("4 items have no weight"); nothing is guessed. | G 3.6 |
| Q21a | Fire extinguisher in the home checklist. | Only if the official ANEPC source lists it. It does ("Tenha em casa uma reserva de água e alimentos enlatados, para dois ou três dias, bem como um extintor", leaflet re-read 26 Nov 2026), so the existing `extinguisher` line stays. It is not a go-bag kit line. | `presets.md` |
| Q21b | Do kit items in a bag tick the home checklist? | Yes, when the bag's `countsTowardHome` is on; no when it is off. | G 3.4 |
| Q22 | Car kit. | Each bag has a type, `home` (go-bag kept at home) or `car`. `countsTowardHome` defaults on for `home` and off for `car`, and can be changed either way. | G 2.1 |
| Q23 | Go-bag kit list. | Verified against the ANEPC source: 11 kit lines plus water and food (tracked by the bag's meters); five canvas labels follow the source wording and two qualifiers not in the source are dropped. | `presets.md`, G 12 |
| Q24 | Placeholder UI. | None anywhere ("coming soon" included). | G 8 |
| Q25 | Open after T35's spec (owner to confirm). | (a) The canvas shows the split advice on the 3-person 72-hour Hall bag; under Q20 it does not appear there (about 27.6 kg full ≤ 30 kg). Keep Q20 as written, or count only adults as carriers? (b) The upgrade flags the seeded, unrenamed Go-bag location as a bag for existing users. (c) Bag setup's type control, single pets switch and weight row need a canvas pass before build. | G 3.6, G 2.3, G 12 |
| Q25 resolved (26 Nov 2026) | | (a) Only adults carry: over 10 kg per adult (B15 shows the suggestion); a dismissed suggestion returns when the bag's people or target change. (b) Yes, only while it exists and is not renamed. (c) Done (design pass, G 8.9); the artboards win over older text; the pets row is "Include pets"; kit gaps in kit order. | G 3.6, G 8.9, G 13 |

### Shopping list decisions (owner, 2 Dec 2026)

The owner approved [`design/shopping-list.md`](design/shopping-list.md) with all of its recommendations (SL 17): no new tab (a Dashboard row on phones, a sidebar item on desktop); the replacement horizon is expired plus the middle reminder threshold (30 days); a bag's water and food join the list on request only, kit lines are automatic; documents, contacts, cash and a change of clothes stay off the list; the expired batch is removed on save, with Undo; food is one product plus "or any food with N kcal"; no shop reminder notification; the screen is kept on by a small in-repo plugin; no "keep at least N" for now.

Settled by the owner during T1 and therefore not open: no product photos and no 3D in the app; illustrations arrive through T30 into the slots of §13.

---

## Appendix A. Sample data (canvas, 24 Nov 2026)

Fixture file: `app/tests/fixtures/sample-household.ts` (T5). Household: 2 adults, 1 child, 1 dog (1,000 ml and 250 g a day). Settings: defaults, target 7 days. Locations: Pantry, Garage, Go-bag, Bathroom.

Values in *italics* are not on the canvas; they were chosen so the canvas totals hold and are fixture data only.

| # | Product | Category | Unit | Per unit | Batches: quantity · location · effective expiry (precision) |
|---|---|---|---|---|---|
| 1 | Jerrican 10 L (self-filled) | Water, `waterContainer` | container | 10,000 ml | 2 · Garage · filled 2026-06-12 |
| 2 | Água mineral 1.5 L (barcode 5601045300150, source off) | Water | bottle | 1,500 ml | 6 · Pantry · 2027-03-31 (month); 12 · Garage · 2027-11-30 (month) |
| 3 | Água 0.5 L | Water | bottle | 500 ml | 1 · Go-bag · 2027-06-30 (month) |
| 4 | Água 5 L (garrafão) | Water | bottle | 5,000 ml | 1 · Pantry · 2027-08-31 (month) |
| 5 | Leite UHT meio-gordo 1 L | Food | carton | 1,000 ml, *470 kcal* | 2 · Pantry · 2026-11-28 (day); 4 · Pantry · 2027-02-28 (month) |
| 6 | Bolachas Maria 200 g | Food | pack | 200 g, *880 kcal* | 1 · Pantry · 2026-11-30 (month); 3 · Pantry · 2027-06-30 (month) |
| 7 | Barras de cereais | Food | bar | no kcal | 6 · Pantry · 2026-12-15 (day) |
| 8 | Esparguete 500 g | Food | pack | 500 g, *1,750 kcal* | 2 · Pantry · 2026-12-31 (month); 3 · Pantry · 2028-08-31 (month) |
| 9 | Pêssego em calda 820 g | Food | can | 820 g, *600 kcal* | 1 · Pantry · 2027-01-31 (month); 2 · Pantry · 2028-09-30 (month) |
| 10 | Arroz agulha 1 kg | Food | pack | 1,000 g, *3,500 kcal* | 3 · Pantry · 2028-04-30 (month) |
| 11 | Grão-de-bico cozido 540 g | Food | jar | 540 g, *465 kcal* | 6 · Pantry · 2029-02-28 (month) |
| 12 | Atum em azeite 120 g | Food | can | 120 g, 230 kcal | 10 · Pantry · 2029-09-30 (month) |
| 13 | Mel 500 g | Food | jar | 500 g, no kcal | 1 · Pantry · no expiry |
| 14 | Paracetamol 500 mg | Medicine & first aid | tablet | — | 20 · Bathroom · 2026-10-31 (month) |
| 15 | Kit de primeiros socorros | Medicine & first aid | kit | — | 1 · Go-bag · 2027-02-28 (month) |
| 16 | Ração para cão 3 kg | Pets (`petType` dog) | bag | 3,000 g | 1 · Garage · 2027-02-15 (day) |
| 17 | Gás para fogareiro 230 g | Fuel & cooking | cartridge | — | 2 · Garage · no expiry |
| 18 | Pilhas AA | Light & power | battery | — | 8 · Go-bag · 2031-12-31 (month) |
| 19 | Lanterna | Light & power | custom "torch" | — | 1 · Go-bag · no expiry |
| 20 | Fósforos | Fuel & cooking | box | — | 3 · Go-bag · no expiry |

Totals asserted by tests: 20 products, 25 batches (15 Pantry, 4 Garage, 5 Go-bag, 1 Bathroom), 4 locations; water 52,500 ml; food 32,480 kcal; inventory group sums "4 products · 52.5 L" and "9 products · 32,480 kcal".
