# MyPrepstock v1: recommendations and build plan

Status: **proposal, waiting for the owner's confirmation** (24 Nov 2026).
The sourced facts behind this plan are in [`research-2026-11.md`](research-2026-11.md).
The architecture and data-model spec (task T1) is in [`../architecture.md`](../architecture.md).

---

## 1. Packaging: Capacitor (recommended)

One TypeScript web codebase, packaged with **Capacitor 8.6.x** for iOS and
Android, and served as an installable **PWA**. React Native or Flutter would
lose the PWA, and fully native means three codebases. Nothing in the
requirements needs a native UI toolkit.

| Concern | Decision |
|---|---|
| UI framework | **Ionic Framework 8 + React + Vite + TypeScript.** Ionic's adaptive components give iOS styling on iPhone and Material styling on Android: native navigation transitions, swipe-back, sheets, action sheets, pull-to-refresh. That matters for App Store guideline 4.2 ("must not feel like a website"). The approved "Quiet Ledger" tokens are applied through Ionic's CSS variables. |
| Local database | **IndexedDB via Dexie 4** for all three targets, behind a storage interface. Client-generated UUIDv7 ids, `updatedAt` and `deletedAt` tombstones, and an append-only change log, so sync can be added later without migrating. |
| Durability safeguard | IndexedDB inside the iOS WebView is not formally guaranteed against eviction. The app therefore writes an **automatic snapshot file** with `@capacitor/filesystem` after changes (debounced) and daily, into the app's Documents/data folder, which is included in the device backup. If the database is ever found empty while a snapshot exists, it offers a restore. The PWA calls `navigator.storage.persist()`. |
| Barcode scanning | **`barcode-detector/ponyfill` (zxing-wasm, MIT)** in the WebView on all platforms, with the `.wasm` bundled (no CDN), so it works offline. **Every ready-made Capacitor scanner plugin links Google ML Kit on Android**, which breaks the no-Google rule. An optional later task can evaluate Apple Vision via `@capacitor/barcode-scanner`, restricted to iOS with `ios.includePlugins`, if WASM scanning on iPhone feels slow. |
| Notifications | `@capacitor/local-notifications`. The scheduler respects the iOS limit of 64 pending notifications (it schedules the soonest and tops up on every app open) and uses inexact alarms on Android, so no `USE_EXACT_ALARM` policy is needed. Permission requests follow the design. In the PWA, reminders appear in-app only, because web push needs a server and is unreliable offline. |
| Product lookup | Open Food Facts API **v3.6**, read-only. Native builds use `CapacitorHttp`, so we can send `User-Agent: MyPrepstock/<ver> (hello@myprepstock.com)`. The staging server is used during development. Every result is cached locally. Respects the 15 reads/min limit. ODbL and CC BY-SA attribution in Settings and on the product sheet. |
| Other plugins | `@capacitor/filesystem`, `@capacitor/share`, `@capacitor/preferences`, `@aparajita/capacitor-secure-storage` (only if a secret is ever stored; v1 stores none), `@capacitor/haptics`, `@capacitor/status-bar`, `@capacitor/splash-screen`, `@capacitor/app`. All are MIT and free of Google dependencies. |
| iOS tip jar | `cordova-plugin-purchase` with three consumable IAP tips, **iOS only** (`android.includePlugins` excludes it, so Play Billing never enters the Android build). No server or account. |
| Android donations | External donation link inside the Android app only. Per hosting decision option 1, there are no donation asks on Vercel-hosted pages (website and PWA). |
| PDF | Generated on the device (pdfmake with bundled fonts), then saved or shared through the share sheet. |
| i18n | i18next with `en` and `pt-PT` JSON files, ICU plurals, locale-aware dates and numbers. Adding a language means adding one file. |
| Fonts | Bundled, never loaded from Google. |
| Platform minimums | iOS 15+, Android 7.0+ (API 24), target SDK 36. Builds for App Store upload need **Xcode 26 / iOS 26 SDK**. |

## 2. Backend and hosting

**v1 has no backend.** The data lives on the device. Export and import cover
backup and moving to a new phone. Every v1 feature stays free, with no account
([ADR-0011](../adr/0011-monetization.md) D1).

