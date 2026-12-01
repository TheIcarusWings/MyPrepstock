# Add essentials

Status: approved by the owner on 27 Nov 2026 ("approve add essentials"), with the
recommended answer to every question in E 16. Built on the `add-essentials` branch.

Owner request, 27 Nov 2026: "the add essentials flow should also be better. I should
be able to click add essentials, chose what essential I'm adding a follow the flow".

Canvas: row **"Add essentials"**, artboards 75 to 90, on
<https://claude.ai/artifact/Uu8PcFz7djYTs8wFDxzErQ>. Dark by default; every artboard
has the usual `theme` tweak.

"§n" refers to [`../architecture.md`](../architecture.md), "G n" to
[`go-bag.md`](go-bag.md), "E n" to this document.

| # | Artboard | Shows |
|---|---|---|
| 75 | Essentials-Entry-Dashboard | Dashboard gap row "Add 10 missing essentials" |
| 76 | Essentials-Entry-Scan | "Add without barcode" sheet with a third choice |
| 77 | Essentials-Entry-Inventory | Inventory, checklist view, with the summary card |
| 78 | Essentials-Entry-Bag | Go-bag kit checklist with "Add from the kit list" |
| 79 | Essentials-Entry-KitReview | Kit review, "Add missing essentials" |
| 80 | Essentials-Picker | The picker, At home |
| 81 | Essentials-Picker-Search | Search, and "not on the checklist" |
| 82 | Essentials-Link | "Link an item I have" |
| 83 | Essentials-Add-Name | Add flow, first step, prefilled |
| 84 | Essentials-Add-Quantity | Add flow, quantity for a per-person line |
| 85 | Essentials-Saved | Saved, with "Add another essential" |
| 86 | Essentials-Picker-AllDone | All essentials done |
| 87 | Essentials-Picker-Bag | The picker scoped to the Go-bag |
| 88 | Essentials-Picker-Android | The picker, Android |
| 89 | Essentials-Picker-PT | The picker, pt-PT |
| 90 | Essentials-Desktop | Desktop dialog |

---

## E 1. What exists today

Checked in the code on `main` and in the running app (`?seed=sample`).

- The country preset has a home checklist (`preset.essentials`, 14 lines for Portugal,
  8 for Other / custom) and a bag kit list (`preset.kit`, 11 and 6 lines). A product
  is linked to a line by `Product.essentialId` (§8.11, G 3.5).
- The Dashboard gap row "N essentials missing" opens `Inventory?view=checklist`
  (`dashboard/destinations.ts`). That view lists the products that are linked, so it
  shows what the user has and never what is missing.
- The add flow accepts `?essential=<id>` and `?location=<id>` (`AddPage.parseAddEntry`,
  `routes.ts` `EXTRA_KEYS`). With an essential it presets the name, the category and
  the link, and skips the category step. If exactly one product is already linked to
  the line, it opens on that product instead (`AddFlow.tsx`). Only the bag's kit gap
  rows use it (`addKindPath('item', { location, essential })`).
- On that flow nothing says the item is for the checklist: the screen shows a
  category chip and "What is it?" with the label filled in.
- The Edit product sheet has a "Checklist item" select. It is the only way to link a
  product that already exists.
- "Start from the recommended checklist" on the empty Dashboard creates one empty
  placeholder product per line (`dashboard/checklist.ts`).
- There is no screen that edits the checklist. Lines come from the preset.

So the missing piece is a place to choose the line. The rest is small changes to
screens that exist.

## E 2. The flow

```
entry point ──► picker ──► add flow (prefilled, linked) ──► Saved
                  ▲  │                                        │
                  │  └─► Link an item I have ─► back, updated │
                  └──────── Add another essential ◄───────────┤
                            Next on the list ──► add flow ◄───┘
```

One picker, two scopes: **At home** (the home checklist) and **one bag** (that bag's
kit list). Choosing a line starts the existing add flow with `?essential=` and, for a
bag, `?location=`. Nothing about saving, merging or readiness changes.

## E 3. Entry points

| # | Where | Change | Shown when | Opens |
|---|---|---|---|---|
| 1 | Dashboard, gap card (75) | The row's title becomes "Add 10 missing essentials", like its neighbours "Add 17.5 L of water". Sub-line: the first three missing labels and "and N more". Value: "4 of 14". | a home line is not met (as today) | picker, At home |
| 2 | Scan, "Add without barcode" sheet (76) | Third choice "An essential from your checklist", sub-line "10 still to add: …" or "All 14 done". Desktop: third row in the first step of the add dialog. | the home checklist has at least one `linkedProducts` line | picker, At home; with `?location=` when Scan was opened into a bag |
| 3 | Inventory, checklist view (77) | A card above the list: count, meter, "10 still to add", button "Add essentials". | `filters.checklist` is on | picker; scoped to the bag when the Inventory scope is a bag |
| 4 | Dashboard, bag view, Kit checklist (78) | "N more missing" opens the picker (it opened Inventory). New last row "Add from the kit list". Named gap rows keep going straight into the flow. | the bag has a kit list and a line is not met | picker scoped to that bag |
| 5 | Kit review (79) | Link "Add missing essentials" in the "Review the essentials checklist" check. | a home line is not met | picker, At home |

