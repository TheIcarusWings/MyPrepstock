# Shopping list

Status: **approved by the owner on 2 Dec 2026, with every recommendation of SL 17** (the
answers are recorded there). Built on 2 Dec 2026, branch `shopping-list`: schema version 4,
export `schemaVersion` 4. Where the build differs from this text, SL 19 says so.

Owner request, 1 Dec 2026: "something that is missing in this product. a shopping list
so people know what they need to buy when they are in the store".

Canvas: row **"Shopping list (pending approval)"**, artboards 129 to 145, on
<https://claude.ai/artifact/Uu8PcFz7djYTs8wFDxzErQ>. Dark by default; every artboard has
the usual `theme` tweak. The print sheet is light only.

"§n" refers to [`../architecture.md`](../architecture.md), "G n" to
[`go-bag.md`](go-bag.md), "E n" to [`add-essentials.md`](add-essentials.md), "SYNC-n" to
[`../sync/spec.md`](../sync/spec.md), "SL n" to this document.

| # | Artboard | Shows |
|---|---|---|
| 129 | Shop-Entry-Dashboard | Dashboard row "Shopping list" under the gap card |
| 130 | Shop-Entry-Expiring | "On your list" markers, and More: "Add to shopping list" |
| 131 | Shop-Entry-Item | Item detail, More: "Add to shopping list" |
| 132 | Shop-Entry-Essentials | Add essentials picker with the link to the list |
| 133 | Shop-List | The list: your items and the worked-out sections |
| 134 | Shop-Line-BuyAs | A line's details: pack sizes and "Not this trip" |
| 135 | Shop-Add-Item | Adding your own item |
| 136 | Shop-Mode | "In the shop": by aisle, large rows, ticks, screen kept on |
| 137 | Shop-Bought | "Add what you bought": the queue |
| 138 | Shop-Bought-Saved | Saved in the queue; expired batch removed, with Undo |
| 139 | Shop-Share | Share as text, Copy, Print |
| 140 | Shop-Print | The A4 sheet |
| 141 | Shop-All-Covered | Nothing to buy |
| 142 | Shop-First-Run | No stock yet: the starter list |
| 143 | Shop-List-Android | Android, scope "At home" |
| 144 | Shop-List-PT | pt-PT |
| 145 | Shop-Desktop | Desktop page with the side pane |

Sample data on the artboards: Appendix A of the architecture on 24 Nov 2026, the Go-bag of
the Print-Sheet artboard, and two items typed by the user.

---

## SL 1. What exists today

Checked in the code on `main` (schema version 3).

- The Dashboard gap list (§8.12, `domain/readiness.ts` `gapList`) already says "Add 17.5 L
  of water · For example 12 bottles of 1.5 L". It is a hint on one screen. It is not a
  list, cannot be ticked, and food has no buyable amount.
- Essentials (`domain/essentials.ts`, E 5) and bag kit lists (`domain/bag.ts`
  `bagKitStatus`) know what is missing, per line.
- Expiring (§8.4, §8.13) knows what is expired or close, and "Replaced" removes the old
  batch and opens the add flow.
- There is no place for anything the app cannot work out (bin bags, spare batteries).
- `PlatformService` shares files, not text, and nothing keeps the screen on.

## SL 2. Decisions in one page

1. **The list is worked out, not stored.** Gaps, replacements, missing essentials and
   kit lines are computed from the stock every time the list is shown, with the same
   live queries as the Dashboard. There is no "refresh" and no stale list.
2. **Four things are stored**, in one new store: the user's own items, ticks, "left out
   this trip", and the pack size chosen for a line.
3. **A tick means "in the basket".** A ticked line stays on the list, struck through,
   until its stock is added or the user removes it.
4. **The loop is list, shop, stock.** "Add what I bought" sends each ticked line through
   the existing add flow with the item and the amount filled in.
5. **No new tab on phones.** The list is a page opened from a Dashboard row, like the
   essentials picker. On desktop it is a sidebar item.
6. **Free and offline.** No account, no network call, no entitlement check, no
   notification. Sharing is plain text and print until sync ships.

## SL 3. The flow

```
Dashboard row ──▶ Shopping list (/shopping) ──▶ Start shopping ──▶ In the shop
   ▲                 │  tap a line: details          (tick, tick, tick)
   │                 │  +: add your own item              │
   │                 │  share: text, copy, print          ▼
   │                 ▼                              Finish shopping
   └── stock updated ◀── add flow, once per ticked line ◀── Add what you bought
```

1. **Plan.** The list opens grouped by reason (SL 6). The user adds their own items,
   changes a pack size or leaves a line out.
2. **Shop.** "Start shopping" switches the same data to shop order (SL 7). Tap a row to
   tick it.
3. **Stock.** "Finish shopping" (or the Dashboard row, later) opens "Add what you
   bought" (SL 8). Each ticked line goes through the add flow; saving clears the line.
4. A line also leaves the list whenever the need behind it is gone, however the stock
   got there (a scan, "Replaced", an import).

## SL 4. Entry points and navigation

| # | Where | What | Artboard |
|---|---|---|---|
| 1 | Dashboard, a row of its own under the gap card | "Shopping list · 14 to buy: these gaps, 5 to replace, 2 of your own". States: nothing to buy ("Nothing to buy"); shop in progress ("Continue shopping · 5 of 14 in the basket"); ticked lines waiting ("Add what you bought · 5") | 129 |
| 2 | Expiring | Rows that are on the list carry an "On your list" marker. More gains "Add to shopping list" for rows that are not (SL 5.4). A cart button beside the bell | 130 |
| 3 | Item detail, More | "Add to shopping list": a line tied to that item (SL 5.6) | 131 |
| 4 | Add essentials picker | One card: "Both are on your shopping list. Open". Missing lines say "on your shopping list" | 132 |
| 5 | Go-bag Dashboard | Same row as entry 1, opening the list scoped to that bag | 129 (note) |
| 6 | Desktop | Sidebar item "Shopping list" | 145 |

**Gap rows keep their meaning.** A home gap is always on the list, so a per-row "Add to
shopping list" button would do nothing. The row under the card is the one action. The
only gaps that are not automatic are a bag's water and food (SL 17, question 3).

**Why no tab.** iOS has five tabs, the limit, and all five are used daily or hold the
scanner. Shopping happens weekly at most; replacing Expiring or Settings would cost more
than it gives. The Dashboard is the first screen, so the list is one tap from launch.
Android keeps four destinations for the same reason (one design, two platforms). The
desktop sidebar has room and is where planning and printing happen, so it gets an item.

Routes (the page follows E 4: a page over the current tab on phones):

| Path | Screen |
|---|---|
| `/shopping` | The list. `?scope=home` or `?scope=<bagId>` (G 8.4 `scopeParam`); `?mode=shop` for "in the shop"; `?line=<lineId>` opens that line's details |
| `/shopping/bought` | "Add what you bought" |
| `/add?…&shopping=<lineId>&quantity=<n>` | The add flow opened for a line (SL 8) |

