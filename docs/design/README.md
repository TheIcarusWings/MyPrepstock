# MyPrepstock design (approved v1)

Approved by the product owner on 24 Nov 2026.

- **Live canvas (source of truth for visuals):**
  https://claude.ai/artifact/Uu8PcFz7djYTs8wFDxzErQ (private to the owner
  unless shared). Open it to see every screen, the design notes and the
  clickable add-flow prototype (press Play on `Add-Flow-Prototype`).
- **`canvas/`:** a snapshot of the canvas source: one `.dc.html` file per
  artboard, the shared stylesheets `kit.css` (tokens, light and dark themes,
  iOS components) and `android.css` (Material 3 layer), and `canvas.json`
  (layout plus every design note). The `.dc.html` files need the canvas
  runtime (`support.js`) to render; read them as markup and tokens.
- **`mobbin-research.md`:** the reference research that shaped the revision.

## Decisions recorded with the approval

**Visual system "Quiet Ledger":**
- **Type:** the system font stack, with tabular numerals for quantities.
- **Colour:** one pine accent on a cool neutral ground.
- **Shape and spacing:** radii 12/10, 16 px gutters, 44 px (iOS) and 48 px (Android) touch targets.
- **Status ladder:** expiry statuses differ by lightness, icon and label, not by hue alone.

**Themes:** light and dark. The app's Appearance setting offers System (the default), Light and Dark. The canvas shows dark by default, and each artboard has a `theme` tweak. The print sheet is light only.

**Navigation:**
- iOS tab bar: Dashboard / Inventory / Scan (centre) / Expiring / Settings.
- Android: Material 3 navigation bar plus a Scan floating action button.

**Readiness:**
- **Water:** litres a day = people × L/person/day (default 3 L, from Portuguese civil-protection guidance) + per-pet litres.
- **Food:** kcal a day (defaults: adult 2,000, child 1,400) + per-pet food.
- **Overall cover:** the lower of water and food days, rounded down to one decimal, with the limiting factor named.
- **Missing data:** items without kcal or volume are listed as "not counted".

**Add flow:** progressive disclosure, one question per step, auto-advance on single-tap answers. The prototype is the source of truth for the logic:
- **Known product:** confirm → expiry → quantity → saved. Location is taken from the product's usual place and can be edited from the summary.
- **Unknown or no barcode:** name → category → expiry → quantity → location → saved.
- **Self-filled water:** container name and size → fill date (rotation after 6 months by default) → number of containers → location → saved.
- **Expiry:** month/year by default, meaning the last day of that month. "Exact date" offers day precision, and "No expiry" is available.
- **Batch merge:** same product, same expiry date and same location adds to the existing batch. Anything else creates a new batch.
- **Location change on a known product:** asks once, "Make X the usual place?"
- **Unknown products:** default unit is "units".

**Notifications:** permission is asked after the first dated item is saved, not during onboarding. Alerts at 90/30/7 days, plus a kit review every 6 months.

**Monetisation:** none beyond tips.
- iOS: In-App Purchase tip jar (three tiers).
- Android and web: external donation link.
- No "coming soon" placeholder features.

**Privacy copy:** "Your inventory stays on this device. Only barcode numbers are sent to Open Food Facts to look up product names", with a switch to turn lookup off.

## Open items carried into the build

- **Portugal preset:** verify the 3 L/person/day figure and the 8-item essentials checklist against official ANEPC guidance, and replace the placeholder source link.
- **Placeholders to fill:** the Android donation link, the tip prices and the product brand placeholder.
- **Fonts:** must be bundled in the app (the canvas loads Inter from Google Fonts; the app must work offline).