**Hosting decision (owner, 27 Nov 2026, ADR-0011 D7): Vercel to the owner's
Hetzner VPS in the EU, managed with Coolify.** The move is **in progress**.
The website and the PWA move first, as static builds from Git; the sync relay
and the checkout follow with sync. Until DNS is switched, the table shows what
is live today. No private server details (addresses, hostnames, layout) are
kept in this repository (ADR-0011 D8, section 6).

| What | Today | After the move |
|---|---|---|
| Landing page, `/privacy`, `/support` | Vercel project `myprepstock` → **myprepstock.com** | the owner's VPS (Coolify), same domain |
| PWA | Vercel project → **app.myprepstock.com** (task T25) | the owner's VPS (Coolify), same domain; cache headers for `index.html` and `sw.js` must behave as on Vercel |
| Self-hosted packages (Umbrel, StartOS, Synology) | a container image the household runs; depends on no server of ours ([ADR-0012](../adr/0012-self-hosted-packages.md)) | unchanged |
| Sync relay, entitlement service, website checkout (1.x) | not built | the same VPS, after sync works |
| Android APK | GitHub Releases, indexed by Zapstore | unchanged |
| iOS | App Store | unchanged |

The rule "no donation asks on Vercel-hosted pages" (Hobby plan, option 1)
ends once the move is done. Vercel Hobby is non-commercial, so the move must
finish before any checkout goes live. The tip jar on iOS and the donation link
on Android stay permanently next to the paid plans (ADR-0011 D12).

**Money and sync (accepted, nothing built yet).** The free app is local-first.
Paid, opt-in sync between a household's devices (and later family sharing) is
a service, not a feature lock: [ADR-0011](../adr/0011-monetization.md)
(monetization) and [ADR-0010](../adr/0010-sync.md) with
[`../sync/spec.md`](../sync/spec.md) (sync design and rules). Sync is built
after v1 is in the stores; nothing is sold before it works end to end. "Use
your own relay" is a free setting in every build.

**Self-hosted packages (ADR-0012).** One image serves the PWA from a home
server for Umbrel, StartOS and Synology, with no dependency on our servers.
When sync ships, the packages add a private relay that is used by default.

## 3. Build plan

### How tasks run
- Every task gets a standalone brief: goal, context, files, constraints,
  "done" criteria and how to verify.
- The coordinator verifies each result before marking it done: build, tests,
  and screenshots of the running app where relevant.
- If a task comes back wrong twice, it goes to a bigger model.
- Each task lands as a pull request for the owner to review and merge.

### Model per task

| Model | Used for |
|---|---|
| **Fable** | architecture, all design work, final review of risky areas |
| **Opus** | judgment-heavy work: data layer, offline, native, notifications, release |
| **Sonnet** | screens built from the approved design and well-specified logic or tests |

### Phase 0: Foundation
| # | Task | Model | Depends on |
|---|---|---|---|
| T1 | **Architecture and data-model spec** (`docs/architecture.md`): module boundaries, storage interface, entity schema (Product, Batch, Location, Category, Household, Pet, Settings, ScanCache, ChangeLog), the snapshot/restore design, notification-scheduling design, and error/offline states. All later briefs build on it. | Fable | — |
| T2 | **App scaffold:** Vite + React + TS + Ionic, ESLint/Prettier, Vitest, Playwright, i18next (en, pt-PT), Quiet Ledger theme tokens from `kit.css` (light/dark/system), bundled fonts, PWA manifest + service worker (offline app shell), GitHub Actions CI (lint, test, build). | Sonnet | T1 |
| T3 | **Capacitor iOS and Android projects:** app id `com.myprepstock.app`, `includePlugins` allowlists, permissions strings (camera, notifications) in en/pt, Android manifest with no Google dependencies, a dependency check in CI that fails the build if `com.google.*` or `gms` appears in the Android dependency tree. | Opus | T2 |

