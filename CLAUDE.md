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
- **No account required** to use any v1 feature. Sync/backup is opt-in and
  NOT in v1 (do not build it without the owner's approval).
- **No Google-only dependencies**: no Firebase, no Play Services, no FCM. The
  Android build must work on de-Googled phones.
- **No analytics or tracking SDKs.**
- **Never handle secrets.** Never ask for, print, store or commit signing
  keys, keystores, API tokens or Nostr private keys (`nsec`). Zapstore
  signing uses the owner's own signer/bunker or an environment variable the
  owner sets themselves.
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
  "coming soon" features; tips on iOS must use In-App Purchase.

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
