# MyPrepstock — Mobbin reference research and canvas audit

Date: 2026-11-24
Mobbin collection: **MyPrepstock references** (private, 42 screens) — https://mobbin.com/collections/2f240ca3-c045-4637-8a7c-8d6b124f7c25/mobile/screens
Canvas: https://claude.ai/artifact/Uu8PcFz7djYTs8wFDxzErQ

## Scope and limits of this research (read first)

- **Mobbin's connector only searches iOS and web.** There is no Android filter, so every reference below is an iOS screen. Material 3 guidance in this report comes from platform knowledge, not from Mobbin references.
- **Mobbin has no dedicated pantry / food-expiry / home-inventory / emergency-prep app in the results.** Three differently worded searches ("pantry app inventory list with expiry date badges", "food expiry tracker list with items expiring soon", "grocery pantry tracker grouped by storage location") returned only adjacent patterns (grocery lists, retail checklists, scan history, coupon expiry lists). The inventory and expiry topics are therefore built from adjacent categories: Shopify inventory, Yuka scan history, Target checklist, Todoist/ClickUp urgency lists.
- **The canvas was still being drawn.** 18 artboards are indexed; 8 were published and audited from source, the other 10 only from their design notes. See "Canvas audit".
- 26 screen searches were run (about 150 screens viewed). Flow search was not used. Only screens actually seen are cited.

## Summary

1. **Lead the dashboard with a sentence, not a chart.** The strongest goal screens state the gap in words: Google Health/Fitbit Hydration ("You're 56 US fl oz away from hitting your daily goal of 64"), Cash App ("$1.00 to goal"), Quicken ("Left to save $297,500" plus an "on track" chip). For us: "Water: covered for 9 of 14 days — 30 L short". A ring alone (Apple Fitness, adidas Running) does not tell the user what to buy.
2. **Household setup should be one screen of labelled steppers with a live total**, as in Monzo (Partner / Child / Other, "Total — including you") and Thrive Market (Adults, Kids, Babies, Dogs, Cats). Thrive's dog/cat rows are a direct model for our pet-food category.
3. **"Product not found" must be a soft landing inside the scanner, never an error dialog.** Yuka keeps the viewfinder live and slides up a sheet "Unknown product → Fill in the information". UNIQLO's modal "Error / Product not found / OK" is the anti-pattern: a dead end. Our offline case should use the same sheet with different copy.
4. **Always show a manual-entry control in the viewfinder.** Bevel ("Multi-scan" + "Manual" pills), Satispay ("Enter the code manually"), Uber ("Enter ID instead"), all with a torch toggle.
5. **Ask for notifications in context, with a preview of the actual notification and an explicit decline.** Tempo ("We'll send you a notification one hour before…" plus a sample banner, "Skip"), Atoms (sample banner, "Maybe later"), Amie ("We won't send anything else"), Rodeo (the list "1 week before / 1 day before / 1 hour before" is on screen when the prompt appears — almost exactly our 90/30/7 model).
6. **Group "to rotate" by urgency with coloured date chips and collapsible, counted sections** — Todoist Upcoming ("Overdue" with a bulk "Reschedule"), ClickUp ("7 Overdue" in red), Attio ("Today 3 / Upcoming 4 / Completed 1").
7. **Fast expiry entry: a two-wheel month/year picker plus preset chips.** Crumbl and IHG show the native month+year wheel; Todoist and Spotify put preset rows/chips above the calendar. No reference combined the two, so "+6 mo / +1 yr / +2 yr / No expiry" chips above a month/year wheel is our own composition of two proven patterns.
8. **Data and trust belong on one plain screen.** Finch "Your data" (Cloud Backup / Manual Backup / Export data / Delete data in red, each with a one-line description), How We Feel ("Download my data / Import data / Delete all my data"), Obsidian's first screen ("Obsidian stores notes on your device, so you can access them quickly and privately, even offline."). Tip jar: Crouton's four-row native list is the calm model.

### Top canvas changes (detail in "Canvas audit")

1. **P1** Settings: remove the disabled "Sync & backup — Coming later" row, and replace the iOS donation link with an in-app-purchase tip jar (store-review risk).
2. **P1** Preferences: pin "Finish setup" (currently below the fold on an 844 px phone) and move the notification ask to just after the first dated item is saved.
3. **P1** Add the missing states: camera permission denied, notifications denied, barcode not found while online, undo after "Use".
4. **P1** Add a Kit review screen — the 6-month review has a notification but no destination.
5. **P1** Pets: onboarding collects a count, the dashboard shows "1 dog" and a daily ration nobody entered. Align the two.
6. **P1** "ANEPC preset": verify the figures, add a source link and a no-affiliation line; qualify "Your data stays on this device" with the barcode-lookup exception.
7. **P1** Android: one artboard is not enough — add Material 3 versions of Add item, Scan and one settings list. Confirm the iOS build is native, not a wrapped PWA (guideline 4.2).
8. **P2** Dashboard and Inventory: remove the permanent "Offline" chip, replace the clipped horizontal "Expiring soon" cards with rows, and fold location/sort into one filter button.

---

## Research by topic

Links are `https://mobbin.com/screens/<id>`. All are iOS.

### 1. Onboarding without sign-up, setup questions, notification pre-permission