Desktop: `/shopping` is a main-pane page with the sidebar item selected; `?line=` fills
the side pane (desktop-web.md §5.2 rules). Keys: `4` Shopping list, `5` Settings (was
`4`), `A` add item, `P` print. Android back: closes a sheet, else leaves shop mode, else
goes back.

## SL 5. Generation rules

Pure function `shoppingLines(input): ShoppingLine[]` in a new `domain/shopping.ts`. Inputs
are what the Dashboard already loads (household, pets, settings, categories, locations,
products, batches, the preset's essentials and kit lists, `today`) plus `stockEvents` of
the last `t2` days and the `shoppingItems` rows. No I/O, no clock.

Notation: `t2 = settings.alertThresholds[1].days` (the middle threshold, default 30).
`ceil` rounds up to a whole number. All amounts are canonical integers (ml, kcal, g, units,
§5.1).

### SL 5.1 Line ids

Every line has a stable id. Worked-out lines use fixed ids, so two devices name the same
line the same way (as `labelCorrections` uses the barcode).

| Line | Id |
|---|---|
| Home water, food | `water_home`, `food_home` |
| Home pet food | `pet_<petType>_home` |
| Replacement for a product | `rep_<productId>` |
| Checklist or kit line | `ess_<essentialId>` |
| A bag's water, food (only if SL 17 Q3 is "on request") | `water_<bagId>`, `food_<bagId>` |
| The user's own lines | a UUIDv7 |

All match the id pattern `^[A-Za-z0-9_-]{1,64}$` (§10.5.4).

### SL 5.2 Replacements

For each live `standard` product `p` (self-filled water containers are refilled, not
bought, and are excluded):

```
due(p)      = live batches of p with quantity ≥ 1, not snoozed (§8.4),
              and bucket ∈ { expired, d7, d30 }           // daysLeft ≤ t2
dueUnits    = Σ quantity over due(p)
expiredUnits= Σ quantity over due(p) with daysLeft < 0
entry       = addDays(min dueDate over due(p), −t2)       // the day the oldest one came within the horizon
addedSince  = Σ quantityDelta of live `add` stock events of p whose local date ≥ entry
need        = max(0, dueUnits − addedSince)
expiredNeed = max(0, expiredUnits − addedSince)           // adds replace the most urgent first
```

A line `rep_<p>` exists when `need > 0`. Its amount is `need` in the product's unit.

- `addedSince` is what closes the line: once the user has added that many units of the
  product by any route (the queue, a scan, "Replaced"), the replacement is done. The old
  batch that has not expired yet stays in stock and on Expiring.
- Sub-line: the most urgent due batch, "Expired 24 days ago" or "Expires in 4 days",
  with the bag marker when that batch is in a bag.
- With a scope (SL 6), `due(p)` keeps only batches in that scope.
- Example, 24 Nov 2026: Paracetamol 20 tablets (−24 days), Leite UHT 2 cartons (4),
  Bolachas Maria 1 pack (6), Barras de cereais 6 bars (21), Barras energéticas 12 bars in
  the Go-bag (26). Pêssego em calda (68 days) is outside 30 days and is not listed.
  Jerrican 10 L (refill in 18 days) is excluded.

**Why 30 days.** It is the threshold the app already calls "Use it or swap it this month"
and the one the print sheet marks SOON. At 90 days ("plan a replacement") the list would
ask people to buy months early. It follows the user's own setting, so a household that
changed the middle threshold gets that horizon.

### SL 5.3 Gaps turned into buyable amounts

`home = computeHomeReadiness(...)` (G 3, the Dashboard's own numbers). For each role
`r ∈ { water, food, petFood(type) }` with `!home[r].met`:

```
perUnit(p)  = p.volumeMl            for water
            = unitKcal(p)           for food          (domain/product.ts)
            = p.massG               for pet food
credit(r)   = Σ expiredNeed(p) × perUnit(p)   over replacement lines of role r, home-counted batches only
toBuy(r)    = max(0, home[r].short − credit(r))
```

The credit avoids buying twice: an expired batch is not counted in stock, so its
replacement, already on the list, will close that much of the gap. Batches that have not
expired yet are still counted, so replacing them like for like changes nothing and earns
no credit.

A gap line exists when `toBuy(r) > 0`.

**Which product.** Candidates are live `standard` products of that role whose
`perUnit` is known and greater than 0 (for pet food, of that pet type by the rule of
§8.2). They are ranked by countable stock in the role's unit (units × `perUnit`, §8.2
`isCountable`), then by later `updatedAt`, then by lower id. Products with no stock left
are candidates too (rank last), so a household that ran out still sees its usual bottle.

```
chosen = the product saved on the line (SL 9) if it is still a candidate, else the first candidate
count  = ceil(toBuy(r) / perUnit(chosen))        // whole packs, never fewer than needed
```

- Example, water: short 17,500 ml, no expired water. Água mineral 1.5 L has the largest
  stock (27 L): `ceil(17,500 / 1,500) = ceil(11.67) = 12` bottles (18 L). The other options
  on artboard 134: Água 5 L `ceil(3.5) = 4` (20 L); Água 0.5 L `35` (17.5 L).
- Example, food: short 5,320 kcal, no expired food. Arroz agulha 1 kg has the largest
  stock (3 × 3,500 = 10,500 kcal): `ceil(5,320 / 3,500) = 2` packs. Esparguete 500 g would
  be `ceil(5,320 / 1,750) = 4`.
- The line shows the product name and the count in the product's unit ("12 bottles"). The
  sub-line names the resource and the gap before rounding ("Water · 17.5 L short"). For
  food the details sheet and the shop row add "or any food with 5,320 kcal", because
  energy can come from anything.
- **Any.** The details sheet offers "Any water / food" (saved as "no product"). The line
  then shows the plain amount.
- **No candidate** (new household, artboard 142): the plain amount. "Water · 70 L",
  "Food · 37,800 kcal", "Dog food · 1.8 kg", with the Dashboard's arithmetic line as
  the sub-line.
- **Plain amounts are rounded up**, never half-up, to the precision of §5.1: litres and
  kilograms to one decimal (`ceil(ml / 100) / 10`), below 1 L or 1 kg to 10 ml or 10 g,
  kcal to the integer; imperial the same way after conversion. 17,440 ml reads "17.5 L",
  not "17.4 L".
- The product's size is the only pack information the app has. Multipacks ("6 × 1.5 L")
  are not guessed.
- `count` is capped at 999 for display ("999+").

### SL 5.4 Essentials and kit lines

A line per checklist item that is short, where the item can be bought. `EssentialItem`
gains a static field `shop: boolean` (preset data in `presets/`, not stored, §4.15):
`false` for lines that are prepared rather than bought (copies of documents, contacts on
paper, cash, change of clothes; the owner confirms the list, SL 17 question 4). Target
lines (`waterTarget`, `foodTarget`) are covered by SL 5.3.

For each `linkedProducts` item `e` with `shop = true`, over the home checklist and every
live bag that has a kit list:

```
Nh      = needed at home (§8.11), 0 if the home checklist has no such line
Nb      = Σ over bags of the needed quantity of e in that bag's kit (G 3.5), for the bag's people
T       = Σ quantity of live batches of live products with essentialId = e.id   // anywhere; expired count (§8.11)
count   = max(0, max(Nh, Nb) − T)
```

A unit in a bag counts for the home checklist too, so the household needs
`max(Nh, Nb)` units in all. When `count = 0` but a bag is still short, the answer is to
pack the one at home; that is the kit list's job, not a purchase, and no line is shown.

- The line appears once. It sits under "Essentials" when home is short, else under "For
  \<bag name\>" (the first short bag in `sortOrder`). Sub-line: "Checklist", "Checklist ·
  home and Go-bag", or "To pack".
- Unit: the item's `unit`. Label: the preset's translated label.
- Under the list, when lines were left out because `shop = false`: "Change of clothes,
  contacts and cash are on the kit list too. They are things to prepare, not to buy."
  with a link to the picker.
- Example: Battery radio and Whistle are needed at home (0 of 1) and in the Go-bag kit:
  `max(1, 1) − 0 = 1` each. Usual medication, hygiene products and power bank are short
  in the Go-bag kit only.

### SL 5.5 Items running low against a target

**Not in this design.** The app's targets are for the household (days of water, food and
pet food) and for checklist lines; SL 5.3 and SL 5.4 already turn both into lines. A
"keep at least N" number per item would be new data for the user to maintain on every
product. The need it serves is met by entry 3 ("Add to shopping list" on any item).

