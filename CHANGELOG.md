# Changelog

All notable changes to MyPrepstock are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html). The version comes from
`app/package.json`; the Android `versionCode` is `major × 10000 + minor × 100 + patch`.

When releasing, rename `[Unreleased]` to `[X.Y.Z] - YYYY-MM-DD` and start a new empty
`[Unreleased]` section above it. The GitHub Release notes and Zapstore both use that version's
section.

## [Unreleased]

First version of MyPrepstock: household emergency supplies, offline, with no account.

### Added
- Onboarding: household size (adults, children, pets), days to prepare for, a country guidance
  preset, language and units. Everything can be changed later in Settings.
- Inventory of food, water, medicine, light and power, fuel, pet supplies and more, with
  categories, storage locations, quantities, units, notes, and several batches of the same
  product with different expiry dates.
- Readiness dashboard: how many days your water and food cover, and what is missing.
- Expiring list with "use oldest first", alerts 90, 30 and 7 days before expiry, and refill
  reminders for water containers you fill yourself.
- Local reminders scheduled on the device, plus a full kit review every six months.
- Barcode scanning on the device (no Google services), with an optional product lookup on
  Open Food Facts that is cached and works offline afterwards.
- Export and import (JSON backup and CSV) and a printable inventory sheet (PDF).
- Shopping list worked out from your stock: water and food gaps as whole packs, what has expired
  or expires within 30 days, missing essentials and go-bag kit items, plus your own items. Tick
  items in the shop with the screen kept on, then add what you bought in a few taps. Share it as
  text or print it. Works offline, with no account.
- English and Portuguese (Portugal), with light and dark themes.
- Photographs of the gear on the Welcome screen, the empty states, the kit review and the
  "Added" confirmation. They are bundled with the app and work offline.
- Installable web app (PWA) at app.myprepstock.com.
- Self-hosted packages for Umbrel, StartOS and Synology (Container Manager): the web app served
  from your own home server, with no dependency on any MyPrepstock server.

### Privacy
- No account, no analytics, no tracking. Your data stays on your device. The only network
  request is the optional Open Food Facts lookup of a barcode number, which you can turn off.
- The Android app does not need Google Play Services and works on de-Googled phones.