### Phase 1: Core data and logic
| # | Task | Model | Depends on |
|---|---|---|---|
| T4 | **Data layer:** Dexie schema and migrations, repositories, UUIDv7, tombstones, change log, snapshot file and restore, `storage.persist()`. Unit tests. | Opus | T1, T2 |
| T5 | **Domain logic (pure functions + tests):** readiness (water L/day incl. pets, kcal/day, "covered for X days", limiting factor, "not counted" items), expiry buckets (expired / 7 / 30 / 90, configurable), oldest-first selection, the **batch merge rule**, month-only vs exact dates, self-filled water rotation per container. | Sonnet | T1 |
| T6 | **Country presets:** Portugal from official ANEPC guidance, with the source verified and linked (water figure and essentials checklist), plus a neutral "Other / custom" preset. The data format lets more countries be added. | Opus | T1 |

### Phase 2: Screens (from the approved canvas; each brief links its artboards)
| # | Task | Model | Depends on |
|---|---|---|---|
| T7 | Onboarding (welcome, household with pets, country & preferences, pinned CTA) | Sonnet | T4, T5, T6 |
| T8 | Dashboard (filled, empty, offline indicator, expiring list, gaps) | Sonnet | T4, T5 |
| T9 | Inventory list + filter sheet + empty/no-results | Sonnet | T4, T5 |
| T10 | Item detail: batches, Use (oldest first) + Undo, edit, history | Sonnet | T4, T5 |
| T11 | Expiring list with swipe actions (Used / Replaced / More) | Sonnet | T4, T5 |
| T12 | Settings: household, targets, preset, language, units, Appearance, privacy lookup switch, about, licences, attributions, delete all data | Sonnet | T4, T6 |
| T13 | Kit review (guided 6-month checklist) | Sonnet | T4, T5 |

### Phase 3: Add flow and scanning
| # | Task | Model | Depends on |
|---|---|---|---|
| T14 | **Scanner module:** zxing-wasm ponyfill with the bundled `.wasm`, camera permission flow and denied state, torch where supported, manual barcode entry. Tested on a real iPhone and a de-Googled Android. | Opus | T3 |
| T15 | **Open Food Facts client:** v3.6, `CapacitorHttp` with the User-Agent, rate limiting, product cache, "complete later" queue that retries when back online, lookup on/off switch. | Opus | T4 |
| T16 | **Add flow UI**, progressive disclosure exactly as `Add-Flow-Prototype`: summary chips, auto-advance, exact date, merge, the "usual place?" question, water containers. | Sonnet | T5, T14, T15 |

### Phase 4: Reminders
| # | Task | Model | Depends on |
|---|---|---|---|
| T17 | **Notification scheduler:** 90/30/7 alerts, time of day, kit review, water refill; the 64-pending cap with top-ups; reschedule on app resume, on data change and after reboot; pre-permission sheet after the first dated save; denied state; in-app reminders on the PWA. | Opus | T4, T5, T3 |

### Phase 5: Export, import, print
| # | Task | Model | Depends on |
|---|---|---|---|
| T18 | Export (JSON backup, CSV) and import with preview and conflict rule (keep newest / keep both), through Share and Filesystem | Sonnet | T4 |
| T19 | Printable A4 PDF (grouped by location, tick boxes, multi-page) | Sonnet | T4 |

### Phase 6: Platform polish and payments
| # | Task | Model | Depends on |
|---|---|---|---|
| T20 | Native polish: status bar, safe areas, splash, haptics, Android back button, keyboard handling, large-text check, performance on older phones | Opus | T7–T16 |
| T21 | iOS tip jar (IAP consumables, iOS only) and the Support sheet; Android external donation link | Opus | T12 |
| T22 | pt-PT language pass over every string (natural European Portuguese) | Sonnet | T7–T19 |
| T23 | App icon, splash art, App Store and Zapstore screenshots (EN + PT) | Fable | T7–T16 |
| T24 | Optional spike: Apple Vision scanner on iOS vs WASM (go/no-go) | Opus | T14 |
| T30 | **In-app illustration system:** a library of prepper-gear illustrations (go-bag, water tanks/jerricans, bottled water, cans, rice buckets, first-aid kit, batteries, headlamp, radio, stove/gas, water filter, clipboard inventory), mostly SVG, in light and dark, bundled offline, ≤ 300 KB total, art direction matched to the landing page. Placed on the canvas (Welcome hero, empty states, Kit review, Saved confirmation, category/item placeholders) for owner review, then delivered into the image slots that T7–T13 and T16 render. No 3D or photos in the app. | Fable | landing page PR (art direction) |