### SL 5.6 The user's own lines

| Kind | Made by | Shows |
|---|---|---|
| `manual` | "Add an item" (artboard 135) | the typed name, an optional whole number, an optional aisle (category) |
| `product` | "Use this" in that sheet; item detail, More; Expiring, More | the product's name and unit, an optional quantity. From Expiring it remembers the batch (`replacesBatchId`) and starts at that batch's quantity |

A `product` line for a product that also has a `rep_` line is folded into the `rep_` line
(the larger amount wins) so nothing is listed twice.

### SL 5.7 Order and counts

Plan order (artboard 133): Added by you (oldest first) · To reach N days (water, food, pet
food in card order) · Replace (most urgent first, §8.4 `compareDue`) · Essentials (picker
group order, E 5.3) · For \<bag\>, one section per bag in `sortOrder` · In the basket ·
Left out (collapsed).

"N to buy" counts lines in the current scope that are neither ticked nor left out. The
Dashboard row counts with scope All.

## SL 6. The list (artboards 133, 134, 135, 141, 142)

- **Head.** Title, "14 to buy · follows your stock". Share and + in the navigation bar.
- **Scope switch** All / At home / one per bag, only when a bag exists (the control of
  Expiring, G 8.4). At home hides bag sections and bag batches; a bag shows that bag's
  kit lines and replacements, and the user's own lines.
- **A line** is two controls: a 44 px tick (a checkbox) and the line itself, which opens
  its details. Name, one sub-line (why), and the amount with its unit on the right.
- **Details sheet** (134). For water, food and pet food: the pack options of SL 5.3, each
  with its sum, as a radio group; the choice is saved. For every worked-out line: "Not
  this trip". For the user's own lines the sheet edits name, amount and aisle, and has
  "Remove from list".
- **Not this trip** moves the line to "Left out", collapsed at the bottom, and shows a
  toast with Undo. It comes back when the user taps "Put back", and is forgotten when the
  need behind it is gone.
- **Add an item** (135). Name required (1 to 120 characters). Matching inventory items
  are offered as the user types (`normaliseText`, E 5.6: no accents, no capitals); "Use
  this" makes a `product` line. Amount optional. Aisle optional: guessed from a matched
  item, else Tools & other. "Add and write another" keeps the sheet open.
- **Bottom bar.** "Start shopping". When lines are ticked and no shop is on, a second
  button: "Add what I bought (5)".
- **Nothing to buy** (141): shown when there is no line at all. One sentence that names
  what is true (target met, checklist complete, nothing within N days) and "Add an item".
- **No stock yet** (142): the list is never empty for a new household. It is the starter
  list: plain amounts and the essentials.

## SL 7. In the shop (artboard 136)

"Start shopping" sets `?mode=shop`. Same lines, different presentation:

- **Order by aisle**: the line's category in the order of Settings › Categories
  (`sortOrder`); inside an aisle, by name. A line's category is its product's, the
  checklist item's `categoryId`, the user's choice, or Tools & other. Plain water, food
  and pet-food lines use those categories. No per-shop aisle map: one order, set once.
- **Rows** are 72 px, the whole row is the tick, the name is 19 px, the amount 22 px.
  Ticked rows move to "In the basket" at the bottom, struck through, with a filled tick:
  three signals, none of them colour alone. Tap again to put a line back.
- **Head**: "9 left", "5 of 14 in the basket", a meter.
- **Ticks are saved at once** (SL 9), so closing the app, a call or a restart loses
  nothing. The mode itself is remembered on the device (`meta['shopping']`) until "Done"
  or "Finish shopping".
- **The screen stays on.** New `PlatformService.keepAwake(on): Promise<boolean>`:

  | Platform | How |
  |---|---|
  | Web and PWA | Screen Wake Lock API (`navigator.wakeLock.request('screen')`), feature-detected, re-requested on `visibilitychange` |
  | iOS | `UIApplication.shared.isIdleTimerDisabled` through a small local Capacitor plugin |
  | Android | `FLAG_KEEP_SCREEN_ON` on the activity window, same plugin. No permission, no Play Services |

  It is requested when shop mode opens and released on leaving the mode, on pause, and
  after 30 minutes without a touch (a phone left in a pocket must not drain). The line
  "Screen stays on" is shown only when the call returned `true`; where it is not
  available the mode works the same and says nothing.
- **Offline.** Nothing here uses the network.
- "Finish shopping" releases the lock and opens "Add what you bought". "Done" leaves the
  mode and keeps the ticks.

## SL 8. After shopping (artboards 137, 138)

"Add what you bought" lists the ticked lines in shop order with what each will ask.
There is no stored queue: the queue is "the ticked lines", so it survives a restart and
can be finished later.

