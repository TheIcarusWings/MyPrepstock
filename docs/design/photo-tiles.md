# Photo tiles (pending approval)

Status: approved by the owner on 26 Nov 2026 (decisions at the end) and built, except the go-bag card and its empty state, which come with the go-bag feature and use the `goBag` photograph added here.

Owner decision, 26 Nov 2026: "let's use the photos in bigger tiles when they make
sense. check if we need any new photos."

The principle agreed with it:

- Small row icons (about 40 px) and **all action buttons stay line icons**.
- Photographs appear as **tiles of 56 to 96 px** where they help someone recognise
  what they are looking at, plus the hero moments that already have them
  (`docs/architecture.md` §13.6).

Canvas: row **"Photo tiles (pending approval)"**, artboards 65 to 71, on
<https://claude.ai/artifact/Uu8PcFz7djYTs8wFDxzErQ>. Each phone artboard has a
`photos` tweak (after / before) and the usual `theme` tweak.

This changes §13.6, which today says photographs are for hero moments only. When
the owner approves, §13.2, §13.3 and §13.6 are updated in the same pull request as
the code.

## 1. Audit

Checked against the canvas and against the running app (iOS mode, sample
household, dark and light).

| Spot | Decision | Why |
|---|---|---|
| Dashboard, Water and Food cards (At home and Go-bag) | **Use**, 56 px | Two cards, read every day. The amount moves beside the tile, so the card is no taller than today. |
| Inventory, category group headers (grouped view) | **Use**, 56 px | The header is where a category is named. A tile makes the long list easy to scan; +38 px per group, rows untouched. |
| Item detail header, no product photo | **Use**, 72 px | The screen has no picture today. The category tile confirms "this is water" before any number is read. |
| Go-bag card on the Dashboard | **Use**, 72 px | Replaces a 48 px icon in a card with room to spare. Needs the go-bag photo (§3). |
| Go-bag empty state | **Use**, 160 px (existing `empty` size) | Already a hero moment by the §13.6 rule; it only lacked a bag photo. |
| Add flow, Product found sheet | **Use**, 72 px | The slot exists and already has this size; only the picture changes. |
| Desktop detail pane header | **Use**, 96 px | The pane is 400 px wide and has room. The table beside it stays text only. |
| Add flow, Saved | Keep | Already a 72 px photo tile. |
| Expiring, Inventory and Dashboard empty states, Welcome, Kit review header | Keep | Already photographs. |
| Kit review section headers | **Don't use** | Sections are tasks ("Check dates"), not objects. No photo matches them, and the header card already has one. |
| Bag setup / edit | **Don't use** | A form. A picture would push the fields down and add nothing. |
| Settings › Locations and go-bags, bag rows | **Don't use** | Rows. |
| Onboarding, Household and Preferences | **Don't use** | Forms. Welcome already carries the hero photo. |
| Add flow, category picker | **Don't use** | 56 px option rows: a dense list of tap targets. Line icons stay. |
| Dashboard rows (Dog food, "To reach 7 days", Expiring soon) | **Don't use** | Rows at 30 to 40 px. |
| Essentials and kit checklist rows | **Don't use** | Rows at 40 px: a photograph turns muddy. |
| Inventory rows, Expiring rows, desktop table rows | **Don't use** | Dense lists. Text and the status badge carry them. |
| Category chips, tab bar, sidebar, ⓘ and ✎ buttons, every other button | **Don't use** | Controls are line icons, always. |

## 2. Tiles

### Sizes

| Size | Edge | Where | Phone (< 768 px) | Desktop web (≥ 768 px) |
|---|---|---|---|---|
| `tileS` (new) | 56 px | Coverage cards, Inventory group headers | 56 | 56 |
| `tile` | 72 px | Item detail header, Go-bag card, Product found, Saved, Kit review header | 72 | 72 |
| `tileL` (new) | 96 px | Detail pane header | not used | 96 |
| `row` | 40 px | every row | drawing or line icon, never a photo | same |

iOS and Android use the same sizes. The edge is fixed in px and does not grow with
the text size setting; the text beside it wraps instead.

Every photograph already has a 320 px file. That one file covers all three tile
sizes at 3x (96 × 3 = 288), so **no existing photograph needs a new size**.

### `ImageSlot` usage

`ImageSlot` (`app/src/ui/illustrations/ImageSlot.tsx`) keeps its rule: the
photograph is the default at `hero` and `empty`, **opt-in at tile sizes**, and
never at `row`.

- Add `tileS` and `tileL` to `ImageSlotSize`, `BOX` and `PHOTO_EDGE`
  (56 and 96 px; fallback icon 26 and 44 px). `slotPhoto()` treats all three tile
  sizes alike: a photograph only when `photo` is `true` or a `PhotoId`.