### Phase 7: Release engineering and QA
| # | Task | Model | Depends on |
|---|---|---|---|
| T25 | PWA deployment: second Vercel project → app.myprepstock.com, headers, service-worker update flow | Sonnet | T2 |
| T26 | **Release pipeline:** SemVer, `CHANGELOG.md` (Keep a Changelog, used by Zapstore), versionCode derived from the version, GitHub Actions workflow that builds a signed release APK on a `v*` tag and attaches it to a GitHub Release, `zapstore.yaml`, `docs/release/` steps verified | Opus | T3 |
| T27 | iOS release setup: bundle id, signing via Xcode automatic signing, build/archive steps, privacy manifest (`PrivacyInfo.xcprivacy`), export-compliance answer, App Store Connect metadata in EN/PT | Opus | T3 |
| T28 | QA: Playwright end-to-end flows in offline mode, accessibility audit (VoiceOver/TalkBack, contrast, 44/48 px), test matrix on a real iPhone and a de-Googled Android | Sonnet | all features |
| T29 | **Final review** of risky areas: data durability and migrations, notification scheduling, import/merge, release and signing pipeline, privacy claims vs actual network calls | Fable | T28 |

### After v1: sync (1.x) and monetization

Sync is a 1.x feature built after v1 is in the stores. The design is done:
the spec (task S1, [`../sync/spec.md`](../sync/spec.md)) and the screens (task S7,
[`../design/sync-screens.md`](../design/sync-screens.md)) are approved. Task
numbers and acceptance criteria are in ADR-0010 section 10; the brief index is in
spec section 12.

| # | Task | Model | Depends on |
|---|---|---|---|
| S2 | Sync data-model migration (`updatedBy`, derived quantities, `devices` store, export version) | Opus | v1 shipped |
| S3 | Merge engine: pure functions and property tests | Opus | S2 |
| S4 | Keys and encryption (WebCrypto envelopes, secure storage) | Opus | S2 |
| S5 | Relay client | Opus | S4 |
| S6 | Journal and checkpoints | Opus | S3, S5 |
| S7 | Sync design (pairing, recovery code, device list, status) | Fable | **done**, approved 1 Dec 2026 |
| S8 | Sync screens in all 10 languages | Sonnet | S6, S7 |
| S9 | Relay deployment on the owner's VPS (strfry, backups, no IP logs, runbook) | Opus | hosting move |
| S10 | Policy and store updates for sync (privacy policy, App Privacy answers, network inventory) | Sonnet | S8, S9 |
| S11 | QA: multi-device suite against a relay, fault tests, real-device matrix | Sonnet | S8, S9 |
| S12 | Final review of crypto, key storage, merge and privacy claims | Fable | S11 |

ADR-0011 tasks, after sync works (nothing is sold before). Tasks 0 to 2 of that ADR
(Lightning runbook, hosting move, sync) run earlier or are the rows above.

| # | Task | Model | Depends on |
|---|---|---|---|
| M3 | Entitlement on the relay (Apple signed transaction or activation code) | Opus | S9 |
| M4 | iOS subscriptions (products, purchase screen, Restore Purchases, code entry) | Opus | S8, M3 |
| M5 | Website checkout (Stripe and BTCPay, activation codes) | Opus | M3, hosting move |
| M6 | Android and web app "Buy a code" and "Enter code" screens; iOS link on US and EU storefronts only | Sonnet | M5 |
| M7 | Paywall and checkout design, subscription terms in all languages | Fable | M3 |

M3 to M7 are tasks 3 to 7 of ADR-0011 section 8; M8 (docs) is this update.

### Languages (owner decision, 25 Nov 2026)
v1 targets **10 languages**: English, Portuguese (Portugal), Spanish, French, German, Italian, Polish, Russian, Japanese, Chinese (Simplified). Brazilian Portuguese is not planned. **All 10 are enabled in production builds** (the `VITE_LANGS` default); the eight machine-translated ones carry the community review note.