| Line | Opens | Then |
|---|---|---|
| A gap line with a product, a `rep_` line, a `product` line | the add flow as `known` for that product (`addBatchPath`), at the expiry step, quantity preset to the line's amount | saved as any add (§9.7): merge rule, usual place |
| A gap line with no product ("Any", or no candidate) | the scanner; "Add without barcode" stays available | the normal flow for what was scanned |
| `ess_` line | the add flow with `essential=<id>` (E 7): name, category and checklist link preset; if the line has exactly one product it opens on it. When only a bag is short, `location=<bagId>` | the product is linked to the checklist line as today |
| `manual` line | `addKindPath('item', { name })` with the typed name and the category | a new item, or the user swipes the row away: "Not for stock" |

- Every add URL carries `shopping=<lineId>`. The add flow shows "2 of 5" in place of its
  title and, on Saved, "Next: \<name\>", "Scan the next one" and "Finish later" (the
  pattern of E 7.4).
- **Saving clears the line**: the line's row is tombstoned in the same transaction as the
  batch (SL 9). Whether a worked-out line then disappears or shows a smaller amount
  follows from the stock: buying 6 of 12 bottles leaves "6 bottles".
- **Scan them instead** opens the scanner with `shopping=queue`. A scanned barcode whose
  product matches a ticked line runs that line's flow; anything else is a normal add.
- **Replaced expired batches.** When the saved line is a `rep_` line, or a `product` line
  with `replacesBatchId`, every **expired** due batch of that product gets a `replace`
  event and is tombstoned, in the same transaction, exactly as "Replaced" does (§8.13).
  The removal has its own `groupId`. Saved says "The batch that expired on 31 Oct 2026
  was taken out of your stock" and a toast offers **Undo** (the existing Undo of an
  Expiring action), which restores the batch and leaves the new stock. Batches that have
  not expired are kept; Saved says "2 cartons from 28 Nov stay in your stock. Use them
  first."
- Swiping a row left in the queue, or "Remove from list" in a line's details, takes a
  line off without adding stock. For a worked-out line that is "Not this trip".
- Leaving the queue leaves the remaining lines ticked. The Dashboard row then reads "Add
  what you bought · 3".

## SL 9. Data model and migration

### SL 9.1 Store `shoppingItems` (synced)

One row per stored line. `ShoppingItem extends SyncFields`:

| Field | Type | Default | Invariant |
|---|---|---|---|
| `id` | id | | `manual`, `product`: UUIDv7. `auto`: the line id of SL 5.1 |
| `kind` | `'manual' \| 'product' \| 'auto'` | | never changes |
| `name` | string \| null | null | `manual`: 1 to 120 chars; else null |
| `categoryId` | id \| null | null | `manual` only; a live category or null |
| `productId` | id \| null | null | `product`: required, an existing product. `auto`: the pack choice of a `water_*`, `food_*` or `pet_*` line, else null |
| `anyProduct` | 0 \| 1 | 0 | `auto` gap lines only: "Any water / food" was chosen; then `productId = null` |
| `quantity` | int \| null | null | `manual`, `product`: 1 to 9,999 or null. `auto`: null (the amount is worked out) |
| `replacesBatchId` | id \| null | null | `product` only |
| `checkedAt` | instant \| null | null | set by a tick, cleared by an untick |
| `leftOut` | 0 \| 1 | 0 | `auto` only |

- An `auto` row exists only while it carries something (a tick, `leftOut`, a pack
  choice). When it carries nothing it is tombstoned. A tombstoned fixed-id row can become
  live again by a later write, as a label correction can (SYNC-110).
- **Nothing worked out is stored**: no amount, no reason, no section.
- Validation in `domain/validation.ts`, on every write and on import (§4 rule 4).
- Writes go through `data/write.ts` (§7.2), so each one appends a change-log entry.
- **Clean-up.** When the list opens and on resume, in one transaction: `auto` rows whose
  line is not generated now and whose `updatedAt` is more than 24 hours old are
  tombstoned (a tick on a need that has gone must not come back with the next gap);
  `product` rows whose product is tombstoned are tombstoned. "Delete item" tombstones the
  product's shopping rows in its own transaction.
- Device-local, in `meta['shopping']`: `{ mode: 'plan' | 'shop', scope, startedAt }`.
  Never exported or synced.

