<!-- SPDX-License-Identifier: GPL-3.0-only -->
# MyPrepstock: desktop web layout (design spec)

Status: **approved by the owner on 26 Nov 2026** and built on the `desktop-web` branch (decisions in §14). Request: "the app is basically only mobile optimized. If a user is accessing it via web desktop it should be well optimized."

- **Visuals:** the "Desktop web" row of the canvas, https://claude.ai/artifact/Uu8PcFz7djYTs8wFDxzErQ (artboards 37 to 46; shared styles in `desktop.css`). The canvas is the source of truth for looks; this document is the source of truth for behaviour.
- **What users get today:** `docs/design/desktop/before/` (production build, 1440×900, 1280×800, 1024×768, scale 2). The phone layout is stretched to the full width: full-width cards and a 1,950 px wide button, the bottom navigation bar, a floating Scan button, a full-screen add flow with one field across the whole screen, and item detail as a full-screen push.
- **Binding context:** `docs/architecture.md` (section numbers below refer to it) and `CLAUDE.md`. This spec adds to §11.5 (routes), §17 (tests) and §18 (budgets); it changes no domain rule, no data and no string that exists today.

Contents: 1 Scope · 2 Breakpoints · 3 Shell and navigation · 4 Screens · 5 Routing · 6 Keyboard · 7 Focus and accessibility · 8 Pointer states · 9 Languages · 10 Native builds · 11 Tests · 12 Budget · 13 Build order · 14 Open questions

---

## 1. Scope

1. **In scope:** the PWA at app.myprepstock.com in a viewport of 768 px or wider (§2 gives the exact condition).
2. **Unchanged:** every viewport under 768 px, and the Capacitor iOS and Android apps at any size (§10). A change that alters a phone screenshot is a bug.
3. **Same design system:** tokens (`ui/theme/tokens.css`), type, status ladder, light and dark, illustrations and photos. Desktop adds layout and three interaction states (hover, selection, focus ring). It adds no colour.
4. **Mode:** Ionic's `ios`/`md` mode keeps being chosen as today (`main.tsx`: `ios` on iPhone and iPad, `md` elsewhere), so a desktop browser runs the Material components. The desktop layout is mode-independent: it replaces the navigation and the page arrangement, not the controls.
5. **Not in scope:** Print (the A4 sheet stays as it is), sync, accounts, any new feature. Desktop gets no screen the phone lacks, except the shortcuts dialog and one grouped settings section (§4.5).

## 2. Breakpoints

One hook, `useLayout(): 'compact' | 'medium' | 'expanded' | 'wide'` (`ui/hooks/useLayout.ts`), built on `matchMedia` listeners (no resize polling). The same conditions exist as CSS custom media in `ui/theme/layout.css`. Components read the hook for structure and CSS for sizing; neither reads `window.innerWidth`.

| Layout | Condition | Navigation | Master–detail | Content |
|---|---|---|---|---|
| `compact` | width < 768, **or** height < 500, **or** a native build | today's tab bar / navigation bar | no (pushes) | today's layout, untouched |
| `medium` | 768–1023 | rail, 72 px | no (pushes) | one column, max 720 px, centred |
| `expanded` | 1024–1279 | rail, 72 px | yes | grids of 2; pane 372 px |
| `wide` | ≥ 1280 | sidebar, 248 px | yes | grids of 12 columns; pane 400 px |

Rules:

1. The height condition keeps a phone in landscape (for example 932×430) on the phone layout.
2. Maximum content widths, all centred in the area right of the navigation: dashboard grid 1240 px; tables 1680 px including the pane; forms and settings detail 640 px; onboarding column 560 px; Welcome pair 1080 px. At 2560 px the sidebar stays at the left edge and the content centres in the rest.
3. Page gutter 32 px (`wide`), 20 px (`expanded`, `medium`). Card gap 20 px.
4. **No horizontal scrolling of the page at any width from 768 to 2560.** Tables do not scroll sideways either: columns drop instead (§4.2).
5. Crossing a breakpoint while the app is open must keep the URL, the scroll position of the main list and any open dialog. Crossing 1024 may remount the Inventory and Expiring pages (§5.2); their state comes back from the URL.

