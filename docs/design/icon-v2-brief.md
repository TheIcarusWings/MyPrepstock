# Design brief: MyPrepstock app icon v2 (for Fable)

**Requested by the owner on 1 Dec 2026:** "I actually want to create a new icon for the mobile app
and we can use it in the Umbrel app too. Brief Fable and tell it it can use Grok to do it."

## Context

- MyPrepstock is an offline-first household emergency-supplies app: inventory, "covered for X
  days", expiry reminders, barcode scanning, go-bag. The tone is calm, trustworthy and practical,
  not military or survivalist. **No text in the icon** (10 languages).
- The current mark (`app/resources/README.md`) is one bay of a storage rack: two uprights, two
  shelves, three items on the upper shelf and two on the lower. Pine `#0F5C4D` with mint, white
  and amber items; tokens in `docs/design/canvas/kit.css`. The owner wants a new icon. Keeping the
  palette is fine unless Fable proposes something better; that's Fable's call, to show the owner.
- **Fable may use Grok (image generation)** for exploration and concepts. The deliverables must
  still be clean vector SVGs drawn on the shared 100 × 100 geometry: every platform file is
  generated from SVG sources (`npm run gen:icons` in `app/`).

## Style reference from the owner (1 Dec 2026)

The owner shared a sheet of outdoor-gear icons as **inspiration, "but with our colours"**. The
image is someone else's work: it isn't in the repo, and its drawings must not be copied or
traced. Ask the owner for the image itself if needed. What to take from it:

- **Hand-drawn monoline outline.** One strong ink colour, slightly uneven, friendly strokes,
  rounded joins.
- **Light, tonal fill.** A pale tint of the ink colour inside the shapes, plus fine hand-drawn
  grid or plaid lines across surfaces for texture.
- **Slightly isometric, three-dimensional objects.** In the sheet: a lighter, signpost, compass,
  coiled rope, axe, campfire, tent, carabiner, and a cheerful bearded face in a beanie. The tone
  is warm, outdoorsy and good-humoured, not military.
- **Each object alone on a soft rounded-square tile** in a very pale neutral.

**A second reference** (same day) is a 10 × 10 sheet of about 100 icons in the same style:
hobbies, food, sport, travel. Among them are objects close to our world: a picnic basket with
bottles, a bucket with cleaning supplies, a wooden barrel, a tent, a campfire, and a van with
luggage on the roof. What it adds:

- **The style holds across a large set.** The same stroke weight, the same pale fill and grid
  texture, and the same three-quarter view, whether the subject is an object, a person or a
  scene. So the icon could be the first piece of a family: category icons (water, food,
  medicine, light and power, pets) and empty-state illustrations later.
- **Small sparkles and motion marks** used sparingly to add life.
- **People shown as simple, friendly line figures**, never realistic.

How to apply it to MyPrepstock:

- **Our colours.** Pine `#0F5C4D` as the ink, with a pale pine or mint tint for fills. Amber
  and white only as small accents if they help. Use the tokens in `docs/design/canvas/kit.css`.
- **The subject is ours.** Household supplies and readiness, for example a stocked shelf, a
  water jug and cans, a go-bag, or a pantry crate. Explore 2 or 3.
- **Small sizes.** The fine grid texture disappears or turns to noise below about 64 px. Keep a
  bold silhouette that reads at 16 to 29 px. Use the texture only where it survives, or drop it
  in the small, monochrome and notification variants.
- **The same style could carry into in-app illustrations later.** Mention it to the owner, but
  it is not part of this brief.

## Deliverables

Replace the files in `app/resources/`. Keep the same names and roles, all on one geometry:

| File | Role |
|---|---|
| `icon.svg` | iOS 1024, full bleed, no transparency; apple-touch-icon; store listing icons |
| `icon-dark.svg`, `icon-tinted.svg` | iOS 18+ dark and tinted appearances |
| `icon-foreground.svg` | Android adaptive foreground: the mark on transparency inside the 66 dp safe circle; background is `ic_launcher_background`. Must pass `npm run check:icons` (Zapstore) |
| `icon-monochrome.svg` | Android 13+ themed icon |
| `notification.svg` | Android status-bar icon, white on transparency, legible at 24 dp |
| `icon-tile.svg`, `icon-maskable.svg` | PWA 192, 512 and maskable 512 (safe zone) |
| `mark.svg`, `mark-dark.svg` | The mark alone: splash screens and the website |
| `selfhost/assets/icon.svg` (new) | Square, full bleed, **40 KiB or less** (StartOS limit) |
| `selfhost/assets/icon-512.png` (new) | Umbrel community store icon and the logo for the Umbrel App Store PR (Umbrel's team makes its own gallery art) |

The icon must read at 16 to 29 px (settings lists, the Umbrel dock), and next to other
self-hosted app icons on a dark Umbrel wallpaper.

## Process

1. Show 2 or 3 directions on the design canvas; the owner picks one; then finalise.
2. After approval: `npm run gen:icons`, `npm run check:icons`, refresh the review sheet, record the
   change in `docs/design`, and regenerate the store screenshots that show the icon
   (`npm run store:screenshots`).
3. The `selfhost` branch only needs the two `selfhost/assets/` files. Until they land, it uses a
   copy of the current `icon.svg`.

## Constraints

- GPL-3.0-only, with an SPDX header in the SVGs as in the existing files.
- No third-party assets under other licences.
- No model identifiers in commits or PRs.