| # | Task | Model | Depends on |
|---|---|---|---|
| T31 | **Language infrastructure:** 10-locale support, CLDR plural rules (pl, ru), Intl formatting per locale, fonts loaded per script (Latin and Cyrillic subsets of Inter; CJK uses system fonts), PDF fonts for Cyrillic, a CJK print fallback via the system print dialog, a language picker, and CI checks for missing keys and text overflow (pseudo-locale and German-length stress test) | Opus | merged app |
| T32 | **Translations:** es, fr, de, it, pl, ru, ja, zh-Hans. Sonnet translates each language from `en` with a glossary of safety terms; Opus reviews each one. Marked "community review welcome" until a native speaker checks it (`reviewed` flag in `domain/languages.ts`; Settings → Language shows the note) | Sonnet + Opus | T31, T20, T21 (strings stable) |
| T33 | **Website in the 10 languages** (landing, privacy, support) | Sonnet + Opus review | T32 |
| T34 | **Store listings per language:** App Store and Zapstore text, plus screenshots. Owner chose all ten languages for the first release. **Text: done** (`docs/release/app-store-metadata/` for all ten, checked by `npm run check:store-metadata`; the `ru` text says nothing about tips; Zapstore stays English because zsp v2 has no localised fields). **Screenshots: done, pending owner approval** (six screens for each of the ten languages, App Store 6.9" and Android: `docs/release/screenshots/{ios,android}/<code>/`, overview in `review-sheet-ios.png` and `review-sheet-android.png`; captions in `app/scripts/store-captions.json`, sample names in `app/tests/fixtures/store/names.json`; Zapstore uses the English Android set) | Fable (screenshots), Sonnet (text) | T23, T32 |

### Go-bag (owner decisions, 26 Nov 2026)
| # | Task | Model | Depends on |
|---|---|---|---|
| T35 | **Go-bag:** a bag is a flagged location in the one inventory (several allowed; type home or car; own target, default 72 h; own people; "Include pets"; kit checklist from the country preset; `countsTowardHome`). Schema version 2 with migration, bag readiness in whole hours, weight estimate and split advice, Dashboard "At home \| Go-bag" switch, Bag setup, Settings › Locations, Inventory/Expiring scope, onboarding question, kit review, print, export/import and reminder wording. Spec: [`../design/go-bag.md`](../design/go-bag.md) (G 14 is the contract); ANEPC kit verification in [`../presets.md`](../presets.md). Design pass on the canvas first for the additions in G 12. | Fable (design pass), Opus (data, migration, domain, notifications), Sonnet (screens) | T4–T19, T31, T32 |

Notes: Russian-language users can't tip on iOS in Russia (Apple restrictions), and the App Store isn't fully available there; Zapstore is unaffected. Country presets other than Portugal start on the neutral "custom" preset until their official guidance is researched.

### Order and parallelism
1. T1 → T2 → T3. T5 and T6 can start as soon as T1 is done.
2. Then T4, T14, T15, T25 and T26 in parallel.
3. Screens T7–T13 run in parallel once T4 and T5 are merged.
4. T16 and T17 follow, then T18, T19 and T21.
5. T20, T22, T23 and T30 next (T30 can start as soon as the landing page sets the art direction; screens ship with fallback icons until it lands), then T27, T28 and T29.
6. TestFlight and a Zapstore pre-release happen after T26/T27, before T29 closes.

## 4. Open items for the owner
- [ ] Confirm this plan (packaging, stack, task list) before T1 starts.
- [x] Vercel donations: decided, hosting moves to the owner's VPS (ADR-0011 D7). Hobby without donation asks until the move is done.
- [ ] Review the privacy policy draft (on the landing page) before launch.
- [ ] Set up email forwarding for `hello@myprepstock.com` (App Store support contact, Open Food Facts User-Agent).
- [ ] Choose the Android donation destination (e.g. Lightning address or zaps, Liberapay).
- [ ] Optional: fill in Open Food Facts' API-usage form.