Operations (`data/operations/shopping.ts`): `addManual`, `addProduct`, `editLine`,
`removeLine`, `setChecked(lineId, checked)`, `setLeftOut`, `setPack(lineId, productId |
'any' | null)`, `clearAfterAdd(lineId, tx)` (called by the add flow's save).

### SL 9.2 Dexie version

**Version 4** (the next free version; if the sync release S2 lands first and takes 4,
this becomes 5):

```ts
export const STORES_V4 = { ...STORES_V3, shoppingItems: 'id' } as const;
```

- No index beyond the key: a household has tens of rows, filtered in memory like bags
  (§6 notes).
- `SYNCED_STORES` gains `'shoppingItems'`; `SyncedTable` and `StoreRows` gain it.
- The upgrade is additive: it creates the empty store and touches no existing row, bumps
  no `updatedAt`, writes no change-log row (§6.2 rules 2 and 3).
- `ROW_MIGRATIONS[4]` (`liftV3toV4`) adds `shoppingItems: []` to a v3 file.
- Test: a v3 fixture database opens with the current code and has an empty
  `shoppingItems` store (§6.2 rule 6).
- No change to existing stores. `EssentialItem.shop` is static preset data.

### SL 9.3 Export, import, snapshot

- **JSON backup**: `schemaVersion: 4`, `data.shoppingItems` (tombstones included),
  `counts.shoppingItems`. `docs/export-format.schema.json` gains the row type. The
  snapshot file includes the store because it is in `SYNCED_STORES`.
- **CSV**: unchanged (one row per batch).
- **Restore mode** (I2): replaced with everything else.
- **Import into a device with data** (I5): the list is history-like, a union by id.

  | Case | Keep newest | Keep both |
  |---|---|---|
  | Row id not on this device | inserted | inserted |
  | Row id on this device | the later `updatedAt` wins as a whole row (a tombstone is a version) | local kept |

  `productId`, `categoryId` and `replacesBatchId` are remapped with the matching of I3. A
  `product` row whose product is not live after the import is dropped; a missing
  `categoryId` or `replacesBatchId` becomes `null` (the repair rule of §10.5.4).
- Shopping rows never make a product a conflict and are not in the I4 counts. When the
  file adds any, the preview footer says "Also adds 3 shopping list items."
- A v1 to v3 file has no list; nothing on the device changes. `FIELDS_SINCE` still gains an
  entry, `4: { shoppingItems: every field }` (build brief, 2 Dec 2026): a file written before
  version 4 never writes over a list line on this phone, whatever it carries.

### SL 9.4 Sync: proposed merge rule

For `sync/spec.md` §6.4 when sync is built. Not in this build.

**SYNC-SL1. Class.** `shoppingItems` is last writer wins **per field group**, two groups
per row, each with its own stamp (the mechanism of SYNC-96 for settings):

| Group | Fields |
|---|---|
| content | `kind`, `name`, `categoryId`, `productId`, `anyProduct`, `quantity`, `replacesBatchId`, `deletedAt` |
| basket | `checkedAt`, `leftOut` |

Two people in the same shop tick different lines: different rows, no conflict. One ticks
a line while the other changes its amount: different groups, both kept. Both tick the
same line: the later stamp, same result.

**SYNC-SL2. Fixed ids.** `auto` rows have the same id on every device, so two devices
ticking "water" merge into one row instead of two.

**SYNC-SL3. Nothing worked out travels.** Each device computes the lines from the merged
stock. Two devices can differ for a moment (one has not received an add yet, or is a day
ahead); they agree once the stock has merged.

**SYNC-SL4. Repairs.** A `product` row whose product is tombstoned after a merge is
tombstoned (a deterministic repair, SYNC-108). A row pointing at a folded product
(`mergedInto`, SYNC-103) is read as pointing at the survivor.

**SYNC-SL5. Clean-up** of stale `auto` rows (SL 9.1) is an ordinary write. The 24-hour
age keeps a device whose date is a day behind from deleting a tick another device just
made.

**SYNC-SL6. Never synced:** `meta['shopping']` (which phone is in shop mode).

This is how family sharing arrives: with sync on, the list, the ticks and the items each
person adds are on every linked device, and "Share as text" stays for people outside
the household. No design change is needed on these screens; the Sync page already says
what is shared.

## SL 10. Sharing and print (artboards 139, 140)

**Share as text.** New `PlatformService.shareText(text): Promise<'shared' | 'copied' |
'cancelled' | 'failed'>`: native `Share.share({ text })`; web `navigator.share({ text })`
when available, else the clipboard with a "Copied" toast. "Copy" always uses the
clipboard. The app sends nothing itself.

Format (in the app language, numbers per §14.4, built by `domain/shoppingText.ts`):

```
Shopping list, 24 Nov 2026

WATER
- 12 × Água mineral 1.5 L

FOOD
- 2 × Arroz agulha 1 kg
- 2 × Leite UHT meio-gordo 1 L

TOOLS & OTHER
- Sacos do lixo 50 L
```

- Lines still to buy only (not ticked, not left out), in shop order, the current scope.
- `- <count> × <name>`; a plain amount reads `- Water, 17.5 L`; a line with no amount is
  the name alone. No reasons, no emoji, no markup: it must read well in SMS and notes.
- Aisle headings in capitals where the script has them; a blank line between aisles.

**Print.** `PdfService.buildShoppingList(scope): Promise<{ fileName, blob }>`
(`MyPrepstock-shopping-YYYY-MM-DD.pdf`), in the lazy pdfmake chunk, reusing the page
frame, fonts, header and footer of the inventory sheet (§10.6):

1. Title "Shopping list"; the household line; "14 lines to buy. Amounts are rounded up to
   whole packs of what you already stock."
2. One table per aisle. Columns: **Got** (an empty box) · **Item** · **Qty** · **Unit** ·
   **Why** (one short reason: "Water: 17.5 L short", "Replaces 2 that expire 28 Nov
   2026", "Go-bag kit", "Added by you").
3. Footer as §10.6 rule 6. Light only; words, not colour.
4. ja and zh-Hans print as HTML through `platform.printHtml` (§14.7).

**Desktop** (145): "Copy as text" and "Print" in the page header; the browser handles
the PDF as for the inventory sheet.

## SL 11. Notifications

**None.** A reminder before a planned shop needs a planned day, which the app does not
have and the user would have to enter and keep true. The expiry reminders already arrive
at 90, 30 and 7 days and the 30-day one is the moment an item joins this list. The
notification budget (60, §10.3.2) stays for dates. See SL 17 question 7.

## SL 12. Android, desktop, pt-PT

- **Android** (143): top app bar with back, share and overflow; Material segmented
  buttons for the scope; 16 px cards; 48 dp targets; a bottom bar with "Add item" (tonal)
  and "Start shopping" (filled). Sheets are Material bottom sheets. Shop mode is the same
  layout with 72 dp rows.
- **Desktop** (145): sidebar item between Expiring and Settings. A table (tick, item,
  why, to buy) grouped as on the phone, the selected line in the 372 px side pane. No
  "in the shop" mode; ticks work. Below 1280 px the rail shows the cart icon.
- **PWA**: everything works; the screen stays on where the browser grants the wake lock.
- **pt-PT** (144): "Lista de compras", formal address ("o seu stock"), decimal commas.

## SL 13. i18n

New namespace `shopping` (a lazy chunk loaded with the page, §14.1). `en` and `pt-PT`
are written together; the other eight locales follow the T31 process. Keys:

| Key | en | pt-PT |
|---|---|---|
| `title` | Shopping list | Lista de compras |
| `count` | {count, plural, =0 {Nothing to buy} one {# to buy} other {# to buy}} | {count, plural, =0 {Nada para comprar} one {# por comprar} other {# por comprar}} |
| `follows` | follows your stock | acompanha o seu stock |
| `countHome` | {count} to buy at home | {count} por comprar em casa |
| `scope.a11y` | Show what to buy for | Mostrar o que comprar para |
| `section.yours` | Added by you | Adicionados por si |
| `section.reach` | {days, plural, one {To reach # day} other {To reach # days}} | {days, plural, one {Para chegar a # dia} other {Para chegar aos # dias}} |
| `section.replace` | Replace | Substituir |
| `section.replaceHint` | expired, or within {days} days | expirados, ou a {days} dias |
| `section.essentials` | Essentials | Essenciais |
| `section.bag` | For {bag} | Para {bag} |
| `section.bagHint` | kit list | kit |
| `section.basket` | In the basket | No cesto |
| `section.leftOut` | Left out this trip | Fora desta vez |
| `line.water` | Water · {amount} short | Água · faltam {amount} |
| `line.food` | Food · {amount} kcal short | Comida · faltam {amount} kcal |
| `line.petFood` | {type, select, dog {Dog food} cat {Cat food} other {Pet food}} · {amount} short | {type, select, dog {Ração para cão} cat {Ração para gato} other {Ração}} · faltam {amount} |
| `line.plainWater` | Water | Água |
| `line.plainFood` | Food | Comida |
| `line.expired` | {count, plural, one {Expired # day ago} other {Expired # days ago}} | {count, plural, one {Expirou há # dia} other {Expirou há # dias}} |
| `line.expires` | {count, plural, =0 {Expires today} one {Expires in # day} other {Expires in # days}} | {count, plural, =0 {Expira hoje} one {Expira em # dia} other {Expira em # dias}} |
| `line.checklist` | Checklist | Lista |
| `line.checklistBoth` | Checklist · home and {bag} | Lista · casa e {bag} |
| `line.toPack` | To pack | Por pôr na mochila |
| `line.a11y` | {name}, {amount} | {name}, {amount} |
| `add.row` | Add an item | Adicionar um artigo |
| `add.title` | Add to the list | Adicionar à lista |
| `add.name` | Item | Artigo |
| `add.inInventory` | In your inventory | No seu inventário |
| `add.useThis` | Use this | Usar este |
| `add.howMany` | How many | Quantos |
| `add.optional` | (optional) | (opcional) |
| `add.aisle` | Aisle | Secção |
| `add.submit` | Add to list | Adicionar à lista |
| `add.another` | Add and write another | Adicionar e escrever outro |
| `detail.water` | Water to buy | Água para comprar |
| `detail.food` | Food to buy | Comida para comprar |
| `detail.explain` | You have {stock} of your {target} target, so {short} is missing. Choose how you buy it. | Tem {stock} do seu objetivo de {target}, por isso faltam {short}. Escolha como comprar. |
| `detail.option` | {quantity} of {name} | {quantity} de {name} |
| `detail.sum` | {short} ÷ {size} = {raw}, rounded up | {short} ÷ {size} = {raw}, arredondado para cima |
| `detail.most` | what you stock most | o que mais tem em stock |
| `detail.any` | {resource, select, water {Any water} food {Any food} other {Any}} | {resource, select, water {Qualquer água} food {Qualquer comida} other {Qualquer}} |
| `detail.orAny` | Or any food with {amount} kcal | Ou qualquer comida com {amount} kcal |
| `detail.notThisTrip` | Not this trip | Desta vez não |
| `detail.putBack` | Put back | Repor |
| `detail.remove` | Remove from list | Retirar da lista |
| `foot.rounding` | Amounts are rounded up to whole packs of what you already stock. Tap a line to change how you buy it, or to leave it out this trip. | As quantidades são arredondadas para embalagens inteiras do que já tem em stock. Toque numa linha para mudar a forma de a comprar, ou para a deixar de fora desta vez. |
| `foot.notToBuy` | {names} are on the list too. They are things to prepare, not to buy. | {names} também estão na lista. São coisas para preparar, não para comprar. |
| `foot.openKit` | Open the kit list | Abrir a lista do kit |
| `shop.start` | Start shopping | Começar as compras |
| `shop.left` | {count, plural, =0 {All in the basket} other {# left}} | {count, plural, =0 {Tudo no cesto} one {Falta #} other {Faltam #}} |
| `shop.progress` | {done} of {total} in the basket | {done} de {total} no cesto |
| `shop.awake` | Screen stays on | O ecrã fica ligado |
| `shop.hint` | Tap a line to tick it, tap again to put it back. Ticks are saved on this phone. | Toque numa linha para a marcar, toque outra vez para a repor. As marcas ficam guardadas neste telemóvel. |
| `shop.finish` | Finish shopping | Terminar as compras |
| `shop.ticked.a11y` | {name}, in the basket. {left} left. | {name}, no cesto. Faltam {left}. |
| `bought.cta` | Add what I bought ({count}) | Adicionar o que comprei ({count}) |
| `bought.title` | Add what you bought | Adicionar o que comprou |
| `bought.lead` | {count} in the basket. Each one opens the usual add steps with the item and the amount filled in. | {count} no cesto. Cada um abre os passos habituais com o artigo e a quantidade preenchidos. |
| `bought.asksDate` | Asks the expiry date | Pede a data de validade |
| `bought.asksDateRemoves` | Asks the date, removes the expired batch | Pede a data e retira o lote expirado |
| `bought.newItem` | New item: name it or scan it | Artigo novo: escreva o nome ou leia o código |
| `bought.startWith` | Start with {name} | Começar por {name} |
| `bought.scan` | Scan them instead | Ler os códigos |
| `bought.notNow` | Not now | Agora não |
| `bought.swipe` | Bought something you do not keep in stock? Swipe it left to take it off the list. | Comprou algo que não guarda em stock? Deslize para a esquerda para o retirar da lista. |
| `bought.progress` | {index} of {total} | {index} de {total} |
| `bought.next` | Next: {name} | Seguinte: {name} |
| `bought.scanNext` | Scan the next one | Ler o seguinte |
| `bought.later` | Finish later | Terminar depois |
| `bought.removedOld` | Off your shopping list. The batch that expired on {date} was taken out of your stock. | Saiu da lista de compras. O lote que expirou a {date} foi retirado do seu stock. |
| `bought.keptOld` | {quantity} from {date} stay in your stock. Use them first. | {quantity} de {date} continuam no seu stock. Use-os primeiro. |
| `toast.removedExpired` | Removed {quantity} (expired) | Retirou {quantity} (expirado) |
| `toast.leftOut` | {name} left out this trip | {name} fica fora desta vez |
| `toast.added` | Added to your shopping list | Adicionado à lista de compras |
| `toast.removed` | {name} removed from the list | {name} retirado da lista |
| `toast.copied` | Copied | Copiado |
| `share.title` | Share or print | Partilhar ou imprimir |
| `share.text` | Share as text | Partilhar como texto |
| `share.textSub` | Messages, notes, email | Mensagens, notas, email |
| `share.copy` | Copy | Copiar |
| `share.print` | Print or save as PDF | Imprimir ou guardar em PDF |
| `share.printSub` | A4, by aisle, with tick boxes | A4, por secção, com caixas para marcar |
| `share.foot` | Only what is still to buy is shared. MyPrepstock sends nothing itself: the share sheet of your phone does. | Só é partilhado o que falta comprar. O MyPrepstock não envia nada: quem envia é o menu de partilha do telemóvel. |
| `share.heading` | Shopping list, {date} | Lista de compras, {date} |
| `share.more` | {count, plural, one {…and # more line} other {…and # more lines}} | {count, plural, one {…e mais # linha} other {…e mais # linhas}} |
| `empty.title` | Nothing to buy | Nada para comprar |
| `empty.body` | Your {days}-day target is met, the checklist is complete and nothing expires in the next {horizon} days. | O seu objetivo de {days} dias foi atingido, a lista está completa e nada expira nos próximos {horizon} dias. |
| `empty.foot` | The list fills itself when stock runs down or a date comes close. | A lista enche-se sozinha quando o stock baixa ou uma data se aproxima. |
| `starter.count` | your starter list | a sua lista inicial |
| `starter.hint` | Nothing is in stock yet, so this is everything for {days} days. Add your first bottle and the water line switches from litres to bottles. | Ainda não há nada em stock, por isso isto é tudo para {days} dias. Adicione a primeira garrafa e a linha da água passa de litros para garrafas. |

Other namespaces:

| Key | en | pt-PT |
|---|---|---|
| `dashboard:shopping.title` | Shopping list | Lista de compras |
| `dashboard:shopping.summary` | {count} to buy: {parts} | {count} por comprar: {parts} |
| `dashboard:shopping.continue` | Continue shopping · {done} of {total} in the basket | Continuar as compras · {done} de {total} no cesto |
| `dashboard:shopping.bought` | Add what you bought · {count} | Adicionar o que comprou · {count} |
| `dashboard:shopping.foot` | The list turns the gaps above into amounts you can buy and adds what is about to expire. | A lista transforma as faltas acima em quantidades para comprar e junta o que está a expirar. |
| `expiring:onList` | On your list | Na sua lista |
| `expiring:actions.addToList` | Add to shopping list | Adicionar à lista de compras |
| `expiring:actions.addToListSub` | It joins the list by itself {days} days before the date | Entra na lista sozinho {days} dias antes da data |
| `expiring:shopping.a11y` | Shopping list, {count} to buy | Lista de compras, {count} por comprar |
| `item:actions.addToList` | Add to shopping list | Adicionar à lista de compras |
| `essentials:shopping.note` | {count, plural, one {It is on your shopping list.} =2 {Both are on your shopping list.} other {They are on your shopping list.}} | {count, plural, one {Está na sua lista de compras.} =2 {Estão os dois na sua lista de compras.} other {Estão na sua lista de compras.}} |
| `essentials:state.onList` | Missing · on your shopping list | Em falta · na sua lista de compras |
| `pdf:shopping.title` | Shopping list | Lista de compras |
| `pdf:shopping.lead` | {count} lines to buy. Amounts are rounded up to whole packs of what you already stock. | {count} linhas por comprar. As quantidades são arredondadas para embalagens inteiras do que já tem em stock. |
| `pdf:shopping.col.got` / `.item` / `.qty` / `.unit` / `.why` | Got / Item / Qty / Unit / Why | Tenho / Artigo / Qtd. / Unidade / Porquê |
| `pdf:shopping.why.*` | Water: {amount} short · Replaces {count} that expire {date} · Replaces {count} that expired {date} · {bag} kit · Added by you | Água: faltam {amount} · Substitui {count} que expiram a {date} · Substitui {count} que expiraram a {date} · Kit de {bag} · Adicionado por si |
| `exportImport:preview.shopping` | {count, plural, one {Also adds # shopping list item.} other {Also adds # shopping list items.}} | {count, plural, one {Também adiciona # artigo à lista de compras.} other {Também adiciona # artigos à lista de compras.}} |
| `desktop:nav.shopping` | Shopping list | Lista de compras |
| `common:nav.shopping` | Shopping list | Lista de compras |

Units, category names, checklist labels and dates reuse the existing namespaces. Product
names are data and are never translated.

## SL 14. Accessibility

1. **Ticks are checkboxes**: `role="checkbox"`, `aria-checked`, labelled "\<name\>,
   \<amount\>". In shop mode the whole row is the checkbox. Space or Enter toggles.
2. **Targets**: the tick is 44 px (48 dp on Android); shop rows are 72 px high.
3. **State is never colour alone**: a ticked line has a filled tick, struck-through text
   and a new position under "In the basket".
4. **Announcements**: a polite live region says "Água mineral 1.5 L, in the basket. 9
   left." Moving a ticked row does not move focus: focus goes to the next unticked row.
5. **Sheets** are dialogs with a labelled title, a focus trap and Escape or back to
   close; pack options are a radio group.
6. **Text size**: rows grow with Dynamic Type and font scale; names wrap
   (`overflow-wrap: anywhere`), the amount keeps its column. No truncation.
7. **Reduce Motion**: ticked rows move without animation.
8. **Contrast**: all text 4.5:1 in both themes on the kit tokens; the empty tick ring
   uses `--ink2` (3:1 against the card).
9. **Screen kept on** is announced once by the status line and can be left with "Done".
10. **Swipe actions have a second way**: every swipe (queue, Expiring) is also in the
    line's details or the row's menu.
11. **Print**: 12 pt body, boxes and words, no colour.
12. Overflow check (§14.7): `/shopping`, shop mode, the three sheets and the queue join
    `tests/e2e/overflow.spec.ts` at 360×800 in the pseudo-locale and `de`.

## SL 15. Offline, privacy, paywall

- No network call anywhere in this feature; §15.1 is unchanged. Product names shown come
  from the local database.
- Works with no account. Nothing is collected, no analytics event.
- **Free in every build.** No entitlement is read. A shopping list for emergency supplies
  is a readiness feature and never sits behind the plan; with sync, the shared list is
  part of what sync shares, not a separate purchase.
- Share and print leave the device only through the user's own share sheet or printer.
- The privacy policy needs no change.

## SL 16. Tests to add

**Domain (`domain/shopping.test.ts`), with the Appendix A fixture on 24 Nov 2026**

1. Water: short 17,500 ml → `water_home`, Água mineral 1.5 L, 12; options 12 / 4 / 35 in
   that order.
2. Food: short 5,320 kcal → `food_home`, Arroz agulha 1 kg, 2.
3. Rounding: 17,440 ml with no candidate reads "17.5 L"; exact multiples do not round up
   (`ceil(3,000 / 1,500) = 2`).
4. No candidate product → plain amount; a candidate with stock 0 is offered last.
5. A saved pack choice is used while it is a candidate and ignored after the product is
   deleted; "Any" gives the plain amount.
6. Pet food per type; a pet type with no daily amount gives no line.
7. Replacements: the five lines of SL 5.2; Pêssego (68 days) and the Jerrican are absent;
   a snoozed batch is absent.
8. `addedSince`: after adding 2 Leite the `rep_` line is gone and the old batch is still
   live; after adding 1 it reads 1; an undone add (tombstoned event) does not count.
9. Credit: an expired food batch of 3 × 600 kcal lowers `toBuy(food)` by 1,800; a batch
   expiring in 4 days does not.
10. Essentials: `max(Nh, Nb) − T` for home only, bag only, both, and "one at home, bag
    short" (no line); `shop = false` lines are never listed and are named in the footer.
11. A `product` line folds into the `rep_` line of the same product.
12. Scope At home, bag and All give the documented subsets; counts match.
13. Plan order and shop order; a manual line without category sorts under Tools & other.
14. Starter list for an empty inventory: 70 L, 37,800 kcal, 1.8 kg, the buyable essentials.
15. All covered → no lines.
16. Text format: the sample of SL 10 byte for byte, in en and pt-PT (decimal comma).
17. Property test: `shoppingLines` is a pure function of its input (same input, same
    output; the order of rows in the input does not matter).

**Data**

18. Version 3 → 4 upgrade leaves every existing row unchanged and creates the store.
19. Validation: each invariant of SL 9.1 rejects a bad row.
20. Tick, untick, left out, pack choice: one write and one change-log entry each; an
    `auto` row that carries nothing is tombstoned; re-ticking revives the same id.
21. Clean-up: a stale `auto` row older than 24 hours is tombstoned, a fresh one is not;
    deleting an item tombstones its shopping rows.
22. `clearAfterAdd` in the add transaction: line cleared, expired due batches get
    `replace` events and are tombstoned; Undo restores them and keeps the new batch; a
    failed save changes nothing.
23. Export contains `shoppingItems` and `schemaVersion: 4`; the JSON Schema validates it;
    a v3 file lifts to an empty list.
24. Import: union by id, Keep newest and Keep both, id remapping, a dangling product
    dropped, the preview footer.

**Services**

25. `keepAwake` on the fake platform; released on leaving the mode, on pause and after 30
    minutes; the status line is hidden when it returns `false`.
26. `shareText`: native share, web share, clipboard fallback.
27. PDF definition snapshot for the sample; ja and zh-Hans take the HTML path.

**UI and end to end (Playwright, iOS and Material modes)**

28. Dashboard row: count, the three states, opens the list.
29. Tick in plan and in shop mode; kill and reopen: ticks and mode are kept.
30. Details sheet: change the pack, the amount changes; "Not this trip" and Undo.
31. Add an item by name; "Use this"; "Add and write another".
32. The full loop offline: start shopping, tick three, finish, add them through the queue,
    the lines leave, the Dashboard gap closes.
33. Replacement of an expired batch: removed on save, Undo brings it back.
34. Expiring: markers, "Add to shopping list" for a later batch.
35. Desktop: sidebar item, key 4, side pane, Copy, Print.
36. Screen reader labels and focus order (axe plus the checks of §18.2).
37. Overflow at 360×800 in the pseudo-locale and `de`.
38. Budget (§18.1): the page is its own lazy chunk; initial JS does not grow by more than
    the Dashboard row.

## SL 17. Questions for the owner (answered 2 Dec 2026)

The owner approved the design on **2 Dec 2026 with all of the recommendations**:

| # | Question | Owner's answer, 2 Dec 2026 |
|---|---|---|
| 1 | A tab? | No new tab: a Dashboard row on phones, a sidebar item on desktop (Settings moves to key 5) |
| 2 | How far ahead to replace? | Expired plus the middle reminder threshold (30 days by default) |
| 3 | A bag's water and food | On request only ("Add this bag's water and food to the list"); kit lines are automatic |
| 4 | Things to prepare, not buy | Copies of documents, contacts on paper, cash and a change of clothes stay off the list and are named under it (`EssentialItem.shop = false` for `documents`, `contacts`, `cash`, `clothes` in both presets) |
| 5 | Expired batch on "Add what I bought" | Removed in the same save, with Undo |
| 6 | Food as one product | One product plus "or any food with N kcal" |
| 7 | A reminder before a planned shop | No notification |
| 8 | Keeping the screen on | A small plugin in this repository (`KeepAwake`, iOS and Android), the Screen Wake Lock API on the PWA |
| 9 | "Keep at least N" per item | Not now |

The questions as they were put:

1. **A tab?** *Recommendation: no.* A Dashboard row on phones (five tabs stay), a sidebar
   item on desktop (Settings moves from key 4 to 5). Alternative: replace a tab, which I
   advise against, or a fifth destination on Android only, which splits the platforms.
2. **How far ahead to replace?** *Recommendation: expired, plus the middle reminder
   threshold (30 days by default).* Later batches are added by hand from Expiring.
3. **A bag's water and food.** Kit lines are automatic. A bag's own water and food target
   (72 hours for everyone can be 27 L) would dominate the list, and many households fill
   the bag from home stock. *Recommendation: on request.* The bag's Dashboard gets "Add
   this bag's water and food to the list"; it stays until the bag's gap closes.
   Alternative: always automatic.
4. **Things to prepare, not buy.** *Recommendation: leave copies of documents, contacts
   on paper, cash and change of clothes off the list* and name them under it. Please
   confirm the lines, per preset.
5. **Expired batch on "Add what I bought".** *Recommendation: remove it in the same
   save, with Undo,* as "Replaced" does today. Batches that have not expired are kept.
   Alternative: always ask.
6. **Food as one product.** The food gap is shown as whole packs of the food you stock
   most, with "or any food with N kcal". *Recommendation: keep it to one product;* no
   meal planning, no mix.
7. **A reminder before a planned shop.** *Recommendation: no.* It needs a planned day
   nobody will maintain, and the 30-day expiry reminder is already the moment things join
   the list.
8. **Keeping the screen on** needs a few lines of native code on iOS and Android (no
   permission, no Google dependency). *Recommendation: a small plugin in this repo*
   rather than a third-party package.
9. **"Keep at least N" per item.** *Recommendation: not now* (SL 5.5). "Add to shopping
   list" on any item covers it without new numbers to maintain.

## SL 18. Not in this design

- Prices, budgets, shops, loyalty cards, online ordering, barcode scanning in the shop.
- A per-shop aisle order, or more than one list.
- Meal planning or a mix of foods for the kcal gap.
- Sharing with accounts or links. Family sharing arrives with sync (SL 9.4).
- Notifications.
- Changes to the gap list, the essentials maths, the Expiring actions or the add flow's
  steps. The add flow gains only the `shopping` and `quantity` parameters and the queue
  header and buttons on Saved.

## SL 19. As built (2 Dec 2026)

Where the build differs from the text above, and why:

1. **`FIELDS_SINCE`** gains entry 4 for the new store (SL 9.3 said none was needed): the build
   brief asked for it, so an older file can never reset a local list line. Older files carry no
   list rows after the lift, so nothing else changes.
2. **`includePlugins`**: the `KeepAwake` plugin is a local plugin inside the app targets
   (`ios/App/App/KeepAwakePlugin.swift` registered in `MainViewController`,
   `android/.../KeepAwakePlugin.java` registered in `MainActivity`), like `AppSettings` and
   `LabelReader`. `capacitor.config.ts` `includePlugins` lists npm packages only; naming the local
   plugin there would make `scripts/check-android-deps.mjs` look for a Gradle dependency that does
   not exist, so it is not listed. No new npm package and no new Gradle dependency.
3. **Routes on desktop**: the list is `/tabs/shopping` (a sidebar section, so the chrome stays);
   `/shopping` redirects there on the desktop layout, and `/tabs/shopping` redirects to `/shopping`
   on the phone layout. "Add what you bought" is `/shopping/bought` (desktop `/tabs/shopping/bought`).
4. **Item detail, More**: a More button beside Edit opens "Add to shopping list", "Add a batch" and
   "Edit item" (artboard 131); "Delete item" stays in the Edit sheet as before.
5. **Queue scanning on desktop**: "Scan them instead" carries the queue on the phone scanner; the
   desktop scan step adds a scanned product as a plain add.
6. **Swipe in the queue** also has a visible × button per row ("Take <name> off the list"), the
   second way SL 14 rule 10 asks for.
7. **Manual lines in the queue** open the add flow with the typed name and amount; the aisle is not
   carried (the add flow asks the category as for any item by hand).