Why these five. 1 is where the app tells the user something is missing, so it must
lead to fixing it. 2 is where every other add starts, and the owner's words are
"click add essentials". 3 fixes a view that today cannot show what is missing. 4 is
the same need for a bag. 5 costs one link and is the moment (every six months) when
missing lines get noticed.

Left out on purpose:

- **A tab, a floating button or a Settings row.** Essentials are a short, finite
  list; a permanent control would stay on screen after the list is done.
- **Item detail.** A product is linked from the Edit sheet today, and from the
  picker after this change (E 6).
- **Onboarding.** Nothing to add yet; the empty Dashboard covers it (E 16 Q2).
- **The Expiring list and Reminders.** Not about missing items.

## E 4. Routes and parameters

- New route `ROUTES.essentials = '/essentials'`, a page over the current tab like
  `/add` (no tab bar). Query: `location=<bagId>` scopes it to a bag. Without it, or
  when the id is not a live bag with `checklist: 'preset'`, the scope is At home.
- Desktop web: `?dialog=essentials`, with `|location=<id>` in the flat form that
  `routes.ts` already uses for `?add=`. One resolver for both, as §5.2 rule 4 of
  `desktop-web.md`.
- New helper `essentialsPath({ location? })` next to `addKindPath` and `scanPath`.
- `CHECKLIST_ROUTE` stays for the Inventory filter. The Dashboard row stops using it.
- New optional `name=<text>` on `/add?kind=item`: presets the name field, nothing
  else. Used by "Add “…” as a normal item" in search (E 5.6). Trimmed, at most 80
  characters.

How `?essential=` and `?location=` combine in the add flow:

