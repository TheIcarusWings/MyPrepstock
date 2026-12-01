# Design brief: MyPrepstock app icon v2

**Requested by the owner on 1 Dec 2026:** "I actually want to create a new icon for the mobile app and we can use it in the Umbrel app too. Brief Fable and tell it it can use Grok to do it."

## Context
- MyPrepstock is an offline-first household emergency-supplies app: inventory, "covered for X days", expiry reminders, barcode scanning, go-bag. Calm, trustworthy and practical, not military or survivalist. **No text in the icon** (10 languages).
- The current mark (app/resources/README.md) is one bay of a storage rack: two uprights, two shelves, three items on the upper shelf and two on the lower. Pine #0F5C4D with mint, white and amber items; tokens in docs/design/canvas/kit.css. The owner wants a new icon. Keeping the palette is fine unless you propose something better; that's your call, to show the owner.
- **You may use Grok (image generation)** for exploration and concepts. The deliverables must still be clean vector SVGs on the shared 100 × 100 geometry: every platform file is generated from SVG sources (`npm run gen:icons` in app/).

## Style reference from the owner
First sheet: outdoor-gear icons, **inspiration "but with our colours"**:
- Hand-drawn monoline outline: one strong ink colour, slightly uneven, friendly strokes, rounded joins.
- Light, tonal fill: a pale tint of the ink inside the shapes, plus fine hand-drawn grid or plaid lines across surfaces for texture.
- Slightly isometric, three-dimensional objects (lighter, signpost, compass, rope, axe, campfire, tent, carabiner, a cheerful bearded face in a beanie). Warm, outdoorsy, good-humoured, not military.
- Each object alone on a soft rounded-square tile in a very pale neutral.

Second sheet: about 100 icons in the same style (hobbies, food, sport, travel; among them a picnic basket with bottles, a bucket of cleaning supplies, a barrel, a tent, a campfire, a van with luggage):
- The style holds across a large set: same stroke, fill, grid texture and three-quarter view for objects, people and scenes. So the icon could be the first piece of a family: category icons (water, food, medicine, light and power, pets) and empty-state illustrations later.
- Small sparkles and motion marks, used sparingly.
- People as simple, friendly line figures, never realistic.

How to apply it:
- **Our colours:** pine #0F5C4D as the ink, a pale pine or mint tint for fills; amber and white only as small accents. Tokens in docs/design/canvas/kit.css.
- **Our subject:** household supplies and readiness, e.g. a stocked shelf, a water jug and cans, a go-bag, a pantry crate. Explore 2 or 3.
- **Small sizes:** the grid texture turns to noise below about 64 px. Keep a bold silhouette that reads at 16 to 29 px; use texture only where it survives, drop it in the small, monochrome and notification variants.
- The style could carry into in-app illustrations later: mention it to the owner, but it is not part of this brief.

## Deliverables
Replace the files in app/resources/, same names and roles, one geometry:
- icon.svg: iOS 1024, full bleed, no transparency; apple-touch-icon; store listing icons
- icon-dark.svg, icon-tinted.svg: iOS 18+ dark and tinted appearances
- icon-foreground.svg: Android adaptive foreground, mark on transparency inside the 66 dp safe circle; background is ic_launcher_background. Must pass `npm run check:icons` (Zapstore)
- icon-monochrome.svg: Android 13+ themed icon
- notification.svg: Android status-bar icon, white on transparency, legible at 24 dp
- icon-tile.svg, icon-maskable.svg: PWA 192, 512 and maskable 512 (safe zone)
- mark.svg, mark-dark.svg: the mark alone, for splash screens and the website
- selfhost/assets/icon.svg (new): square, full bleed, **40 KiB or less** (StartOS limit)
- selfhost/assets/icon-512.png (new): Umbrel community store icon and the logo for the Umbrel App Store PR

It must read at 16 to 29 px (settings lists, Umbrel dock) and next to other self-hosted app icons on a dark Umbrel wallpaper.

## Process
1. Show 2 or 3 directions to the owner (design canvas / artifacts); the owner picks one; then finalise.
2. After approval: `npm run gen:icons`, `npm run check:icons`, refresh the review sheet, record the change in docs/design, regenerate store screenshots that show the icon (`npm run store:screenshots`).
3. The self-hosted packages (branch `selfhost`) only need the two selfhost/assets/ files; until they land they use a copy of the current icon.svg.

## Constraints
- GPL-3.0-only, with an SPDX header in the SVGs as in the existing files.
- No third-party assets under other licences.
- No model identifiers in commits or PRs.
