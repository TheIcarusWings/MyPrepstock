# MyPrepstock — rules for Claude sessions

Offline-first household emergency supplies app: one web codebase packaged
with Capacitor for iOS and Android, plus an installable PWA. Read `README.md`
for the product and `CONTRIBUTING.md` for contributor rules; both apply here.

## Hard rules

- **Offline first.** Viewing the inventory and dashboard, adding/editing/
  consuming items, barcode scanning, the expiring list and reminders must all
  work with no network. Reminders are local notifications scheduled on the
  device. Network calls (Open Food Facts lookup, future sync) must fail
  gracefully and never block the UI.
- **No account required** to use any feature. Every v1 feature, with data
  stored on the device, stays free on web, iOS and Android.
- **Monetization:** see `docs/adr/0011-monetization.md`. Sync between
  devices and family sharing are paid, opt-in and account-free; they are
  built after v1, once the owner approves ADR-0010 (sync). Never put a
  safety feature behind the paywall. Nothing is sold before sync works.
- **No Google-only dependencies**: no Firebase, no Play Services, no FCM. The
  Android build must work on de-Googled phones.
- **No analytics or tracking SDKs.**
- **Never handle secrets.** Never ask for, print, store or commit signing
  keys, keystores, API tokens or Nostr private keys (`nsec`). Zapstore
  signing uses the owner's own signer/bunker or an environment variable the
  owner sets themselves. The same goes for Stripe and BTCPay keys, wallet
  seeds, xpubs and server credentials: the owner enters them on the server.
- **No private info in the repo** (server IPs, hostnames, server layout,
  backup paths). Non-secret server details are in the cloud environment's
  `MPS_*` variables. Cloud sessions cannot reach the server; server work
  runs on the owner's Mac or as runbooks the owner applies.
- **i18n:** every user-facing string lives in translation files; add `en`
  and `pt-PT` together. No hard-coded household data: everything is
  configurable in onboarding/settings.
- **Barcode scanning:** `barcode-detector/ponyfill` (zxing-wasm) in the
  WebView on every platform, with the `.wasm` bundled locally (never from a
  CDN). Do not use ML Kit-based Capacitor scanner plugins (they link Google
  ML Kit on Android) and do not rely on the browser `BarcodeDetector` API.
  See `docs/adr/0003-wasm-barcode-scanner.md`.
- **Architecture:** `docs/architecture.md` is the binding spec; each task
  implements its contract in §19.
- **Open Food Facts:** send a descriptive User-Agent with a generic contact
  (never the owner's personal email), respect rate limits, cache every
  result locally, show ODbL attribution.
- **App Store:** the app must feel native (guideline 4.2); no placeholder
  "coming soon" features; tips and subscriptions on iOS must use In-App
  Purchase, with Restore Purchases and EULA/privacy links. The iOS app never
  mentions website prices, Bitcoin or the discount, and links to the website
  checkout only on storefronts where Apple allows it (ADR-0011, D13).

## Licence

GPL-3.0-only plus the app-store additional permission in
`LICENSE-APPSTORE-EXCEPTION.md`. Every new source file is under these terms.

## How work is organised

- The main session coordinates: plans, writes standalone task briefs,
  delegates to subagents, and verifies results (runs/tests them) before
  marking anything done.
- Model by difficulty: Sonnet for well-scoped tasks with clear acceptance
  criteria; Opus for judgment-heavy work (sync, notifications, native
  plugins, data model, release pipeline, unclear bugs); Fable for the
  hardest/ambiguous problems, architecture and final review of risky work.
- **All design work (visual, UX, canvas, store screenshots, icon) is done
  by Fable.**
- Escalate to a bigger model if a task comes back wrong twice.
- Ask the owner before decisions marked as theirs (backend/hosting choice,
  sharing/sync, pricing, licence changes). Commit and push only when asked;
  work on branches and open pull requests for review.
- Do not put model identifiers in commits, PRs or code.
- Commit messages: no AI attribution, no em dashes, subject under 70
  characters, body of 3 to 4 lines at most.