| App | Screen | Pattern worth borrowing | Link |
|---|---|---|---|
| Monzo | "How many people live with you?" | Three stepper rows with sub-labels, a live "Total — including you" row, one primary button | https://mobbin.com/screens/7dea137b-a3f0-44b3-9ee0-5ac54f8b0c82 |
| Thrive Market | "Who are you shopping for today?" | Steppers for Adults/Teens, Toddlers & Kids, Babies, Dogs, Cats — people and pets in one step | https://mobbin.com/screens/0571da43-3d68-4640-8b80-019c06af0fc0 |
| HelloFresh | "How many people will be eating?" | Adults/kids steppers with a "why we ask" line and "You can change your plan size anytime" | https://mobbin.com/screens/bc70b38c-3704-43b5-87bb-e9913ebcbf05 |
| LARQ | "How many people are in your household?" | Single stepper, "4 of 4" step count, Back + Finish | https://mobbin.com/screens/2ff7da31-fe49-4f61-983d-0bae8fe4d192 |
| Commons | "How many people live in your home?" | Tile grid 1–6+, with the reason ("Our algorithms scale … based on how many people") | https://mobbin.com/screens/31095ee8-a085-4dbe-b423-8243457d43b1 |
| Tempo | Reminder pre-permission | Question headline, exact schedule in the body, sample notification card, "Skip" top right | https://mobbin.com/screens/28a98c51-2efc-4489-8d14-2f31cd4db383 |
| Atoms | Notification pre-permission sheet | Sample banner with real copy, "Allow Notifications" / "Maybe later" | https://mobbin.com/screens/10e80f9a-ea1d-4c26-9f5a-54e5e48fac34 |
| Amie | "Do you want push notifications for events?" | Promise of restraint: "We won't send anything else" | https://mobbin.com/screens/acd12bae-61fe-45ce-a339-2b50f218bbc1 |
| Rodeo | Prompt over a reminders list | The lead-time list (1 week / 1 day / 1 hour before) is visible when the system prompt appears | https://mobbin.com/screens/af64b32b-febf-43e9-8ec9-61ff394870d4 |
| Obsidian | First launch | No account; "stores notes on your device … even offline"; language selector on the first screen | https://mobbin.com/screens/e77414c6-2bee-4455-be64-60b7887b75f5 |

Anti-patterns seen: Commons runs 14 steps ("2 of 14") — far too long for us; Cal AI draws a fake system alert with a pointing-hand emoji; Particle News stacks a custom sheet behind the system alert on the home screen with no context.

**Takeaway.** Onboarding is at most three screens: (1) welcome with the on-device promise and EN/PT selector, (2) household — adults, children, pets as steppers with a live total, plus target days, with "you can change this later", (3) result ("Your target: 126 L of water, [N] kcal") leading straight to the empty dashboard. Do not ask for notifications in onboarding; ask after the first item with an expiry date is saved, using a Tempo-style screen that shows a sample "Rotate soon" notification and names the 90/30/7 schedule.

### 2. Readiness dashboards (goal vs actual, gap lists)

| App | Screen | Pattern worth borrowing | Link |
|---|---|---|---|
| Google Health (Fitbit) | Hydration | Big number plus a plain sentence stating the shortfall against the goal | https://mobbin.com/screens/6daed059-e63d-48df-a073-2787031ea6e8 |
| Quicken | Savings goal "House" | Labelled bar with legend (Available / Spent / Left to save), goal and target date, "on track" chip | https://mobbin.com/screens/95f838ed-a395-42b8-8db9-08c17550e6c6 |
| KOHO | Goal detail | Thin bar + "1.2% complete", then a list of rows: Target amount, Amount saved, Complete by — each row editable | https://mobbin.com/screens/8ce05eb0-1666-42bb-88fb-60c1429b2d62 |
| Cash App | Goal | Ring with the amount still needed as the hero ("$1.00 to goal") and "Update goal" row | https://mobbin.com/screens/dd394093-4aea-45d3-bd08-42e83b5bb039 |
| Strava | Home getting-started | Segmented progress "0/4" with action rows that deep-link to the task | https://mobbin.com/screens/9e550f02-8d7a-4e05-be89-aae812901ec4 |
| Rakuten | "Finish Account Setup" | Small "2/5" ring plus numbered rows, done rows ticked | https://mobbin.com/screens/59565d84-046f-4602-90fe-41bf0c1ab0fd |
| Yazio / BitePal | Water tracker cards | Goal stated in litres/ml under the value; unit-based pictogram | https://mobbin.com/screens/61e4ddb8-0db8-48b1-a2c6-e05b11642279 , https://mobbin.com/screens/9482d3a8-86d8-4714-bc92-e2d86d89d21c |

Anti-patterns seen: QUITTR's glowing multi-colour ring on a starfield (gamified, opposite of calm); adidas Running's streak flame; Rocket Money's milestone badges. Streaks and badges do not suit a "calm, trustworthy" preparedness tool.

**Takeaway.** Two stacked cards, Water and Food, each: hero "9 of 14 days" in large type, a horizontal bar with a target tick, and one sentence with the gap in real units ("30 L short for 3 people" / "about 18,000 kcal short"). Below them a "Next steps" list in the Strava/Rakuten style (deep-linking rows: "Add 30 L of water", "3 items to rotate this month", "Kit review due in 12 days"). Prefer bars to rings: bars compare water vs food at a glance and take a target marker.

### 3. Inventory lists (pantry, grocery, home inventory)

No dedicated pantry or expiry-tracker app appeared in Mobbin results. Adjacent references:

| App | Screen | Pattern worth borrowing | Link |
|---|---|---|---|
| Shopify | Products | Search field + sort + filter buttons, segmented chips (All/Active/Draft/Archived), row = thumbnail, name, stock line ("294 available · 3 variants"), status pill right-aligned | https://mobbin.com/screens/b933ed27-9092-4c6e-9499-82f8b2a2bef0 |
| Target | Registry checklist | Overall progress bar "3 of 85 items completed", collapsible category sections with their own count ("kitchen 3/12 complete") | https://mobbin.com/screens/5624b56e-794a-4ea1-b56f-4817c8534951 |
| Yuka | Scan history | Row = product photo, name, brand, coloured dot **with a text label** ("Poor", "Good"), relative time | https://mobbin.com/screens/6b60a16f-bce9-4561-9766-21ebbb61c93e |
| Recime | Grocery list | Uppercase section headers per category, quantity as the secondary line | https://mobbin.com/screens/81ed4348-a658-4958-b059-e26ad58ee1e5 |
| Centr | Shopping list | Collapsible category cards with inline "+ Add custom item" per section | https://mobbin.com/screens/6351ae26-084e-441c-8391-109fa8be5175 |
| Thrive Market | Extra Savings | "Expires in 2 days" as a plain third line under the title | https://mobbin.com/screens/98b589a3-d2ef-4ba2-96f6-5c796efb9d4b |

