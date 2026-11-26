# MyPrepstock

**Household emergency supplies, ready when you need them. Works offline, no
account needed.**

MyPrepstock helps you manage your household's emergency supplies: food,
water, medicine, batteries, fuel, first aid, pet supplies and more. It tracks
quantities, storage locations and expiry dates, tells you what to rotate and
when, and shows how many days your household is covered for.

> **Status:** early development. The v1 design is approved; there is no
> release yet.

## Principles

- **Local-first and offline.** All your data lives on your device. Viewing
  your inventory, adding and using items, scanning barcodes, seeing what is
  expiring and getting reminders all work with no internet connection.
- **No account.** You can use the whole app without signing up. Any future
  sync or backup service will be optional.
- **Private by default.** No analytics or tracking. The only data that ever
  leaves the device in v1 is a barcode number sent to
  [Open Food Facts](https://world.openfoodfacts.org) to look up a product
  name, and you can turn that off.
- **Free and open source.** GPL-3.0, supported by donations.
- **De-Googled friendly.** The Android build does not need Google Play
  Services.

## Planned features (v1)

- Onboarding: household size (adults, children, pets), target number of days,
  country guidance preset, language and units.
- Inventory with categories, locations, quantities, units, notes, and several
  batches of the same product with different expiry dates.
- Readiness dashboard: water and food targets shown as "covered for X days",
  with the gaps listed. Default water target 3 L per person per day
  (Portuguese civil protection guidance), configurable.
- Rotation: alerts at 90, 30 and 7 days before expiry, a "use oldest first"
  list, and separate rules for self-filled water containers and sealed
  bottles.
- Local notifications and a full kit review every six months.
- Barcode scanning with product lookup and an offline fallback.
- Export/import file and a printable inventory sheet (PDF).
- English and Portuguese (pt-PT), built so more languages can be added.

## Platforms

One codebase: a web app packaged with [Capacitor](https://capacitorjs.com)
for iOS and Android, and installable as a PWA in the browser. Distribution is
planned through the Apple App Store and
[Zapstore](https://zapstore.dev) (Android).

## Design

The approved v1 design, its decisions and the reference research are in
[`docs/design/`](docs/design/README.md).

## Product data

Product names and nutrition data come from
[Open Food Facts](https://world.openfoodfacts.org), available under the
[Open Database License](https://opendatacommons.org/licenses/odbl/1-0/).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

MyPrepstock is free software, licensed under the
[GNU General Public License v3.0](LICENSE) (GPL-3.0-only), with an
[additional permission](LICENSE-APPSTORE-EXCEPTION.md) that allows
distribution through app stores such as the Apple App Store, as long as the
source stays freely available.

The gear photographs in the app and on the website are AI-generated images.
They are not GPL: they are recorded as generated third-party assets, with the
tool, date, prompts and terms, in
[`app/src/ui/illustrations/photo-assets/NOTICE.txt`](app/src/ui/illustrations/photo-assets/NOTICE.txt)
and [`docs/site/gear-originals/SOURCES.md`](docs/site/gear-originals/SOURCES.md).