## 3. Shell and navigation

Artboards 37 (sidebar) and 44 (rail).

1. **Structure.** In `AppShell`, when the build is web, `TabsLayout` is wrapped in `IonSplitPane` with `when` set to the non-compact media query and `contentId="mp-main"`. Its side pane is an `IonMenu` (`menuId="mp-nav"`, `contentId="mp-main"`, `swipeGesture={false}`, `disabled` while compact) containing the new `SideNav` component; `IonTabs` gets `id="mp-main"`. Width through the split pane's CSS variables: `--side-min-width` = `--side-max-width` = `--side-width` = 72 px or 248 px. The split pane is always mounted on web so that resizing never remounts the router outlet.
2. **The tab bar stays mounted** (Ionic's tab routing depends on it) and is hidden with `display: none` when not compact, as is the Android-style Scan floating button. `SideNav` navigates with the same `href`s, so per-tab navigation stacks keep working.
3. **Sidebar contents, top to bottom:** brand (mark and "MyPrepstock"); the primary action "Scan or add item" (opens the add dialog, §4.6); Dashboard, Inventory, Expiring (with the same due badge as the tab), Settings; a spacer; the offline line (only while offline, same wording as `OfflineIndicator`); "Keyboard shortcuts". Scan is not a destination on desktop: it is the primary action.
4. **Rail:** the same items as icons with the full label under each (11 px, wraps to two lines; not the short tab labels unless the full one exceeds two lines), the primary action as a 48 px icon button with a tooltip, shortcuts as an icon. No brand name, only the mark.
5. **Semantics:** `<nav aria-label={t('nav.main.a11y')}>`; links, not buttons; `aria-current="page"` on the active section; the badge keeps its screen-reader text (`nav.expiringBadge`).
6. **Page headers.** Not compact: each tab root shows a plain header inside the content (title 28/34 bold, the existing subline, actions on the right) instead of `IonHeader`/`IonToolbar`. The "+" toolbar button is not shown (the sidebar action replaces it).

## 4. Screens

### 4.1 Dashboard (artboards 37, 38, 45)

CSS grid, 12 columns, gap 20, max 1240. Each block is the existing `DashboardView` section, rearranged; the sections become children of one grid and receive their column spans from CSS only.

| Block | `wide` | `expanded` | `medium` |
|---|---|---|---|
| Readiness | span 5 | span 6 | 12 |
| Coverage (water and food side by side, pets below) | span 7 | span 6, water and food stacked | 12 |
| To reach N days | span 4 | span 6 | 12 |
| Expiring soon | span 4 | span 6 | 12 |
| Essentials checklist (all rows, tick or "0 of 1") | span 4 | span 12, two columns of rows | 12 |
| Reminders (in-app reminders, PWA only, when present) | span 12, above the bottom row | same | 12 |

1. The two "Scan item" / "Add manually" buttons under the readiness card are not shown (sidebar action).
2. **Go-bag slot.** The header's right side reserves a slot for the pending "At home | Go-bag" switch (canvas row "Home and go-bag", not approved). Build the header with a named slot (`headerEnd`) and leave it empty. If the row is approved the switch renders there as a segmented control; nothing else on the page moves.
3. Empty state: readiness card spans 7 with the empty-state photo in its right 280 px (`ImageSlot`, `size="empty"`, cropped to fill); a "Your targets" card spans 5; checklist spans 7 in two columns; a short "ways to start" card spans 5 with an "Import a backup file" link to `/tabs/settings/data`.

### 4.2 Inventory (artboards 39, 44)

1. **Table instead of grouped cards** when master–detail is on. Semantics: a real `<table>` (or `role="table"` on a grid) with `<th scope="col">`; sortable headers are `<button>`s inside the `<th>` and the `<th>` carries `aria-sort`. Clicking a header sorts ascending, clicking again reverses. Default: Earliest expiry, ascending (most urgent first). Sort is the existing `inventory.sort.*` set plus Quantity and Location; it replaces the "Sort" part of the filter sheet on desktop.
2. **Columns** (priority order; a column is dropped, never squeezed below its minimum):

   | Column | Min width | Shown |
   |---|---|---|
   | Item (name; "To complete" tag under it) | 24ch | always |
   | Earliest expiry (`ExpiryBadge`) | 168 px | always |
   | Quantity (right-aligned, tabular) | 76 px | always |
   | Location ("2 places" when batches differ) | 100 px | `wide`; under the name otherwise |
   | Category | 96 px | `wide` with the pane closed; under the name otherwise |

3. Rows are 48 px minimum and grow with wrapped names. Above 100 rows keep the existing virtual scrolling (§18.1).
4. **Toolbar:** search field (max 420 px, `/` focuses it, shows the key cap), Filter button, category chips (wrap to a second line; in `expanded` the overflow goes into a "More" menu). The filter opens as an `IonPopover` anchored to the button, with Location, "To complete only" and "Checklist items only".
5. **Detail pane:** `ItemDetail` (the body of `ItemPage`, already a separate component) rendered in an `<aside aria-label>` of 400 px (`wide`) or 372 px (`expanded`), with its own scroll. Header: category line, Edit, Close. It contains the stat tiles, Use card, batches, details, notes and history in the phone order.
6. With no selection the table uses the full width and no pane is shown (no empty placeholder pane).
7. `medium` and `compact`: today's grouped list and pushed detail page.

### 4.3 Expiring (artboard 40)

1. Left: the existing sections (Expired, within 7, 30, 90 days, or "oldest first") as one table with section header rows. Columns: badge, item (name over quantity and location), date. The order control and the Reminders link sit in the header.
2. **Row actions without swipe:** on hover or keyboard focus of a row, the date cell is replaced by "Used", the second action ("Replaced" or "Refilled") and a "More" button (`IonPopover`: Donate, Remind me in 7 days). They are real buttons in the row's tab order and are always present for assistive technology (visually hidden until hover or focus-within, never `display: none`). The swipe and long-press code path stays for touch.
3. Right: a pane for the selected batch: badge, item name, "This batch" (quantity, location, date), the four actions as buttons, one sentence stating the effect on cover (computed with the existing `domain/` functions), the item's other batches, and "Open in Inventory".
4. The swipe hint text (`expiring.hint`) is replaced on desktop by a pointer-and-keys hint (new string).

### 4.4 Item detail deep links

`/tabs/inventory/:productId` renders the Inventory table with the pane open in `expanded` and `wide`, and today's full page otherwise. Same URL, two presentations.

### 4.5 Settings (artboard 41)

1. Two panes: the grouped section list (360 px in `wide`, 300 px in `expanded`) and the selected section (form column max 640 px). `medium` and `compact`: today's list and pushed pages.
2. Sections map to the existing routes (`household`, `targets`, `categories`, `locations`, `reminders`, `data`, `print`, `about`). The rows that are inline on the phone's Settings root (language, country preset, units, appearance, barcode-lookup switch, support) appear on desktop under two new, desktop-only detail routes: `/tabs/settings/general` and `/tabs/settings/privacy`. They render the same row components; no setting is duplicated or added, except the shortcuts switch (§6.4).
3. `/tabs/settings` with master–detail on redirects (replace) to `/tabs/settings/household`.
4. "Print inventory sheet" opens the existing print page in the right pane, unchanged.

### 4.6 Add flow and scan (artboard 42)

1. **Presentation:** an `IonModal` without `breakpoints` (Ionic then centres it as a dialog), width 560 px for the question steps and 920 px for the first step, max height `min(720px, 100vh - 64px)`, `backdropDismiss` only while nothing has been entered. On compact the flow stays the full page it is today.
2. **First step on desktop = "barcode or camera"** (replaces the Scan tab; a new `DesktopScanStep` that reuses `ManualEntryForm` and the scanner service):
   - **Left, primary:** one text field, focused when the dialog opens, `inputmode="numeric"`, accepts paste (strip spaces and hyphens) and Enter. Validation and the "Use it anyway" path are those of `scan.manual.*`. A USB or Bluetooth barcode scanner needs no code: it types the digits and sends Enter.
   - Below it: "Add by name, without a barcode" and "A water container you fill yourself" (the two `scan.noBarcode.*` choices).
   - **Right, optional:** the webcam. **Off by default**; "Turn camera on" starts `getUserMedia` and the existing zxing-wasm decoder (ADR-0003; nothing new is loaded). The choice is remembered per browser (`localStorage`, `mp.desktopCamera`). A decode fills the field and continues exactly like Enter. Camera picker (`enumerateDevices`) when more than one video input exists; default is the last one used. No torch button.
   - States: no camera found → the right column is replaced by one line and the dialog narrows to 560 px; permission denied → the `scan.denied.*` copy with browser wording instead of "Open Settings"; decoder still loading → the preview area shows a skeleton, typing already works.
   - The camera stream stops when the step is left, the dialog closes or the tab is hidden.
3. Later steps render the existing step components inside the dialog. The summary chips and "one question at a time" rule are unchanged. Enter confirms the step's primary action; the month grid and option lists take arrow keys.
4. **Offline and privacy:** the footer line of the dialog carries the Open Food Facts sentence; lookup behaviour (§10.2) is unchanged.
5. **Other sheets.** Kit review: centred dialog, 720 px. Batch sheet, Edit product, pre-permission, support, import preview: centred dialogs, 480–560 px. Rule for implementers: pass `breakpoints` / `initialBreakpoint` to `IonModal` only when `useLayout() === 'compact'`. Action sheets become `IonPopover` menus anchored to their trigger. The Undo toast sits bottom-left of the content area, max 420 px.

### 4.7 Welcome and onboarding (artboard 43)

1. Welcome: two columns in a 1080 px block centred both ways; copy left, hero photo right (`ImageSlot size="hero"`, 4:5, max 480 px wide). Under 1024 the photo goes above the headline. The button is as wide as its label (min 240 px) and has initial focus.
2. Household and Preferences: a single centred column, 560 px, same fields, primary button at the bottom right of the column (not pinned to the viewport). No sidebar during onboarding.

## 5. Routing

React Router 5 with `IonReactRouter`, as today. Principle: **every selection and every dialog is a URL**, so Back, Forward, reload and shared links work.

### 5.1 Table

| URL | `compact` / `medium` | `expanded` / `wide` |
|---|---|---|
| `/tabs/inventory` | list | table, no pane |
| `/tabs/inventory/:productId` | item page (push) | table + pane |
| `/tabs/expiring` | list | table, no pane |
| `/tabs/expiring/:batchId` (new) | redirects to `/tabs/inventory/:productId` of that batch | table + pane |
| `/tabs/settings` | list | redirect to `/tabs/settings/household` |
| `/tabs/settings/<section>` | section page (push) | list + section |
| `/tabs/settings/general`, `/privacy` (new) | redirect to `/tabs/settings` | list + section |
| `<any tab path>?add=…` (new) | redirect to `/add?…` | the add dialog over that path |
| `/add?…` | add page | redirect to `<last tab path, else /tabs/dashboard>?add=…` |
| `/tabs/scan`, `/scan` | scan screen | redirect to `<last tab path>?add=scan` |
| `/kit-review` | page | redirect to `<last tab path>?dialog=kit-review` |

### 5.2 Rules

1. **One page component per master–detail screen.** In `expanded`/`wide`, `TabsLayout` registers one route `path="/tabs/inventory/:productId?"` rendering `InventorySplitPage` (table + optional pane in a single `IonPage`), instead of the two phone routes. Same for Expiring and Settings. The choice of route set depends on `useLayout()`; crossing 1024 swaps it.
2. **History:** clicking a row with no pane open **pushes**; clicking another row while a pane is open **pushes**; moving the selection with the keyboard (§6) **replaces**, so holding an arrow key does not fill the history. Close and Esc navigate to the bare list URL with **replace** when the previous entry is that list, otherwise push.
3. **Unknown id** (deleted item, stale link): show the table with no pane and a toast "That item is no longer in your inventory" (new string); replace the URL with the list URL.
4. **Dialog as a query parameter.** `add` takes the same values the `/add` query has today, flattened: `?add=scan`, `?add=item`, `?add=water`, `?add=barcode:<digits>`, `?add=product:<id>`. Keeping the pathname unchanged keeps the tab's page mounted under the dialog (an `/add` pathname would unmount the tabs outlet). Opening pushes one entry; steps inside the flow do not touch the history (as today); closing goes back if the previous entry is the same path without the parameter, else replaces. `routes.ts` gains `addDialogPath(location, kind)` and the existing `addBatchPath` / `addBarcodePath` / `addKindPath` call a single resolver that returns the page or the dialog form for the current layout, so call sites do not branch.
5. Search text, filters and sort stay in memory for the session (§11.1 rule 4). They are not in the URL.
6. Scroll position of the table is kept when the pane opens, changes or closes.

## 6. Keyboard

One module, `ui/shortcuts/` (`useShortcuts` + the registry that also feeds the help dialog, so the list cannot drift from the behaviour). Active only when the layout is not compact and the "Keyboard shortcuts" setting is on.

| Key | Action | Where |
|---|---|---|
| `N` | Open the add dialog on its first step | anywhere |
| `/` | Focus the inventory search (navigates to Inventory first if needed) | anywhere |
| `1` `2` `3` `4` | Dashboard, Inventory, Expiring, Settings | anywhere |
| `?` | Open the shortcuts dialog | anywhere |
| `Esc` | Close the top dialog or popover; else close the detail pane; else clear the search | anywhere |
| `↓` `↑` or `J` `K` | Move the selection in the table | Inventory, Expiring |
| `Enter` | Open the focused row in the pane | Inventory, Expiring |
| `U` | Use 1 from the oldest batch (Inventory) / Used (Expiring), with the normal Undo toast | a selected item |
| `R` | Replaced or Refilled | Expiring, a selected batch |
| `E` | Edit the selected item | a selected item |
| `Ctrl`/`⌘` + `Z` | Undo, while the Undo toast is showing | anywhere |

Rules:

1. Single-key shortcuts are ignored while focus is in an `input`, `textarea`, `select` or `contenteditable`, while a dialog other than the shortcuts dialog is open (except `Esc`), and whenever `Ctrl`, `Alt` or `Meta` is held. Match on `event.key` (layout-aware), case-insensitive.
2. `/` and `?` call `preventDefault` so Firefox's quick find does not open.
3. **Discoverability:** key caps are drawn next to the control (sidebar items, search field, Edit, Use, Used, Replaced); the rail's icon-only buttons show a tooltip with the name and the key after 500 ms of hover and at once on keyboard focus; `?` and the sidebar entry open the dialog (artboard 46).
4. **Turning them off (WCAG 2.1.4):** a switch in the shortcuts dialog and in Settings › Language, region and display. Stored in `localStorage` (`mp.shortcuts`, default on): it is a per-browser preference, not household data, so it is not exported or synced.
5. Every shortcut has an on-screen equivalent. No action is keyboard-only.

## 7. Focus and accessibility

1. **Focus ring:** `:focus-visible` shows a 2 px `--mp-pine` outline with 2 px offset on every interactive element, in both themes (≥ 3:1 against card and ground in both). Never `outline: none` without this replacement. Ionic components get the same ring through their `::part` or `--ion-focus` hooks.
2. **Tab order** follows reading order: sidebar → page header → toolbar → table → pane. A "Skip to content" link is the first focusable element when not compact.
3. **Landmarks:** sidebar `<nav>`, content `<main>`, pane `<aside aria-label>`; one `<h1>` per page (the page title), the pane title is an `<h2>`.
4. **Table rows:** the row's name cell contains the link (`<a href>` to the item URL); the whole row is clickable through a stretched pseudo-element, so there is exactly one tab stop per row plus any visible action buttons. Arrow keys move a roving `tabindex` between rows. The selected row has `aria-current="true"`.
5. **Opening the pane:** by pointer, focus stays on the row. By `Enter`, focus moves to the pane's heading (`tabindex="-1"`). Closing returns focus to the row. If the selected row is filtered out, focus goes to the search field.
6. **Announcements:** pane changes are announced by the heading receiving focus or, for pointer use, by a polite live region ("Água mineral 1.5 L, details shown"). Sort changes are conveyed by `aria-sort`.
7. **Dialogs:** `role="dialog"`, `aria-modal`, labelled by their title; focus is trapped (IonModal does this); `Esc` closes; focus returns to the opener. The add dialog's first focus is the barcode field. The background is `inert`.
8. **Hover is never the only way:** row actions appear on focus-within as well; tooltips repeat information that is also in `aria-label`.
9. **Target sizes:** 40 px controls with a fine pointer; `@media (pointer: coarse)` raises them to 44 px (48 px in `md` mode), so touch laptops and tablets in the browser keep the phone's targets.
10. **Zoom and text size:** at 200 % browser zoom a 1440 px window reports 720 px and falls to the phone layout by design. At 200 % text size (the existing large-text check) rows wrap; nothing clips.
11. **Motion:** the pane appears without a slide when `prefers-reduced-motion` is set; otherwise a 150 ms fade. No page-push animation between sections when not compact.
12. The existing axe-core rule (§17 flow 10) applies to every desktop screen in both themes.

## 8. Pointer states

| State | Treatment |
|---|---|
| Hover on a row, nav item or list item | `--mp-fill` background |
| Selected row or nav item | `--mp-pinet` background, `--mp-pined` text for nav items |
| Hover on a filled button | 8 % darker (light) / lighter (dark) through `color-mix` |
| Pressed | Ionic's existing ripple or highlight |
| Disabled | 45 % opacity, `not-allowed` cursor |

`cursor: pointer` on everything clickable. Text is selectable in tables and panes (people copy barcodes and names); do not set `user-select: none` outside buttons. The browser's native context menu is not replaced.

## 9. Languages

Artboard 45 shows `de` with the real strings.

1. Labels wrap; no ellipsis anywhere in the navigation, headers or cards. The primary sidebar action grows to two lines (German "Scannen oder Artikel hinzufügen").
2. The sidebar uses the full `nav.*` names, not `nav.tabShort.*`.
3. Table column minimums are in `ch` where they hold text, so `ja` and `zh-Hans` (short labels, wide glyphs) and `ru`/`de` (long labels) both hold. Running text is capped at 72ch for Latin and Cyrillic and at 38em under `:lang(ja), :lang(zh-Hans)` (the same selectors `fonts.css` already uses), since `ch` is too narrow a unit for CJK.
4. Key caps are not translated. Shortcuts match `event.key`, so on a Russian layout the letter keys do not fire: acceptable for v1, the on-screen controls remain (see question 6).
5. New strings (sidebar action, shortcuts dialog, camera on/off and picker, no-camera line, pointer hint on Expiring, "no longer in your inventory", settings section names, tooltips) go into `en` and `pt-PT` together, in a new `desktop` namespace loaded lazily with the desktop chunk; the other locales follow the placeholder process of §14.5.

## 10. What stays the same on iOS and Android

1. `useLayout()` returns `'compact'` unconditionally when `platform.platform !== 'web'` (the platform service, §10.8). The native builds therefore render exactly today's tree: no `IonSplitPane`, no `SideNav`, no shortcut listeners, no desktop routes.
2. The iOS app is iPhone-only and locked to portrait (§17), so it could not reach 768 px anyway; the platform check is the guarantee, not the width.
3. Android tablets and foldables in the native app also stay on the phone layout for now (question 4).
4. The desktop chunk (§12) is never requested by a native build, and is excluded from the native bundles' precache.
5. No new plugin, no new permission, no new network call. The webcam uses the same `getUserMedia` path the PWA scanner already uses.
6. The installed PWA on a phone is still `compact`. The installed PWA on a desktop, an iPad in Safari and Android tablets in a browser get the desktop layout from 768 px (question 5 covers the iPad).

## 11. Tests to add

All on the production PWA build with the test flags, sample household, clock frozen as in `tests/e2e/clock.ts`.

1. **`desktop-overflow.spec.ts`:** widths **1024, 1280, 1440, 1920** (height 800), plus 768 and 2560 as edge cases; screens: Welcome, both onboarding steps, Dashboard (filled and empty), Inventory with and without the pane, Expiring with the pane, each Settings section, the add dialog on its first step and on the expiry step, kit review, the shortcuts dialog. Locales: `en`, `de`, `ru`, `ja` and the `?pseudo=1` pseudo-locale. Assertion: the shared `findProblems()` of `tests/e2e/layout-check.ts` returns nothing (no page scroll, nothing outside the viewport, no clipped text).
2. **`desktop-screens.spec.ts`:** screenshots of the same screens at the four widths, light and dark, written to `tests/screenshots/desktop/` for review (not pixel-compared in CI, like the existing review screenshots).
3. **`desktop-nav.spec.ts`:** deep link to `/tabs/inventory/p_jerrican` at 1440 shows table and pane; Back after two selections returns to the first, then the bare list; reload keeps the selection; resizing 1440 → 800 → 1440 keeps the URL and the item; `/add?kind=item` at 1440 becomes the dialog over the Dashboard; unknown id shows the toast and the bare list.
4. **`desktop-keyboard.spec.ts`:** each row of §6; shortcuts do nothing while typing in the search field; the switch turns them off; Tab from page load reaches the skip link first; focus returns to the opener after the add dialog closes; the row actions on Expiring are reachable with Tab alone.
5. **`desktop-scan.spec.ts`:** typing a known barcode + Enter reaches "Product found"; pasting `5 601045-300150` is normalised; a simulated scanner burst (digits + Enter within 50 ms) works; with the fake camera (`tests/e2e/fake-camera.ts`) "Turn camera on" decodes; with no video input the camera column is absent; the camera track is stopped after closing.
6. **Phone regression guard:** the existing 390- and 360-wide suites must pass unchanged, and a new assertion in `smoke.spec.ts` checks that at 390 px the DOM contains no `SideNav` and that with `?fake=platform&platform=ios` at 1440 px the tab bar is visible and the sidebar is absent.
7. **axe-core** on every desktop screen, both themes.
8. Unit: `useLayout` (matchMedia mock: each boundary, the height rule, the native rule); the shortcut registry (ignored in inputs and with modifiers); the add-path resolver.

## 12. Budget

Measured on `origin/main` today with `npm run budget`:

| Metric | Now | Budget | Room |
|---|---|---|---|
| Initial JS (gzip) | 326.0 KB | 350 KB | 24 KB |
| PWA precache | 4,035.5 KB | 4,096 KB | 60.5 KB |
| Fonts | 79.6 KB | 120 KB | 40 KB |

The headroom is small, so:

1. **Initial bundle gets only:** `useLayout` (under 1 KB), the layout CSS, and the branch in `AppShell`. Target: **at most +4 KB gzip** in initial JS. `IonSplitPane`, `IonMenu` and `IonPopover` are Ionic components that load their own lazy chunks; importing their React wrappers adds well under 1 KB each, but check that `IonMenu` does not pull the menu controller into the entry chunk.
2. **Everything else is one lazy chunk, `desktop`,** imported only when `useLayout() !== 'compact'`: `SideNav`, the split pages, the table, `DesktopScanStep`, the shortcuts module and dialog, the `desktop` i18n namespace. Estimated 12–18 KB gzip. First paint on desktop renders the page content while the chunk loads; the sidebar area is reserved so nothing shifts.
3. **Precache:** the chunk and its two locale files add about 50–70 KB uncompressed to the precache, which may exceed the 60.5 KB of room. Either precache it (preferred: the desktop layout must work offline on the first offline visit) and recover the space elsewhere, or raise the precache budget; see question 7. It must not be left as a runtime-cached file, because a desktop user who installs the PWA and goes offline before the chunk was fetched would get the phone layout.
4. No new dependency. No table, virtual-list, hotkey or tooltip library: the table is CSS grid, the shortcut handler is one `keydown` listener, tooltips are CSS plus `aria-label`.
5. No new fonts or illustrations. The hero and empty-state photos come from the gear-photos branch and are counted there.
6. CI: `check-budget.mjs` gains a line for the `desktop` chunk (≤ 25 KB gzip) and keeps failing on the existing budgets.

## 13. Suggested build order

Each step is shippable and leaves phones untouched.

1. `useLayout`, layout CSS, split pane shell with `SideNav` (sidebar and rail), hidden tab bar, desktop page headers, focus ring, skip link. Tests 6 and the navigation part of 1.
2. Content max-widths and the Dashboard grid; Welcome and onboarding.
3. Dialog presentation for sheets; the add dialog with `?add=` routing and `DesktopScanStep`.
4. Inventory table and pane, routing rules; then Expiring; then Settings.
5. Shortcuts, help dialog, tooltips.
6. Overflow, screenshot, keyboard and axe suites across widths and locales; budget line.

Judgment-heavy parts (routing in step 3 and 4, focus management) should go to the stronger model per `CLAUDE.md`; steps 1, 2 and 5 are well-scoped.

## 14. Open questions for the owner

**All resolved by the owner on 26 Nov 2026:**

1. **Direction:** approved.
2. **Webcam:** off by default on desktop. The typed or pasted barcode field has focus first; the user turns the webcam on (the choice is remembered per browser, `mp.desktopCamera`).
3. **Controls:** desktop keeps today's Material-style Ionic controls (`mode` unchanged).
4. **Android tablets in the native app:** keep the phone layout for v1. The desktop layout is web/PWA only: `useLayout()` returns `compact` on every native build (platform service or `Capacitor.isNativePlatform()`).
5. **iPad in Safari:** gets the desktop layout by width.
6. **Shortcuts:** single keys approved, with the off switch in Settings (Language, region and display) and in the shortcuts dialog. They never fire while focus is in an input, textarea, select or contenteditable, or while a dialog that takes text is open.
7. **Precache:** raise only if needed (up to about 4.2 MB was OK'd; the current limit is 4608 KB). Desktop-only code is one lazy chunk; initial JS stays ≤ 350 KB gzip. No raise was needed.
8. **Go-bag scope control:** comes later with the go-bag feature. The dashed pending slot is left out of the shipped UI (no placeholder features, App Store guideline 4.2).
9. **Inventory default:** grouped by category, like the phone. Sorting by expiry, name, quantity or location is one click on a column header, and the sort is remembered per device with the other per-browser preferences (`mp.inventorySort`, next to `mp.shortcuts`); a "Group by category" toggle returns to the grouped view.
10. **Welcome hero:** a 4:5 frame of the existing welcome photograph through `object-fit` / `object-position` (`ImageSlot frame="portrait"`); no new image file.

The questions as they were asked:

1. **Approve the direction?** Sidebar at 1280 and up, rail from 768 to 1279, master–detail from 1024, dialogs instead of full-screen flows.
2. **Webcam off by default** on desktop, with typing first (recommended: a camera light turning on unasked reads as intrusive, and many desktops have no camera). Or start the camera as soon as the dialog opens, as the phone does?
3. **Desktop keeps the Material-style controls** it gets today (pill buttons, Material switches), because Ionic picks `md` everywhere except iPhone and iPad. The canvas artboards are drawn with the base kit shapes. Keep `md` on desktop (recommended, no extra work), or should Macs get the iOS-style controls?
4. **Android tablets in the native app:** stay on the phone layout (as specified) or get the desktop layout too? The second needs its own test pass on a tablet.
5. **iPad in Safari** gets the rail or sidebar under this spec. Fine, or should iPads keep the phone layout until there is an iPad app?
6. **Shortcuts:** are single keys (`N`, `/`, `1`–`4`, `U`, `R`, `E`) acceptable, with the off switch? They do not fire on non-Latin keyboard layouts; adding physical-key matching for those is extra work.
7. **Precache budget:** allow raising it from 4 MB to about 4.2 MB for the desktop chunk, or should the space be found elsewhere first?
8. **Go-bag:** the dashboard header reserves the slot. If the "Home and go-bag" row is approved, should Inventory and Expiring on desktop get the same scope control in their headers (assumed yes)?
9. **Inventory default on desktop:** a flat table sorted by earliest expiry (specified), or keep the phone's grouping by category as the default with sorting as an option?
10. **Photos:** the canvas shows labelled slots because the gear photos are not merged yet. Is a 4:5 crop of the Welcome hero available, or should the desktop use the landscape original?