**Takeaway.** Row anatomy: name; second line "24 units · 2 batches · Garage"; right-aligned expiry pill showing the earliest batch ("Exp. Mar 2027" neutral, "in 23 days" amber, "Expired" red — always text, never colour alone, as Yuka does). Shopify's "· 3 variants" is the model for "· 2 batches". Chips for category across the top, location and sort behind a filter button. Sections collapsible with counts (Target).

### 4. Barcode scanning

| App | Screen | Pattern worth borrowing | Link |
|---|---|---|---|
| Bevel | Scan barcode | Rounded viewfinder, one-line instruction, torch, two pills: "Multi-scan" and "Manual" | https://mobbin.com/screens/e423fda2-3cf9-4e99-b616-131e109af880 |
| Satispay | Scanner | "Enter the code manually" button, help and torch icons | https://mobbin.com/screens/14e9fa98-6915-4aa1-a147-021a8760b9ce |
| Yuka | Unknown product | Viewfinder stays live; bottom sheet "Unknown product" with one primary action "Fill in the information" | https://mobbin.com/screens/0809f49a-2a01-465a-b7bb-4d9af26c0ae3 |
| Lifesum | Barcode not found | Frame turns red, explains why, offers "Connect barcode" to an existing item | https://mobbin.com/screens/ad4660c0-98f0-4b93-9a59-e6cf6f55fa70 |
| Shopify | Inventory scanner | "Last scanned item" tray under the camera with the raw code and "Barcode not found"; "Save barcode to this product?" | https://mobbin.com/screens/305db4c5-952e-4a08-8feb-a3480f6e15b9 |
| MyFitnessPal | Add Food after scan | Banner "This barcode was matched to: … / Find a better match", fields editable below | https://mobbin.com/screens/f27a36dd-ce06-4f3a-bdf2-d880ce881822 |
| Walmart | Scanner result | Result card slides over the live camera with "Dismiss" — scanning continues | https://mobbin.com/screens/4c4569e1-f276-4336-92e8-13ebed48d275 |

Anti-patterns seen: UNIQLO "Error — Product not found — OK" (blocking modal, no next step); 7-Eleven's red "Barcode not detected" toast styled as a hard error; Crate & Barrel's system alert for typing a SKU over the camera.

No Mobbin reference showed an **offline** scanner state; this needs original design (see audit).