| `essential` | `location` | Line looked up in | Location step | Counts for | Saved offers |
|---|---|---|---|---|---|
| set | none | `preset.essentials` | asked | home checklist | Add another essential → picker, At home |
| set | a bag with a kit list | `preset.kit`, then `preset.essentials` (today's order) | skipped (G 8.5 rule 2) | that bag's kit; also the home line when the bag counts at home (G 3.4) | Add another essential → picker for that bag |
| set | a home location | `preset.essentials` | skipped | home checklist | picker, At home |
| set | a bag with `checklist: 'none'` | `preset.essentials` | skipped | home line when the bag counts at home | picker, At home |
| unknown id | any | none | per location | nothing; plain manual add (today's behaviour) | Scan next, as today |
| none | any | none | per location | nothing | as today |

With a barcode (`/add?barcode=…&essential=…`, reached through "Scan its barcode",
E 7.3): the scanned product is linked to the line when it is saved, if its
`essentialId` is null. If it is already linked to another line it keeps that link
and the Saved screen says so ("Already counts as Torch"). `scanPath` already carries
both parameters.

The line in the scanner's address counts only for the scan it was asked for (review,
Dec 2026). The Scan tab reopens at its last address, so `?essential=` alone would link
every later scan to that line. The tap on "Scan its barcode" sets the line
(`essentials/linking.ts`, `setScanLine`); the scanner clears it when it is left for
anything but the add flow in front of it, and "Scan next" clears it too. An id that is
no line of linked products in the household's lists links nothing (`linkableLine`).

## E 5. The picker

### E 5.1 Scope and status maths

No new maths. The picker reads what the Dashboard reads.

- **At home:** `essentialsStatus(preset.essentials, household, products,
  homeCountedBatches(batches, locations), readiness)` (`domain/essentials.ts`, as
  `useEssentials()` does), with `essentialsCounts` for "4 of 14".
- **A bag:** `bagKitStatus(bag, preset.kit, household, products, batches)`
  (`domain/bag.ts`, through `useBagReadiness(bagId).kit`). `null` means the bag has
  no kit list: the picker falls back to At home.

State of a line, from its `EssentialStatus`:

| State | Rule | Text | Icon chip |
|---|---|---|---|
| missing | `have = 0` | "Missing" ("Missing · one for each person" when `perPerson > 0`) | grey |
| partial | `0 < have < needed` | "1 of 3 · one for each person" plus one segment per needed unit when `needed ≤ 6` | tinted |
| done | `met` | "Done" (bag: "Packed") with a tick, and what is linked: "Lanterna · 1 torch · Go-bag" | tinted |

Target lines (`waterTarget`, `foodTarget`): "5.2 of 7 days · 17.5 L short" from
`readiness`; done when `met`. They exist only At home.

"Still to add" is `total − met`, the same number as the Dashboard row.

A placeholder product (linked, no batches) leaves its line missing, as today.

### E 5.2 Layout (artboard 80)

Top to bottom:

1. Back, title "Add essentials", then "4 of 14 done" and "10 still to add" with a meter.
2. Scope switch, the existing `ScopeControl`: "At home" and one segment per live bag
   that has a kit list. Hidden when no such bag exists.
3. Search field.
4. The lines still to add, in groups (E 5.3).
5. "Have already" (bag: "Packed"): every done line, with a count.
6. A row "Something not on the list" → Scan (keeping `location`).
7. Foot: the preset's `basedOn` and `disclaimer` texts, when the preset has a source.

A bag scope also shows the bag card (72 px `goBag` tile, kit name, who the bag is
for) above the search, and its foot says where added items go (artboard 87).

### E 5.3 Grouping and sorting

Grouping by the product category would put seven of Portugal's twelve gear lines
under "Tools & other". So each `EssentialItem` gets a `group`, static preset data:

| `group` | Label (en) | Portugal lines | Order |
|---|---|---|---|
| `firstAid` | First aid and medicine | firstAidKit, medication | 1 |
| `lightPower` | Light, power and radio | radio, torch, powerBank | 2 |
| `documents` | Documents and money | contacts, documents, cash | 3 |
| `personal` | Clothing and hygiene | hygiene, clothes | 4 |
| `safety` | Tools and safety | whistle, extinguisher | 5 |
| `supplies` | Water and food | water, food | 6 |

Rules, in a pure function `pickerSections(statuses)` in a new
`domain/essentialsPicker.ts`:

1. A line that is not met goes to its group. A met line goes to "Have already".
2. Groups appear in the order above. A group with no unmet line is not shown.
3. Inside a group: missing before partial, then the preset's own order.
4. "Have already" keeps the preset's order.
5. `supplies` is last among the groups: its two lines are filled by stocking up, not
   by this flow, and they open Scan.

So "missing first" holds at three levels: unmet groups above done lines, missing
above partial, and the list gets shorter with every add.

The groups are app defaults for presentation. They are not ANEPC's and the foot text
does not say they are. `presets/provenance.ts` needs no entry for them;
`docs/presets.md` gets one sentence.

### E 5.4 A line

A row is two controls (never one inside the other):

- **The line** (a link, at least 44 px high): 40 px art, label, state text. It opens
  the add flow: `addKindPath('item', { essential: id, location })`. A target line
  opens `scanPath(mode, { location })`. A done line opens the flow too (a spare).
- **The "more" button** (44 × 44; horizontal dots on iOS, vertical on Android): an
  action sheet (desktop: `IonPopover`) with
  - "Add a new one" (same as the tap),
  - "Scan its barcode" → `scanPath(mode, { essential, location })`,
  - "Link an item I have" (E 6), hidden when there is no candidate,
  - on a done line, "Show what counts" → the linked product (or the Inventory
    checklist view when there are several).

Target lines have a chevron and no "more" button.

### E 5.5 Art

- Rows use `<ImageSlot id={item.illustrationId} size="row" decorative />`: the flat
  drawing where the line has one, otherwise the line icon of its category. No
  photographs in rows (owner rule of 26 Nov, `photo-tiles.md`).
- A 72 px tile with the photograph (`photo`) appears where one thing is in focus:
  the first step of the add flow (83), the bag card (87), and at 96 px in the
  desktop dialog's right column (90). `firstAidKit`, `headlamp` and `clipboard` have
  photographs; `radio` and `batteries` fall back to the drawing; six lines have no
  illustration and show the line icon on the same panel (E 16 Q10).
- A tile grid was considered and dropped: half the lines have no picture, and labels
  such as "Cópia de documentos importantes" do not fit under a tile.

### E 5.6 Search (artboard 81)

- Filters the lines of the current scope by label, in the app language. Case and
  accents are ignored (`String.prototype.normalize('NFD')`, strip marks,
  `toLocaleLowerCase(language)`). Done lines are included. Results: unmet first,
  then done, preset order; no group headers.
- Under the results, always, a group "Not on the checklist?": "Add “{text}” as a
  normal item" → `/add?kind=item&name={text}` (plus `location`), and "Scan a
  barcode".
- No match: the first group is replaced by one line, "Nothing on the checklist
  matches “{text}”."
- Local only. No history is kept.

### E 5.7 An item that looks like the line

When exactly one unlinked product in stock matches a missing line by name (E 6
rule 3), the line shows one sentence under it, "**Rádio portátil** in the Garage
looks like this.", and a "Link it" button. One tap links it; the Undo toast follows.
With two or more matches there is no sentence; the candidates are in the link sheet.

## E 6. Linking an item the user already has (artboard 82)

Opened from a line's "more" menu, or from "Link an item I have" on the first step of
the flow.

1. **Candidates:** live products with `essentialId = null` and at least one live
   batch in the scope (At home: a home-counted batch; a bag: a batch in that bag).
   Water containers are excluded.
2. **Shown first:** products in the line's category (`item.categoryId`). "Show items
   in other categories" lists the rest, grouped by category.
3. **Order inside a list:** name matches first, then by name. A name match is: the
   product name, normalised as in E 5.6, contains the line's label in the app
   language or in English. Pure function `linkCandidates(item, products, batches,
   scope, labels)`.
4. **Choosing:** a radio list and one button, "Link {name}". The sheet also offers
   "Add a new one instead".
5. **Effect:** `products.put({ ...product, essentialId: item.id })`. Nothing else
   changes. The line's status is recomputed by the live query.
6. **After:** the sheet closes, the line moves, and the Undo toast (§18.2 timing)
   reads "Linked Paracetamol 500 mg to Usual medication". Undo sets `essentialId`
   back to null.
7. **None:** with no candidate at all the menu entry and the button are not shown.
8. Suggestions never link by themselves. Every link is a tap.

Expired stock still counts (§8.11), so an expired product can be linked and the line
becomes done. The Expiring list keeps handling its date.

## E 7. Inside the add flow

The state machine of §9 stays. Changes apply only when `state.essentialId` is set.

### E 7.1 What the user sees

- **Title:** "Add essential" where the flow says "Add item".
- **First step (83):** a card with the 72 px tile, the line's label and "On your
  essentials checklist · need 1, have 0" (bag: "On the Go-bag kit list · …"). The
  question reads "What do you call it?" with the label filled in and selected.
- **Later steps (84):** the card collapses into the first summary chip, with the
  checklist icon and the label, tinted. Tapping it opens a sheet with one action,
  "Don't link to the checklist" (clears `essentialId` for this add).
- **Under Continue on the first step:** "Scan its barcode instead" and, when E 6 has
  candidates, "Link an item I have".
- **Existing product:** when exactly one product is linked to the line, the flow
  opens on that product (`known`), as today. The found sheet gains a link, "Add a
  different one", which restarts as `manual` with the line's preset.

### E 7.2 Steps per line

Two more static fields on `EssentialItem`:

- `expires: boolean`: whether the expiry step is asked.
- `unit: UnitId`: the default unit of a product created from the line.

| Line | `expires` | `unit` | Steps for a new product |
|---|---|---|---|
| firstAidKit | true | `kit` | name → exp → qty → loc → saved |
| medication | true | `box` | name → exp → qty → loc → saved |
| hygiene | true | `unit` | name → exp → qty → loc → saved |
| extinguisher | true | `unit` | name → exp → qty → loc → saved |
| clothes, radio, torch, whistle, powerBank, contacts, documents, cash | false | `unit` | name → qty → loc → saved |

Rules:

1. `cat` is never asked: the line gives the category (today's behaviour).
2. `chk` (the label check with size and energy) is never asked: it is for the roles
   `food`, `water` and `petFood` (`asksCheck`), and no `linkedProducts` line has one.
   No change; a test pins it.
3. `exp` is skipped when `expires` is false. `stepOrder` gets a `skipExpiry` flag in
   its state; `begin` sets `expiry = { type: 'none' }`. The answer shows as a "No
   expiry" chip; tapping it opens the expiry step through the existing `returnTo`
   path, so a date can still be given.
4. `loc` is skipped when `location` was given (G 8.5 rule 2).
5. `known` products follow the same rule 3 and rule 4.
6. A barcode scan inside the flow follows the scanned product's own category: a pack
   of biscuits scanned by mistake still gets its label check.

### E 7.3 Quantity (84)

- Starts at `max(1, needed − have)` for the line in the current scope. For a `known`
  product this replaces "last quantity".
- The pack-size chips (6, 12, 24) are not shown.
- Hint under the question: "One for each person: you need 3 and have 1." when
  `perPerson > 0`; "You need 1." otherwise; nothing when the line is already done.
- A live line under the stepper: "Change of clothes: 1 → 3 of 3. That completes
  it." It updates with the stepper and is announced politely.
- "Change unit" stays.

### E 7.4 Saved (85)

When the add was for a line:

- The cover row is replaced by a checklist row: "Usual medication is done" or
  "Change of clothes: 2 of 3", with "Essentials 4 → 5 of 14. 9 still to add" (bag:
  "Go-bag kit 3 → 4 of 11"). It opens the picker. When the add also changed water or
  food cover (a barcode scan of food), the cover row stays above it.
- Buttons, in this order:
  1. **Add another essential** → `essentialsPath({ location })`, replacing the
     history entry so Back from the picker does not return to Saved.
  2. **Next on the list: {label}** → the add flow for the next unmet
     `linkedProducts` line after this one in picker order, wrapping round. Not shown
     when no other line is unmet.
  3. **Done** → `onClose`.
- When this add completed the list: the row reads "All 14 essentials done" and the
  only button is Done.
- "Scan next" is not offered in this context.
- The usual-place question, "Add details" and the reminder pre-permission behave as
  today.

### E 7.5 Speed

For a line that does not expire, added into a bag: tap the line, Continue, Done.
At home it is one more tap for the place. With "Next on the list" the picker is not
needed between items. Back in the picker, the scroll position is kept and focus goes
to the first line still to add.

## E 8. States

| State | Behaviour |
|---|---|
| All lines done (86) | Head: tick, "All 14 essentials done", and "Your next kit review is on {date}" when kit reviews are on. The list shows every line under "Have already"; each still opens the flow. Entry 1 and 5 are absent (their own conditions), entry 2 and 3 read "All 14 done". |
| Checklist with no `linkedProducts` line | Cannot happen with today's presets (Other / custom has six). The rule is still fixed: entry points 2 and 3 are hidden, `/essentials` redirects to `/add`. No link to Settings, because no checklist editor exists, and no "coming soon". |
| Bag with `checklist: 'none'` | No kit section (today), no entry 4, no segment for it in the picker. |
| No bag, or no bag with a kit list | The scope switch is hidden. |
| Bag deleted while the picker is open | Falls back to At home. |
| Preset changed | Lines follow the new preset. Products keep their `essentialId`; ids the preset does not have stop counting (§8.11). |
| Placeholders from "Start from the recommended checklist" | Their lines are missing. Tapping one opens the flow on the placeholder (`known`), so no duplicate is created. |
| Car kit not counted at home | An item packed there does not tick the home line (G 3.4). The home line stays missing and says so under it: "1 in the Car kit, not counted at home". |
| Loading | The existing skeleton rows; the head shows no numbers until the queries resolve. |

## E 9. Desktop (artboard 90)

- A centred dialog, 920 px, like the first step of the add dialog
  (`desktop-web.md` §4.6): title, "Close Esc", `backdropDismiss` on.
- Left: search (focused on open; `/` returns to it), scope switch, the list as a
  `listbox` with group headings. Arrow keys move; Home and End jump.
- Right, 320 px: the selected line with a 96 px tile, "Need 1 · have 0", and
  "Add this" (Enter), "Scan its barcode" (B), "Link an item I have" (L),
  "Something not on the list". Keys are shown beside their buttons and follow the
  rules of `desktop-web.md` §6 (single keys pause in text fields; can be turned off).
- Choosing "Add this" swaps the dialog to the add steps (`?add=item|essential=…`),
  in the same modal. "Add another essential" swaps back.
- Under 768 px wide the web app uses the phone page.

## E 10. Data and code

No stored data changes, no migration, no export change.

- `EssentialItem` gains `group`, `expires`, `unit` (static, in `presets/*.ts`). The
  preset schema test requires them for `linkedProducts` lines and requires
  `group: 'supplies'` for target lines.
- New pure module `domain/essentialsPicker.ts`: `lineState`, `pickerSections`,
  `searchLines`, `linkCandidates`, `nextLine`, `startQuantity`.
- `domain/addFlow.ts`: `skipExpiry` in `OrderState`; `start` event carries
  `preset.skipExpiry`, `preset.unit` and `quantity`.
- `routes.ts`: `ROUTES.essentials`, `essentialsPath`, the dialog name, the `name`
  extra.
- New page `ui/pages/essentials/` (lazy chunk with its `essentials` strings).
- Touched: `dashboard/destinations.ts`, `DashboardView` (gap row), `BagView` (two
  rows), the Scan no-barcode sheet, `DesktopScanStep`, `InventoryScreen` (card),
  `KitReviewScreen` (link), `AddFlow`, `steps`, `SavedStep`.

## E 11. i18n

Every key is added to `en` and `pt-PT` together, then `npm run i18n:placeholders`
for the other eight (§14.5). No sentence is built from pieces; labels are passed as
ICU arguments. Counts use ICU plurals (`pl` and `ru` need `one`, `few`, `many`,
`other`).

Avoided on purpose: sentences that put a label after an article or inside a question
("Which torch is it?"), because gender and case differ per language. Labels appear
in quotes, after a colon, or as the subject.

| Namespace | Key | en | pt-PT |
|---|---|---|---|
| `essentials` | `title` | Add essentials | Adicionar essenciais |
| | `count` | {met} of {total} done | {met} de {total} completos |
| | `left` | {count, plural, one {# still to add} other {# still to add}} | {count, plural, one {Falta #} other {Faltam #}} |
| | `bag.count` | {met} of {total} packed | {met} de {total} na mochila |
| | `bag.left` | {count, plural, one {# still to pack} other {# still to pack}} | {count, plural, one {Falta #} other {Faltam #}} |
| | `scope.a11y` | Show the checklist for | Mostrar a lista de |
| | `scope.home` | At home | Em casa |
| | `search.label` | Search the checklist | Procurar na lista |
| | `search.bagLabel` | Search the kit list | Procurar na lista do kit |
| | `search.matches` | {count, plural, one {# match} other {# matches}} | {count, plural, one {# resultado} other {# resultados}} |
| | `search.none` | Nothing on the checklist matches “{text}”. | Nada na lista corresponde a «{text}». |
| | `search.elseTitle` | Not on the checklist? | Não está na lista? |
| | `search.addNormal` | Add “{text}” as a normal item | Adicionar «{text}» como artigo normal |
| | `search.addNormalSub` | It is saved to your inventory and does not count as an essential | Fica no inventário e não conta como essencial |
| | `search.scan` | Scan a barcode | Ler um código de barras |
| | `state.missing` | Missing | Em falta |
| | `state.missingEach` | Missing · one for each person | Em falta · uma por pessoa |
| | `state.partial` | {have} of {needed} | {have} de {needed} |
| | `state.partialEach` | {have} of {needed} · one for each person | {have} de {needed} · uma por pessoa |
| | `state.done` | Done | Completo |
| | `state.packed` | Packed | Na mochila |
| | `state.days` | {have} of {target} days · {short} short | {have} de {target} dias · faltam {short} |
| | `state.elsewhere` | {quantity} in the {bag}, not counted at home | {quantity} em {bag}, não conta em casa |
| | `group.have` | Have already | Já tem |
| | `group.packed` | Packed | Na mochila |
| | `group.counted` | Counted from your stock | Contado a partir do seu stock |
| | `suggest.text` | <b>{name}</b> in the {location} looks like this. | <b>{name}</b>, em {location}, parece ser isto. |
| | `suggest.link` | Link it | Associar |
| | `more.a11y` | More options for {label} | Mais opções para {label} |
| | `more.add` | Add a new one | Adicionar um novo |
| | `more.scan` | Scan its barcode | Ler o código de barras |
| | `more.link` | Link an item I have | Associar um artigo que já tenho |
| | `more.show` | Show what counts | Ver o que conta |
| | `else.title` | Something not on the list | Outra coisa que não está na lista |
| | `else.sub` | Scan or add any item the usual way | Digitalize ou adicione qualquer artigo como habitualmente |
| | `else.bagSub` | Scan or add any item into the {bag} | Digitalize ou adicione qualquer artigo para {bag} |
| | `bag.foot` | Everything you add here goes into the {bag}. Water and food are tracked by the bag's meters. | Tudo o que adicionar aqui vai para {bag}. A água e a comida são acompanhadas pelos medidores da mochila. |
| | `allDone.title` | {count, plural, other {All # essentials done}} | {count, plural, other {Os # essenciais estão completos}} |
| | `allDone.sub` | Nothing left to add. | Não falta nada. |
| | `allDone.review` | Your next kit review is on {date}. | A próxima revisão do kit é a {date}. |
| | `allDone.spare` | Tap a line to add a spare. | Toque numa linha para adicionar um extra. |
| | `link.title` | Link an item to “{label}” | Associar um artigo a «{label}» |
| | `link.sub` | Pick something already in your inventory. It then counts for this line. Nothing else about it changes. | Escolha algo que já está no inventário. Passa a contar para esta linha. Nada mais muda. |
| | `link.list.a11y` | Items in {category} | Artigos em {category} |
| | `link.other` | Show items in other categories | Mostrar artigos de outras categorias |
| | `link.confirm` | Link {name} | Associar {name} |
| | `link.addNew` | Add a new one instead | Adicionar um novo |
| | `link.toast` | Linked {name} to {label} | {name} associado a {label} |
| | `desktop.more` | Scroll for water and food, and the lines you already have. | Deslize para ver a água e a comida, e as linhas que já tem. |
| | `desktop.add` | Add this | Adicionar este |
| `presets` | `groups.firstAid` | First aid and medicine | Primeiros socorros e medicação |
| | `groups.lightPower` | Light, power and radio | Luz, energia e rádio |
| | `groups.documents` | Documents and money | Documentos e dinheiro |
| | `groups.personal` | Clothing and hygiene | Roupa e higiene |
| | `groups.safety` | Tools and safety | Ferramentas e segurança |
| | `groups.supplies` | Water and food | Água e comida |
| `add` | `essential.title` | Add essential | Adicionar essencial |
| | `essential.card.home` | On your essentials checklist · need {needed}, have {have} | Na sua lista de essenciais · precisa de {needed}, tem {have} |
| | `essential.card.bag` | On the {bag} kit list · need {needed}, have {have} | Na lista do kit de {bag} · precisa de {needed}, tem {have} |
| | `essential.name.q` | What do you call it? | Como lhe chama? |
| | `essential.name.hint` | Keep this name or type your own, for example the brand. | Mantenha este nome ou escreva o seu, por exemplo a marca. |
| | `essential.scan` | Scan its barcode instead | Ler antes o código de barras |
| | `essential.different` | Add a different one | Adicionar outro diferente |
| | `essential.chip.a11y` | Linked to the checklist line {label}. Change | Associado à linha {label} da lista. Alterar |
| | `essential.unlink` | Don't link to the checklist | Não associar à lista |
| | `essential.qty.each` | One for each person: you need {needed} and have {have}. | Uma por pessoa: precisa de {needed} e tem {have}. |
| | `essential.qty.need` | {needed, plural, one {You need #.} other {You need #.}} | {needed, plural, one {Precisa de #.} other {Precisa de #.}} |
| | `essential.qty.line` | {label}: {before} → {after} of {needed}. | {label}: {before} → {after} de {needed}. |
| | `essential.qty.completes` | That completes it. | Fica completo. |
| | `saved.essential.done` | {label} is done | {label}: completo |
| | `saved.essential.partial` | {label}: {have} of {needed} | {label}: {have} de {needed} |
| | `saved.essential.count` | Essentials {before} → {after} of {total}. {left, plural, one {# still to add} other {# still to add}} | Essenciais {before} → {after} de {total}. {left, plural, one {Falta #} other {Faltam #}} |
| | `saved.essential.bagCount` | {kit} {before} → {after} of {total} | {kit} {before} → {after} de {total} |
| | `saved.essential.allDone` | {count, plural, other {All # essentials done}} | {count, plural, other {Os # essenciais estão completos}} |
| | `saved.essential.other` | Already counts as {label} | Já conta como {label} |
| | `saved.essential.another` | Add another essential | Adicionar outro essencial |
| | `saved.essential.next` | Next on the list: {label} | A seguir na lista: {label} |
| `dashboard` | `gap.essentials.title` (changed) | {count, plural, one {Add # missing essential} other {Add # missing essentials}} | {count, plural, one {Adicionar # essencial em falta} other {Adicionar # essenciais em falta}} |
| | `gap.essentials.names` | {items} and {count} more | {items} e mais {count} |
| | `bag.kit.addFromList` | Add from the kit list | Adicionar da lista do kit |
| `scan` | `noBarcode.essential` | An essential from your checklist | Um essencial da sua lista |
| | `noBarcode.essentialLeft` | {count, plural, one {# still to add: {items}} other {# still to add: {items}}} | {count, plural, one {Falta #: {items}} other {Faltam #: {items}}} |
| | `noBarcode.essentialDone` | {count, plural, other {All # done}} | {count, plural, other {Os # estão completos}} |
| `inventory` | `checklistCard.title` | Essentials checklist | Lista de essenciais |
| | `checklistCard.sub` | {count, plural, one {# still to add.} other {# still to add.}} The items below are the ones you have. | {count, plural, one {Falta #.} other {Faltam #.}} Os artigos abaixo são os que já tem. |
| | `checklistCard.add` | Add essentials | Adicionar essenciais |
| `kitReview` | `check.essentials.add` | Add missing essentials | Adicionar essenciais em falta |

`dashboard:gap.essentials.item` ("{label}: {have} of {needed}") is no longer used by
the row and is removed. Lists of labels use `formatList` as the bag view does.

## E 12. Accessibility

Follows §18.2. Specific to this design:

- **Status never by colour alone:** state text on every line, a tick on done lines,
  grey against tinted icon chips, and segments for per-person lines (decorative; the
  text carries the numbers).
- **Row = two controls:** the line is a link named "{label}, {state}"; the "more"
  button is named "More options for {label}". Neither is nested in the other.
- **Targets:** 44 px (iOS, PWA) and 48 dp (Android) for the line, the "more" button,
  "Link it", chips and the scope segments.
- **Headings:** the title is `h1`, each group an `h2`. The counts in the head are in
  a `role="status"` region so a change after linking is announced.
- **Search:** a labelled `type="search"` field; the result count is announced
  ("1 match"); the mark on the matched text is visual only.
- **Focus:** on opening the picker, the title. After coming back from an add or a
  link, the first line still to add. On the link sheet, the first candidate; on
  close, the line it was opened from. The Undo toast is announced and follows the
  toast timing rule.
- **Add flow:** the card and the chip are named in full ("Linked to the checklist
  line Usual medication. Change"). The live line on the quantity step is
  `aria-live="polite"`.
- **Desktop:** `listbox` and `option` roles with `aria-selected`; the right column
  is labelled by the selected line; shortcut keys are shown and can be turned off.
- **Text size:** labels wrap (two lines in pt-PT at the default size, artboard 89);
  nothing is truncated; the tile never shrinks.
- **Motion:** a line moving to "Have already" is not animated under
  `prefers-reduced-motion`.
- **Photos and drawings** are decorative (`alt=""`); the label is always in text.

## E 13. Offline

Everything here is local: the preset is bundled, statuses come from IndexedDB,
linking is one local write, search is in memory. No network call is added. The
offline indicator behaves as on the screen behind. The only network use nearby is
the existing Open Food Facts lookup when the user chooses "Scan its barcode", with
its existing offline path (§10.2).

## E 14. Tests to add

Unit (`domain/essentialsPicker.test.ts`, `addFlow.test.ts`, `routes.test.ts`):

- `lineState`: missing, partial, done; target lines; a placeholder stays missing.
- `pickerSections`: group order; missing before partial; done lines under "Have
  already"; empty groups dropped; `supplies` last; Portugal and custom presets.
- The counts equal `essentialsCounts` (home) and `bagKitStatus` (bag) on the sample
  household and the go-bag fixture (G Appendix B).
- `searchLines`: accents and case ("radio" finds "Rádio"); done lines included.
- `linkCandidates`: unlinked only; in stock in the scope; bag scope lists only what
  is in the bag; name matches first; water containers excluded.
- `nextLine`: next unmet line in picker order; wraps; skips target lines; null when
  none.
- `startQuantity`: `max(1, needed − have)`.
- `stepOrder` with `skipExpiry`: no `exp`; with a location: no `loc`; `chk` never
  for a `linkedProducts` line.
- `parseAddEntry`: `essential` and `location` together; `name`; unknown essential id.
- `essentialsPath` and the desktop dialog form round-trip.
- Presets schema: `group`, `expires`, `unit` present; every `group` has a label key.

Component (Testing Library):

- Picker: the three states of a line; the scope switch hidden without a bag;
  all done; the bag scope; search with and without a match.
- The suggestion sentence appears for exactly one name match and links on tap; Undo
  restores it.
- Link sheet: confirm writes `essentialId` only; the picker updates.
- Add flow from a line: card, chip, "Add essential"; expiry skipped for `torch`,
  asked for `medication`; quantity starts at what is needed.
- Saved: the checklist row; the three buttons; "Next on the list" absent on the last
  line; Done alone when the list is complete.
- Entry points: each of the five navigates to the right path; each is absent under
  its "shown when" condition.

End to end (Playwright, `?seed=sample` and `?seed=bag`, iOS and Material modes):

- Dashboard row → picker → Whistle → Continue → quantity → place → Saved → "Add
  another essential" → Whistle is under "Have already" and the count went up.
- "Next on the list" adds two lines without the picker.
- From the bag: "Add from the kit list" → a line → no place step → the kit count on
  the bag view went up, and the home count too for a bag that counts at home.
- Link: the "more" menu → link → line done → Undo → line missing.
- Search "candles" → "Add “candles” as a normal item" → name step shows "candles".
- Offline (`context.setOffline(true)`): the whole first scenario passes.
- Desktop: `?dialog=essentials`, arrows and Enter add a line; Esc closes.

Also: axe on the picker, the link sheet and the Saved screen in both themes; the
pseudo-locale and `?lang=de` overflow check at 360 px; screenshots of artboards 80,
85, 87 and 90 states; the i18n parity test covers the new keys.

## E 15. Not in this design

- Editing the checklist: adding, removing or renaming lines (E 16 Q8).
- A one-tap "I have this" tick without the flow (E 16 Q12).
- New drawings or photographs (E 16 Q10).
- Sync, sharing, accounts.
- Moving an item into a bag from the picker. The move sheet of G 5 already exists.

## E 16. Questions for the owner (answered)

Each has a recommendation; the canvas shows the recommended answer.

**Answered 27 Nov 2026:** the owner approved the design ("approve add essentials")
and took the recommended answer for all twelve: 1 yes; 2 yes, the button opens the
picker and creates no placeholders; 3 keep; 4 yes; 5 as drawn; 6 shown last, leading
to Scan; 7 keep; 8 a separate task later (not built here); 9 on, never automatic;
10 line icons for now; 11 no new unit; 12 no.

1. **Dashboard wording.** The row changes from "10 essentials missing" to "Add 10
   missing essentials". *Recommend: yes.* It matches "Add 17.5 L of water" above it
   and makes the row the action you asked for.
2. **"Start from the recommended checklist"** on the empty Dashboard creates 12
   empty items in the Inventory. With the picker, should that button open the picker
   instead? *Recommend: yes, open the picker and stop creating placeholders.*
   Placeholders that already exist keep working.
3. **"Next on the list"** on Saved, a second button beside "Add another essential".
   *Recommend: keep.* It is what makes five items in a row quick. Removing it leaves
   one clear button.
4. **No expiry question** for clothes, radio, torch, whistle, power bank, contacts,
   documents and cash. A date can still be added from the "No expiry" chip.
   *Recommend: yes.* Hygiene products and the extinguisher keep the question.
5. **Group names** (E 5.3). They are MyPrepstock's, not ANEPC's. *Recommend: as
   drawn.*
6. **Water and food in the picker.** They are on ANEPC's list and in the count, but
   they are filled by stocking up. *Recommend: show them last, leading to Scan.*
   Alternative: hide them here and count only the gear lines.
7. **Scope switch inside the picker** ("At home", "Go-bag"). *Recommend: keep.* One
   place for every list; hidden when there is no bag.
8. **Your own checklist lines.** No editor exists, so the design never points to
   one, and anything else goes in as a normal item. *Recommend: a separate task
   later, after this ships,* including what a custom line needs (name, quantity,
   per person or not).
9. **Suggesting a link by name** ("Rádio portátil looks like this"). *Recommend:
   on.* It only suggests; nothing is linked without a tap.
10. **Pictures.** Medication, hygiene, clothes, whistle, cash and extinguisher have
    no drawing; power bank and contacts borrow one. *Recommend: line icons for now,
    and decide on new drawings in the next illustration pass.*
11. **Units.** First-aid kit starts as "kit", medication as "box", the rest as
    "units". There is no "set" for clothes. *Recommend: no new unit now.*
12. **A one-tap "I have this".** It would skip name, quantity and place.
    *Recommend: no.* The flow is three taps and keeps the inventory honest.