- `sizes` on the `<img>` is the tile edge; `loading="lazy"` for every tile size.
- The panel is the existing `.mp-slot--photo` CSS. No new styles for the image.

| Spot | Call |
|---|---|
| Coverage card, Water | `<ImageSlot id="bottledWater" size="tileS" photo decorative />` |
| Coverage card, Food | `<ImageSlot id="cans" size="tileS" photo decorative />` |
| Inventory group header | `<ImageSlot id={category.illustrationId} size="tileS" photo decorative />` |
| Item detail header | `<ImageSlot id={productIllustration(product, category)} size="tile" photo decorative />` |
| Desktop detail pane | the same with `size="tileL"` |
| Go-bag card | `<ImageSlot id="goBag" size="tile" photo="goBag" decorative />` |
| Go-bag empty state | `<ImageSlot id="goBag" size="empty" photo="goBag" decorative />` |
| Product found sheet | add `photo` to the existing slot in `pages/add/sheets.tsx` |

`goBag` needs the explicit `photo="goBag"` because the registry maps the `goBag`
illustration to the `welcome` scene for the Welcome hero.

### Layout rules

- **Coverage card.** Head row: tile, then name (17 px, semibold) over the amount
  (13 px), then the days at the right. The meter and the formula line follow. The
  "short" amount shares the formula line.
- **Inventory group header.** Tile, then the category name in sentence case
  (17 px, semibold, still an `h2`) over the totals (13 px). 16 px above, 8 px below.
  Shown only when the list is grouped by category. Hidden while searching, when
  sorted by date, and when one category chip is selected (the chip already says
  it). The header is not sticky.
- **Item detail header.** Tile at the left, centred on the name and the category
  line. The name wraps beside the tile; the tile never shrinks.
- **Go-bag card.** Tile, then the bag's name over "Kept in … · for …".
- **Detail pane.** Tile, then name over category. The category line leaves the
  pane's top bar.

### Fallback when there is no photograph

`slotPhoto()` returns `null` and `ImageSlot` renders the flat SVG drawing at the
same outer size, as it does today. The drawing has its own rounded pine-tint
panel, so the tile keeps its shape and nothing shifts. If the drawing is missing
too, the fallback icon tile applies (§13.2 rule 2).

Today that is `toolbox` (Tools & other and every custom category), plus `radio`,
`batteries` and `waterFilter`, which only appear in rows. Until a go-bag photo
ships, the Go-bag card keeps its line icon: the `welcome` scene must not stand in,
it is too busy at 72 px.

### Alt text

- Every tile is **decorative**: `alt=""` and `aria-hidden`. The name is always in
  text next to it, so reading the picture aloud would say it twice.
- A tile is never the only label of anything and never a tap target on its own.
  Where the whole card or row is a link, the tile sits inside that link.
- The Welcome hero stays the one photograph with alt text (`photoWelcome`).
- New photographs still get an `illustrations` key in `en` and `pt-PT` together,
  for the day one is used without a text label.

## 3. New photos

No image was generated for this proposal. The owner decides whether any is.

Style brief for any new image, matching the set (`docs/site/assets.md`,
`docs/site/gear-originals/SOURCES.md`): one object, clean studio product
photograph, three-quarter view, soft diffused daylight, gentle contact shadow,
seamless very light cool-grey background. Palette: pine green `#0F5C4D`, cool
neutrals, a little warm amber and cream. Well-kept everyday gear, not tactical.
No brand logos, no labels, no readable text, no people. Square, 1024 × 1024. Then
cut out by `app/scripts/gen-photos.py` (rembg) into a transparent square WebP with
the baked contact shadow, and recorded in `photo-assets/NOTICE.txt`.

| Photo id | Subject and framing | Source | Sizes | Est. size | Needed for |
|---|---|---|---|---|---|
| `goBag` | The packed pine-green backpack alone, upright, three-quarter view, filling about 85 % of the square | **Exists.** `docs/site/gear-originals/go-bag.png`; the site already ships a cut-out, `site/public/img/gear/go-bag.webp`. Needs only a `gen-photos.py` entry. | 320 | about 10 KB (measured from the site cut-out) | Go-bag card, Go-bag empty state. **Required.** |
| `toolbox` | A closed pine-green toolbox with a cream handle and two metal latches, lid shut, three-quarter view from slightly above | **None.** No original, nothing on the site. Needs a new image. | 320 | about 8 to 12 KB | Tools & other and custom categories: Inventory header, Item detail, Product found, Saved. **Recommended**; the drawing covers it until then. |
| `radio` | The crank radio | **Exists.** `docs/site/gear-originals/radio.png`, site cut-out `radio.webp`. | 320 | about 13 KB | Nothing in this proposal: `radio` appears only in checklist rows. Optional. |
| `batteries` | Four AA cells in a cream holder | None | 320 | about 8 KB | Nothing: rows only. Not needed. |
| `waterFilter` | A hand-pump water filter | None | 320 | about 10 KB | Nothing: rows only. Not needed. |
| Car kit | | | | | Not needed. Bags are named by the user; one bag photo serves every bag. |