**Takeaway.** Scanner = full-screen camera, torch, close, persistent "Enter manually" pill. Success = a sheet over the camera with the name pre-filled and editable (MyFitnessPal's "matched to…" banner, with source "Open Food Facts"). Not found and offline share one sheet layout with different copy; the scanned barcode is kept and saved with the item so the next scan of that product resolves locally (Shopify/Lifesum "connect barcode" idea, fully offline).

### 5. Date entry, quantity steppers, add-item sheets

| App | Screen | Pattern worth borrowing | Link |
|---|---|---|---|
| Crumbl Cookies | Add birthday | Native two-wheel month + year picker with the chosen value echoed above ("June 2008") | https://mobbin.com/screens/6dc36f36-48b2-4785-a373-2f773b44e41b |
| IHG | Card expiration date | Month/year wheel in a bottom sheet with Cancel / value / Done | https://mobbin.com/screens/ac013beb-e5e9-4bc0-b963-5cbe263c433f |
| Todoist | Date sheet | Natural-language field, preset rows (Today, Tomorrow, Next Week) each showing the resolved day, calendar below | https://mobbin.com/screens/018a3799-83e5-4260-89fb-27066ef1c5e2 |
| Spotify | Dates filter | Wrapping preset chips above a calendar, "Clear all" | https://mobbin.com/screens/c6cba067-184c-4511-ae0d-37380982d3b2 |
| timespent | Add Tally | Inset-grouped form: native stepper plus quick-increment buttons (−10 −5 +5 +10), unit menu on the label, compact date pill, optional notes; close / confirm in the nav bar | https://mobbin.com/screens/bcc93e34-ef80-4404-b1f4-35ba8a720d42 |
| Mindtrip | "Who" sheet | Stepper rows with disabled minus at zero | https://mobbin.com/screens/cd6872de-15a2-4970-bc37-66b71cfc1c3d |

Anti-patterns seen: PlayStation and ASOS use separate web-style dropdowns for month and year (two taps and two scrolls each); Navan's wheel shows "January (01)" detached from the field it fills.

No reference showed "save and add another"; Bevel's "Multi-scan" mode is the closest idea.

**Takeaway.** Expiry field: chips "+6 mo", "+1 yr", "+2 yr", "+5 yr", "No expiry" directly above a month/year wheel; each chip shows the resolved month once tapped (Todoist shows the resolved day beside each preset). Quantity: native stepper plus "+6 / +12 / +24" quick buttons (timespent), with numeric keypad on tapping the value. Unit chosen from a menu on the row label.

### 6. Expiring-soon lists and reminder settings

| App | Screen | Pattern worth borrowing | Link |
|---|---|---|---|
| Todoist | Upcoming | "Overdue" section with bulk "Reschedule", red date chips on overdue rows, date-headed sections | https://mobbin.com/screens/4159b14b-0ff2-4130-8844-616b858a7e78 |
| ClickUp | Home | "7 Overdue" count in red, sections "Today" and "Overdue" with inline add | https://mobbin.com/screens/90e3fd6e-5565-49af-95ac-bb2a6d7ebba6 |
| Attio | My tasks | Collapsible sections with count badges; overdue chip tinted red ("6 days ago") | https://mobbin.com/screens/c45cd1e7-9589-42fd-8408-b8a6fe179a4b |
| Asana | My tasks | Date pill right-aligned per row, "Today" tinted; collapsed sections still show counts | https://mobbin.com/screens/66a6cc8d-ab15-4fcc-bc39-b58aa0180ca9 |
| Rodeo | Reminders | Removable lead-time rows ("1 week before", "1 day before") + "Add reminder" | https://mobbin.com/screens/af64b32b-febf-43e9-8ec9-61ff394870d4 |
| timespent | Recurring plan | Inset-grouped native list: "Remind Me" switch, time pill, destructive row in its own group | https://mobbin.com/screens/70943a4c-66cb-43c9-a233-368065997a0e |
| Lifesum | My notifications | Per-category reminders with time value and on/off | https://mobbin.com/screens/3c87d41c-24b9-4c79-bf2a-9f0d9e1dfb32 |

Swipe actions cannot be seen in static Mobbin screenshots; no reference confirmed them. Treat swipe as an accelerator only.

Anti-pattern seen: Any Distance puts a mascot and seven day-toggles in the reminder settings — heavy for a settings screen.

**Takeaway.** "To rotate" sections: Expired, Within 7 days, Within 30 days, Within 90 days — each collapsible with a count, matching the three notification thresholds exactly. Reminder settings: three switches (90 / 30 / 7 days before), a delivery time, and the 6-month kit review as its own row with next date.

### 7. Empty states and offline indicators

| App | Screen | Pattern worth borrowing | Link |
|---|---|---|---|
| Recime | Empty grocery list | "0 items" count, full-width "+ Add your first ingredient" at the top where rows will appear | https://mobbin.com/screens/95277a31-8be9-4f87-a465-126ed7f56014 |
| Greenlight | Chores empty | Illustration, "Let's add some chores", one sentence of value, single bottom CTA | https://mobbin.com/screens/db1e1eea-0f9e-4f91-8c99-7f53be7f055f |
| Uber Eats | Empty shopping list | Short how-to headline, one line of benefit, compact button | https://mobbin.com/screens/52cbfea4-e700-4ff5-861c-dea99bb55e45 |
| Alta | Offline inline banner | Banner scoped to the affected feature, says what does not work "for now"; rest of screen untouched | https://mobbin.com/screens/2b00c4b9-d2a6-4a6a-9d95-2aba49348be1 |

Anti-patterns seen: Qantas and Zomato replace the whole screen with "You're not connected / Try again"; Sesame's "Oops, something went wrong". For an offline-first app a global offline banner would be wrong — offline is the normal state.

**Takeaway.** Never show an app-wide offline banner. Show offline only inside the scanner result sheet, scoped like Alta's: "No connection — name lookup unavailable. Type the name; everything else works." Empty dashboard shows the targets already computed from onboarding (0 of 14 days) with one CTA "Add your first item".

### 8. Settings, export/import, privacy messaging, tip jar

| App | Screen | Pattern worth borrowing | Link |
|---|---|---|---|
| Finch | Your data | One group: Manual Backup ("Create or load a backup on your device"), Export data; "Delete data" red in a separate group | https://mobbin.com/screens/07d41300-f0eb-4082-8bbd-aa305eac4155 |
| How We Feel | Security & Data | "Download my data" / "Import data" as a pair; delete button with a consequence line beneath | https://mobbin.com/screens/0cc34b3f-9377-43e6-baac-23cf75ead256 |
| Pillow | Manage data | Each export row names its format ("in .TXT format", "in CSV") | https://mobbin.com/screens/ffb21a35-0864-494b-968b-633079e453db |
| Obsidian | First launch | One-sentence local-storage promise in plain words | https://mobbin.com/screens/e77414c6-2bee-4455-be64-60b7887b75f5 |
| Apple Health | Privacy intro | Icon, three short paragraphs, "Learn more", Continue | https://mobbin.com/screens/faf8920d-c937-418e-8318-8b56d352b38c |
| Crouton | Tip Jar | Plain native list: four named tips with localized prices, inside Settings | https://mobbin.com/screens/cc35aa1c-f886-4953-977d-fb5624744adc |
| DailyArt | Tip Jar | Short thank-you paragraph above price buttons | https://mobbin.com/screens/4ac0bdc6-2b23-4675-83cb-a940584c2d44 |

Anti-patterns seen: timespent's privacy page is a long lowercase letter that then admits analytics collection — long and self-undermining; DailyArt's top tier is $149.98 (reads as a dark pattern); Lumy's skeuomorphic coin jars are off-tone for us.

**Takeaway.** Settings groups: Household & targets · Reminders · Language · Your data (Export JSON, Export CSV, Print inventory PDF, Import, Delete all data) · About (privacy statement, Open Food Facts credit, tip jar). Each data row carries a one-line description with the format.

### 9. Printable reports / PDF preview

| App | Screen | Pattern worth borrowing | Link |
|---|---|---|---|
| Satispay | Export | Page thumbnail with "1 of 2", three stacked actions: Share, Download, Print | https://mobbin.com/screens/0f78d64c-f57e-4c3e-839c-6b022bff3440 |
| Withings Health Mate | Review your Report | "Here's what you will be sharing. Tap to zoom in." then the system share sheet with file name and size | https://mobbin.com/screens/76d50e09-c1d6-4ed7-b3fb-a63068af7de6 |
| Craft | PDF preview | Paper page on grey, share button, "Export Options…" | https://mobbin.com/screens/b6107c11-c7f8-4135-bd01-0ca16fd08cea |
| Docusign | Preview | Scrollable multi-page preview with one "Share" button | https://mobbin.com/screens/ae192772-0789-4504-a996-b239ca5543e7 |

**Takeaway.** Preview the A4 page before export with page count; actions Share / Save to Files / Print via the system sheet. Options (group by location or category, include expired) sit behind one "Options" control as in Craft.

---

## Canvas audit

### What existed when the canvas was read

The canvas ("MyPrepstock — Design Canvas") was being filled in while this audit ran. Timeline on 2026-11-24:

- First two reads: no `project/canvas.json`, no artboards.
- Later reads (versions 1795540145 → 1795540362): the index listed **18 artboards** with a design note for each, but only **8 artboard files** (growing between reads; last read at version 1795540407) plus the shared stylesheet `kit.css` were published.

| # | Artboard | Audited from |
|---|---|---|
| 01 | Onboarding — Welcome (`Main`) | **Source read** |
| 02 | Onboarding — Household | **Source read** |
| 03 | Onboarding — Country & preferences | **Source read** |
| 04 | Dashboard — populated | **Source read** |
| 05 | Dashboard — empty state | **Source read** |
| 07 | Inventory — populated | **Source read** |
| 08 | Inventory — empty and no results | **Source read** |
| 09 | Item detail | **Source read** |
| — | Shared kit (`kit.css`: colours, badges, controls, tab bar) | **Source read** |
| 06 | Dashboard — Português (pt-PT) | Design note only (file not yet published) |
| 10 | Scan — camera viewfinder | Design note only |
| 11 | Add item — product found | Design note only |
| 12 | Add item — not found, offline | Design note only |
| 13 | Expiring / rotation | Design note only |
| 14 | Reminders | Design note only |
| 15 | Settings | Design note only |
| 16 | Export & import | Design note only |
| 17 | Printable inventory sheet (A4) | Design note only |
| 18 | Dashboard — Android (Material 3) | Design note only |

For "design note only" rows the findings are about the stated intent; anything about pixels, copy or contrast on those screens is unverified and marked **[check]**. They need a second pass once drawn.

Overall: the direction is strong and in several places ahead of the references (dashboard headline, badge ladder, arithmetic shown, import preview). The P1 items are mostly about store-review risk, two logic inconsistencies, and missing states — not about visual quality.

### Shared kit (`kit.css`) — affects every artboard

Keep
- Status badges as a lightness ladder with icon and label (solid dark = expired → plain text = OK). This is better than Yuka's coloured dot and passes the colour-blind and black-and-white tests.
- 44 px hit areas on chips, steppers, switches and nav buttons; real `<button>`/`<a>` elements with `aria-label`s; tabular numbers.
- Text contrast is safe: secondary text `#4D5A55` on `#EEF1EF` is about 6:1; pine `#0F5C4D` on white about 8:1.
- No fake status bar (blank safe area).

Change
- **P2** Switch off-state track `#8E9994` on white is about 2.9:1, just under the 3:1 needed for a control boundary. Darken to roughly `#7F8A85` or add a 1 px darker border.
- **P2** The tab bar is custom-drawn with a centre "Scan" pill. On iOS a tab bar is for navigation, not actions, and a hand-drawn opaque bar will not pick up the current system tab-bar appearance. Spec it as the system tab bar with four destinations (Dashboard, Inventory, Expiring, Settings) and move Scan to a prominent button on Dashboard and Inventory (the Android artboard already does this with a FAB). If the centre Scan tab is kept, note explicitly that it presents the scanner modally and never becomes a "selected" tab.
- **P2** All type sizes are fixed px (10 px tab labels, 12 px badges). Add a note or one artboard at a large Dynamic Type size showing rows wrapping and badges dropping under the title; `.s{overflow:hidden}` means overflow is clipped silently today.
- **P2** Controls are iOS-shaped (switch, stepper, segmented control). Only one Android artboard is planned; without Material 3 versions of the switch, stepper, date entry and list rows, the Android build will inherit iOS controls.
- **P3** Uppercase, letter-spaced section headers cost width in Portuguese ("PARA CHEGAR AOS 7 DIAS"); consider sentence case.

### 01 Onboarding — Welcome (source read)

Keep
- Three one-line promises (no account, works offline, data stays on this device) and a single "Get started". Same structure as Obsidian's first screen; no sign-in to skip.
- Headline "Know what you have, and how many days it lasts." — plain and calm.

Change
- **P1** "Your data stays on this device" and "No ads, no tracking" are absolute claims, but barcode lookups send the barcode to Open Food Facts. Add the exception where the promise is made — e.g. third line: "Your data stays on this device. Only barcode lookups go online." Absolute privacy claims that the App Privacy label or network traffic contradict are a review and trust risk.
- **P2** The six category tiles are white 80 px cards with icon and label — they look tappable but are decorative (`aria-hidden`). Remove the card backgrounds (icons on the page ground) or shrink to a single icon row so nothing on the screen competes with "Get started".
- **P2** Tiles say "Power" and "Light"; the product categories are batteries, fuel and first aid. Use the app's real category names so the welcome matches the inventory filters.
- **P2** "Free and open source (GPL-3.0)" on the first screen: keep "Free and open source", move the licence id to Settings › About. (Separate, non-design flag: GPL-3.0 and App Store distribution terms have a known conflict when third-party GPL code is included — worth a licence check before submission.)
- **P3** Language selector on this screen (Obsidian does this) for people whose phone language is neither English nor Portuguese-first.

### 02 Onboarding — Household (source read)

Keep
- Stepper rows with the per-person assumption under each label, segmented target days (3 / 7 / 14 / Custom), and a live "Your target for 7 days: 70 L · 37,800 kcal" card. This is the Monzo / Thrive Market pattern done better, because it shows the result. The arithmetic is correct (2×3 + 1×3 + 1×1 = 10 L a day; 2×2,000 + 1,400 = 5,400 kcal).
- "You can change it at any time."

Change
- **P1** Pets are collected as one number, but the dashboard then says "1 dog" and "Dog food — 3 kg at 250 g a day". Species and daily ration are never asked. Either split the row (Dogs / Cats, as Thrive Market does) and ask the daily amount when pet food is added, or keep "Pets" generic and make the dashboard say "1 pet" with pet food coverage based on a per-item daily amount the user enters.
- **P2** Draw the "Custom" state (a stepper row appears under the segmented control, 1–90 days).
- **P2** Draw the disabled minus (Adults cannot go below 1; Children and Pets at 0), as in Mindtrip's stepper rows.
- **P2** The screen is full at 844 px in English. In Portuguese or at larger text the target card or button will clip. Let the page scroll and pin "Continue" to the bottom safe area.
- **P2** The kcal figures (2,000 / 1,400) and "1 L per pet" are assumptions beyond the brief (which fixes only 3 L per person). Confirm with product and make each editable in Settings › Household & targets.

### 03 Onboarding — Country & preferences (source read)

Keep
- The reminder explainer copy: says exactly what will be sent (90, 30 and 7 days; 6-month review), that it is scheduled on the phone, and gives "Not now" equal standing. Matches Tempo and Amie.
- Language and units default from the device.

Change
- **P1** The primary button is below the fold. The artboard is 1,060 px tall with "Finish setup" at the very bottom, so on an 844 px phone the last onboarding step opens with no visible primary action while a tinted "Turn on reminders" button sits mid-screen. Pin "Finish setup" to the bottom safe area, or split the screen.
- **P1** Two decisions compete. If the user taps "Finish setup" without touching the reminder card, what happens? And what does the card look like after "Turn on reminders"? Resolve by either (a) moving reminders out of onboarding (preferred, see next item), or (b) making it "Step 3 of 3" with those two buttons as the only actions.
- **P1** Timing of the notification ask. Every strong reference asks at the moment the reminder has an object (Tempo before a class, Rodeo with the "1 week / 1 day before" list on screen). Here the user has zero items. A "Don't Allow" on the system prompt cannot be re-asked in-app. Move this card, unchanged, to appear right after the first item with an expiry date is saved; keep a row in Settings › Reminders for people who skipped.
- **P1** "ANEPC preset … Based on Portuguese civil protection (ANEPC) guidance." Naming a government body invites two problems: the figures must be verifiably theirs, and stores treat implied government affiliation strictly (Google Play requires a source link and a no-affiliation disclaimer; Apple reviewers ask for sources). Before approval: confirm the 3 L figure and the 8-item list against the published source, add "Source" link and "MyPrepstock is not affiliated with ANEPC" in About, and soften the row title to "Portugal defaults".
- **P2** Country presets and an "essentials checklist of 8 items" are not in the brief. If kept, define what every other country gets (a neutral "General" preset) so the picker is not a one-item list.
- **P2** "Water per person, per day" is a free-text field whose value is "3 L" with a decimal keypad — the user has to edit around the unit. Use a number with a fixed "L" suffix, or a stepper in 0.5 L steps.
- **P2** "iOS asks you to confirm next" needs an Android string.
- **P3** "Also available in Português (Portugal)" duplicates the Language row; drop the footer.

### 04 Dashboard — populated (source read)

Keep
- "Covered for 5 days — of your 7-day target — Water runs out first. Food would last 6 days." The headline is the lower of the two and says why. This is stronger than any reference found (Fitbit Hydration and Quicken state the gap; none names the limiting factor).
- Each meter shows its arithmetic ("52.5 L of 70 L · 17.5 L short", "3 people × 3 L + 1 dog × 1 L = 10 L a day").
- "To reach 7 days" as an action list with concrete suggestions ("For example 12 bottles of 1.5 L"), including "2 food items not counted — No kcal yet". The not-counted row is exactly the honesty the coverage number needs.
- Seven-segment day strip with a text alternative.

Change
- **P1** "1 dog" / "Dog food 3 kg at 250 g a day" depends on data onboarding does not collect (see 02).
- **P2** Remove the "Offline" chip from the dashboard. Nothing on this screen needs a connection, and the note itself says offline is the normal state; a permanent status chip in the top-left reads as a problem and has no online counterpart. Show connectivity only inside Scan and on "Details to complete" items (Alta scopes its banner to the affected feature).
- **P2** Three ways to add on one screen: "+" in the nav bar, the "Scan item / Add manually" button pair, and the Scan tab. On the populated dashboard drop the button pair (keep it on the empty state) so Coverage moves up under the headline.
- **P2** "Expiring soon" is a horizontal strip of fixed 148 px cards; the third is cut off at 390 px and the pattern does not survive large text. Use three ordinary rows with the same badge-right layout as the Expiring list, then "See all 8".
- **P2** The Expiring tab badge says 3 while the section says "See all 8". Define what the badge counts (suggest: expired + within 7 days) and say so in the Expiring screen header.
- **P2** Define the over-target state: the meter is full at 100%, so 9 days of water looks the same as 7. Show "9 days · 2 above target" and a tick at the target when stock exceeds it.
- **P2** Gap rows all open Inventory. "Add 17.5 L of water" should open the add flow with category Water preselected; "2 food items not counted" should open a filtered list of those two items.
- **P2** "5.2 days" (water) next to a headline of "5 days": state the rounding rule once (always round down) so the numbers never look inconsistent.
- **P3** Title "Dashboard" is a tool word; "Readiness" or "Home" suits the calm tone better.

### 05 Dashboard — empty state (source read)

Keep
- Same skeleton as the populated dashboard, targets already computed ("0 of 70 L", "0 of 37,800 kcal"), no filler illustration. Better than the Recime / Greenlight empty states because it already shows the goal.
- "Add what you already have at home. Most households are further along than they think." — the right tone.

Change
- **P2** Manual add is only the icon-only "+" in the nav bar. Add a text link under the buttons: "or add an item manually" — many first items (water containers, batteries) have no useful barcode.
- **P2** "Start from the recommended checklist" exists only for the Portugal preset; define the button for other countries or hide it.
- **P2** Remove the Offline chip (as in 04).
- **P3** Empty water/food rows are not tappable; let them open the add flow for that category.

### 06 Dashboard — Português (note only)

- Keep: real pt-PT strings and number formatting (decimal comma, space as thousands separator) — this is the P1 localisation proof for the dashboard.
- **P2** Add Portuguese versions of the two screens with the longest control labels: Add item (chips and "Guardar e ler o seguinte") and Expiring (swipe action labels). **[check]** tab labels at 10 px stay on one line.

### 07 Inventory — populated (source read)

Keep
- Row anatomy: name; "18 bottles · 27 L · 2 batches"; earliest-expiry badge on the right ("4 days", "Mar 2027", "Refill in 18 days", "No expiry", "Expired"). Relative time inside 90 days and month/year beyond is the right split. This is the Shopify row ("294 available · 3 variants") adapted well.
- Category sections with useful sums ("4 products · 52.5 L", "9 products · 32,480 kcal") that reconcile with the dashboard.
- "To complete" tag and "no kcal" in the detail line; search by name or barcode.

Change
- **P2** Too much chrome before the first row: title, counts line, search, a category chip row and a second row of location/sort chips use roughly 310 px, leaving about six rows on an 844 px phone. Move location and sort into one filter button beside the search field (Shopify places sort and filter icons there) and let the large title collapse on scroll.
- **P2** The category chip row is cut off at 390 px ("Pets" is clipped) and has no chips for fuel or first aid. Make it visibly scrollable (last chip half-shown on purpose) and include every category that has items.
- **P2** Category names differ across screens: Welcome says "Power" and "Light", the chip says "Power & light", the chip says "Medicine" while the section says "Medicine & first aid", and the brief lists batteries, fuel and first aid. Fix one list of names and use it everywhere, including the PDF.
- **P2** With "Soonest expiry" selected the list is still grouped by category, so the expired Paracetamol sits at the bottom. Either flatten the list when sorting by expiry or pin a "Needs attention" section at the top.
- **P2** "To complete" should also be a filter (chip or menu item) so all pending items can be finished in one go.
- **P3** "Select" in the nav bar has no defined bulk actions; specify them (move location, delete) or remove it for v1.

### 08 Inventory — empty and no results (source read)

Keep
- Empty state with both real entry points ("Scan barcode", "Add manually") and a sentence that explains non-barcode items. Comparable to Greenlight and Uber Eats, with better copy.
- No-results copy that explains itself and helps: 'No items match "radio" — Filtered to Go-bag. It is on your essentials checklist as missing.' plus "Clear search and filters".

Change
- **P2** The no-results state is drawn as a dashed "Inset" with an annotation label inside the phone frame. Give it its own artboard at full size so it can be built and reviewed as a screen; keep annotations in canvas notes.
- **P3** In the no-results state offer the obvious next step: "Add 'radio' as a new item".

### 09 Item detail (source read)

Keep
- Three summary tiles ("18 bottles", "27 L — 2.7 days of water", "Mar 2027 — earliest expiry"): the item's contribution to readiness in one glance.
- "Use 1 bottle" with a stepper and the line "Taken from the oldest batch first: Pantry, expires 31 Mar 2027." Batches oldest-first, first one tagged "Use first", each with quantity, location and "Expires 31 Mar 2027 · in 127 days". No Mobbin reference handles multi-batch stock; this is original and sound.
- "Counts toward: Water · 1.5 L each" and "Expiry rule" make the coverage maths inspectable. Edit in the nav bar.

Change
- **P1** "Add batch" is a text button inside the section header with an 18 px minimum height. It is the main repeat action (buying more of the same product) and is well under the 44 pt / 48 dp target. Make it a full-width row at the end of the Batches group ("+ Add batch"), as Centr does with "+ Add custom item" inside each section.
- **P1** Draw the state after "Use": updated tiles plus an Undo (banner on iOS, snackbar on Android), and the case where the oldest batch reaches zero. A one-tap decrement with no undo will corrupt the coverage number on a mis-tap.
- **P2** The button label must follow the stepper ("Use 3 bottles") and the helper line must say when the amount spans two batches ("6 from Pantry, 2 from Garage").
- **P2** Hide rows that do not apply ("Energy — 0 kcal" on water).
- **P3** Show the last two history entries with "See all"; the screen is 1,360 px tall.
- **[check]** Delete item and delete batch live behind Edit / the batch row.

### 10 Scan — camera viewfinder (note only)

- Keep: full-bleed camera, single reticle, torch, always-visible "Enter manually" (Bevel, Satispay); on-device cache so known products resolve offline.
- **P1** Add a **camera permission denied** artboard: explanation, "Open Settings", and "Enter manually". A scanner that dead-ends without camera access is a routine App Review rejection, and the manual path must be reachable from it.
- **P1** The note says "the PWA uses a bundled ZXing-wasm decoder". If the iOS App Store build is a wrapped web app, guideline 4.2 (minimum functionality / web-wrapper) is the largest review risk in the project. Confirm the iOS build uses native navigation, lists, pickers and the system scanner; the design should specify system components by name on the iOS artboards.
- **P2** First-use disclosure line under the reticle: "The barcode number is sent to Open Food Facts to find the product name. Nothing else leaves your phone."
- **P2** Offline chip here is right; give it the online counterpart (no chip) and keep the one-line reassurance.

### 11 Add item — product found (note only)

- Keep: expiry first; quick chips plus a month grid with a year stepper, day defaulting to end of month; Open Food Facts attribution; "Save & scan next". A 12-button month grid is faster than the wheel pickers seen in Crumbl and IHG and far better than the PlayStation / ASOS dropdowns; the chips follow Todoist and Spotify. "Save & scan next" has no direct reference (closest is Bevel's Multi-scan) and is the right call.
- **P1** **[check]** The artboard is 1,240 px tall. Save actions must be pinned to the bottom and expiry + quantity visible without scrolling on 844 px; otherwise the "fast" flow needs a scroll per item.
- **P2** Chip labels "+6 m" read as minutes or metres. Use "+6 mo" / "+1 yr" (pt: "+6 meses" / "+1 ano") and, once tapped, show the resolved month in the field ("Mar 2027").
- **P2** Medicines often carry a day-precise date: add a small "Set exact day" link under the month grid.
- **P2** Quantity: add quick-add buttons (+6 / +12 / +24) beside the stepper, as in timespent's Add Tally, for cases and multipacks.
- **P2** Android needs its own version of this sheet (Material 3 date input, outlined fields).

### 12 Add item — not found, offline (note only)

- Keep: neutral notice instead of an error, barcode saved, same field order as the found state. This is the Yuka "Unknown product" pattern and avoids the UNIQLO modal dead end.
- **P1** Two different cases share this artboard's title. Draw both copies: **offline** ("No connection. Type the name; we'll remember this barcode.") and **online but unknown to Open Food Facts** ("We don't know this product yet. Type the name; we'll remember this barcode."). The "looked up automatically later" promise only applies to the first.
- **P2** "Looked up automatically next time the phone is online" is a background network call. Run it only when the app is open, disclose it in the notice, and never overwrite a name the user typed — offer the found name as a suggestion on the item.
- **P2** The dashboard's "Add manually" button links here; manual add should open the same form without the barcode notice.

### 13 Expiring / rotation (note only)

- Keep: sections Expired / 7 / 30 / 90 days matching the notification thresholds; the same badge as everywhere else; actions duplicated in a row menu for people who do not swipe. Section structure matches Todoist, ClickUp and Attio.
- **P2** Four swipe actions (Used, Replaced, Donate, Snooze) will not fit at 390 px with readable labels, less so in Portuguese. Swipe: "Used" and "Replaced" only; put Donate and Snooze in the row menu.
- **P2** Define Snooze (what date, and does the badge change?) — an expiry date cannot move, so say "Remind me in 7 days".
- **P2** Collapsible sections with counts and an all-clear state ("Nothing to rotate in the next 90 days").
- **P2** "Refill due" for self-filled water is a good addition beyond the brief; confirm with product, and make sure the add sheet can mark a water item as self-filled.

### 14 Reminders (note only)

- Keep: three threshold switches, one time of day, kit review with next date, "scheduled on the device; no server".
- **P1** Add the **permission-denied state**: a top row "Notifications are off for MyPrepstock — Open Settings", with the switches shown but inactive. Without it the screen shows enabled switches that do nothing.
- **P1** The 6-month kit review has a notification but **no destination screen on the canvas**. Add a "Kit review" artboard: a checklist by location or category with progress ("3 of 7 checked", as in Target's registry checklist) ending in the next review date.
- **P2** Android/Zapstore: add a help row that battery optimisation can delay reminders, since scheduling cannot rely on Google services.

### 15 Settings (note only)

- Keep: grouped list in the order household, region, reminders, data, about; privacy as a statement, not a toggle; Open Food Facts (ODbL) attribution.
- **P1** Remove the disabled "Sync & backup — Coming later" row. App Review rejects placeholder or "coming soon" features (guideline 2.1), and it contradicts the first-screen promise that data stays on the device. Keep the roadmap on the website or repository.
- **P1** "Donation link": on iOS, tips to the developer for a digital app must use in-app purchase (guideline 3.1.1); an external donation link is a likely rejection outside storefronts that permit external links. Draw an iOS tip-jar screen in the Crouton style (three or four named tips with localized prices, one thank-you line) and keep the external link for the Android/Zapstore artboard only.
- **P2** **[check]** "Delete all data" in its own destructive group with a confirmation that names the consequence (Finch, How We Feel).
- **P2** The screen is 1,640 px tall; move Licence, attribution and version into an "About" sub-screen.

### 16 Export & import (note only)

- Keep: JSON for backup and CSV for spreadsheets, each with one stated purpose; system share sheet; last-export date; import preview with counts of unchanged / new / conflicting items and a conflict rule. This goes further than Finch, How We Feel and Pillow, none of which preview an import.
- **P2** Add the entry to "Print inventory (PDF)" here, with a preview step (Satispay: page thumbnail, "1 of 2", Share / Download / Print).
- **P2** Draw the failure state for an unreadable or foreign file ("This file isn't a MyPrepstock backup").
- **P3** "Keep both" on conflict can silently duplicate stock and inflate days covered; make "keep newest" the default.

### 17 Printable inventory sheet, A4 (note only)

- Keep: grouped by storage location, tick-box column, 12 pt body, statuses as words plus symbol for black-and-white printing, flowing across pages.
- **P2** **[check]** Header carries date generated, household and target, and the coverage summary; footer carries page numbers ("1 of 3").
- **P3** A second layout ordered as a grab list for evacuation.

### 18 Dashboard — Android, Material 3 (note only)

- Keep: top app bar, 4-destination navigation bar, Scan as an extended FAB, Roboto, 48 dp targets, no Google Play services.
- **P1** One Android artboard is not enough to hand off. Add Android versions of at least Add item (date entry and fields), Scan, and one grouped-list screen (Settings or Reminders with Material switches). These are where iOS and Material controls differ most.
- **P2** Drop the Offline assist chip from the Android dashboard for the same reason as iOS.

### Artboards missing from the canvas

| Priority | Artboard to add | Why |
|---|---|---|
| P1 | Scan — camera permission denied | Review risk; must offer Settings and manual entry |
| P1 | Reminders — notifications denied | Otherwise switches lie |
| P1 | Kit review (6-month checklist) | Spec feature with a notification and no screen |
| P1 | Add item — not found while online | Different copy and promise from offline |
| P1 | Android: Add item, Scan, one settings list | Material 3 handoff |
| P1 | iOS tip jar (in-app purchase) | Replaces the external donation link on iOS |
| P2 | Notification pre-permission shown after first dated item | Moved out of onboarding |
| P2 | PDF preview before share/print | Satispay / Withings pattern |
| P2 | Add item and Expiring in pt-PT | Longest strings |
| P2 | One screen at large Dynamic Type; one in dark mode | Accessibility proof |
| P3 | Delete-all confirmation; import error | Completeness |

---

## What NOT to copy (conflicts with offline / no account / no Google services)

- **Cloud backup and sync rows** — Finch "Cloud Backup", How We Feel "iCloud Sync", Glow "iCloud Backup Enabled", Pillow "your personal iCloud storage". We have no account and no server; offering sync contradicts the on-device promise. File export/import is the only backup.
- **Account-setup checklists** — Rakuten "Finish Account Setup", Deel onboarding, Google Health "Connect medical records / Add friends". Borrow the checklist layout only, never account, social or connection tasks.
- **Full-screen "You're offline / Try again"** — Qantas, Zomato. Offline is our normal state.
- **Server-side barcode fixes** — Lifesum "Connect barcode" and Yuka "Fill in the information" contribute to a shared database. Ours must stay a local mapping; do not upload user-entered products to Open Food Facts without a separate, explicit opt-in.
- **Analytics opt-out pages** — timespent and stoic. describe usage analytics and device IDs. We should have no analytics SDK at all (and none that depends on Google Play services, which the Zapstore build cannot assume).
- **Push-driven engagement** — Particle News "Daily Digest", Cal AI "Stay on track". Our notifications are local, scheduled from expiry dates only; never promotional.
- **Scanner SDK branding** — Yuka and 7-Eleven show a Scandit watermark (commercial SDK). Use the platform scanners (VisionKit / AVFoundation on iOS; on Android a bundled on-device decoder, not the Google Play services code scanner).
- **Third-party tipping and external payment** — Zomato and Urban Company tip flows use card payment; not applicable to an iOS tip jar.
- **Gamification** — streak flames, milestone badges, glowing rings (adidas Running, Rocket Money, QUITTR): off-tone.

## Searches that returned little or nothing useful

- Pantry / food-expiry / storage-location trackers: no dedicated app in results (three queries).
- Medication supply / "days left" trackers: only refill-subscription screens (GoodRx, Hims, Hers), not stock tracking.
- Offline scanner state, "save and add another", multi-batch stock, swipe actions: no reference found.
- Android / Material 3: not searchable through the connector.