`goBag-480` (about 20 KB) would sharpen the 160 px empty state on 3x phones. It is
left out: the 320 px file is enough at 2x and the budget is better kept.

## 4. Budget

Measured on `main` on 26 Nov 2026 (`npm run build`, `check-budget.mjs`,
`npm run check:illustrations`).

| | Now | With `goBag` + `toolbox` | With all five | Budget |
|---|---|---|---|---|
| Photographs, total | 231.7 KB (15 files) | about 252 KB (17 files) | about 283 KB (20 files) | 300 KB |
| Largest photograph | 51.4 KB (`water-480`) | unchanged | unchanged | 60 KB |
| PWA precache | 4271.1 KB | about 4293 KB | about 4324 KB | 4608 KB |
| Initial JS (gzip) | 326.1 KB | under +1 KB | under +1 KB | 350 KB |

Using existing photographs in more places costs nothing: the files are already
bundled and precached. Only new photographs add weight, about 20 KB for the two
proposed. No budget needs raising. All five would leave about 17 KB of the
photograph budget, so the recommendation is the two.

Performance: tiles are `loading="lazy"` with reserved boxes, so nothing shifts.
The Inventory list shows at most one tile per category (7 by default). With
virtual scroll (above 100 rows) the header height becomes 80 px instead of 42 px
and must be given to the virtualiser as a fixed size.

## 5. Tests to add

- **Unit, `ImageSlot.test.tsx`:** `tileS` and `tileL` render 56 and 96 px boxes
  with `width`, `height` and `sizes` set; a photograph only with `photo`; `row`
  never shows one; an id without a photograph falls back to the drawing at the
  same size; decorative tiles have `alt=""` and `aria-hidden`.
- **Unit, registry:** `goBag` is a `PhotoId` with a 320 px file; every `PhotoId`
  has an alt key in `en` and `pt-PT`.
- **E2E, `photos.spec.ts`:** each spot shows `img[data-photo]` with the expected
  id (coverage cards, Inventory headers, Item detail, Go-bag card, Product
  found); the Tools & other header shows the drawing; all of it offline with no
  network request; Inventory rows, checklist rows and buttons contain no
  `img[data-photo]`.
- **E2E, `inventory.spec.ts`:** header tiles disappear while searching and when
  sorted by date; the header is still an `h2`.
- **E2E, `overflow.spec.ts` and `large-text.spec.ts`:** the four layouts at the
  largest text size and in German and Portuguese (long category names wrap beside
  the tile; the tile keeps its size; no horizontal scroll).
- **E2E, `performance.spec.ts`:** the 500-row Inventory still scrolls at 60 fps
  with header tiles.
- **Scripts:** `check-illustrations.mjs` passes with the new files;
  `screenshots-photos.mjs` adds the new spots and photographs to the contact
  sheet; `licenses.mjs` and `NOTICE.txt` list each new file.

## 6. Questions for the owner

1. **Spots.** Do you approve all six new spots? The one to look at hardest is the
   Inventory group header: it adds 38 px per category.
2. **Go-bag photo.** May we cut the go-bag out of the existing original
   (`go-bag.png`, already used on the site)? No new image is generated; about 10 KB.
3. **Toolbox photo.** Tools & other and every custom category have no photograph.
   Do you want a new one generated with the same tool and prompt template as the
   set (you run or approve the generation, and confirm the terms as before), or
   should these categories keep the flat drawing?
4. **Radio.** The radio original exists but nothing in this proposal shows it
   above 40 px. Leave it out?
5. **Food picture.** The Food card and header use the single tin (`cans`). Would
   you rather see the two food buckets (`riceBucket`)?
6. **One bag photo.** Every bag (Go-bag, Car kit, a personal bag) shows the same
   backpack. Is that fine, or do you want a separate car-kit picture later?
7. **Architecture.** Approving this replaces "hero moments only" in §13.6 with
   the tile rule above. Agreed?

## Owner decisions (26 Nov 2026)

All recommendations are accepted:

1. **Spots:** the six spots are approved, including the Inventory group headers.
2. **goBag photo:** cut from the existing original (`docs/site/gear-originals/go-bag.png`).
   No new image is generated.
3. **Toolbox:** keep the drawing for now. No new image.
4. **Radio photo:** left out.
5. **Food tile:** the tin photo.
6. **Bags:** one go-bag photo for every bag, car kits included.
7. **§13.6 rule:** "hero moments only" is replaced by "photos as tiles where they aid
   recognition; never in rows, chips or buttons".
