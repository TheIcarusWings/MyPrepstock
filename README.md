# MyPrepstock

**Household emergency supplies, ready when you need them. Works offline, no account needed.**

MyPrepstock keeps your household's emergency supplies in order: food, water, medicine,
batteries, first aid, pet supplies and anything else you keep for a bad day. It tells you how
many days you are covered for, what is missing, and what to use before it expires.

Everything stays on your device. There is no account, no ads and no tracking, and the app works
fully offline, so it is there when the network is not.

<p align="center">
  <img src="docs/release/screenshots/ios/en/01-dashboard.png" width="200" alt="Dashboard: how many days your water and food cover">
  <img src="docs/release/screenshots/ios/en/02-expiring.png" width="200" alt="Expiring list, oldest batch first">
  <img src="docs/release/screenshots/ios/en/03-go-bag.png" width="200" alt="Go-bag readiness and weight">
</p>

## Get it

| Where | Status |
|---|---|
| **Web app** at [app.myprepstock.com](https://app.myprepstock.com) | Available. Install it from the browser to your home screen. |
| **Your own home server:** Umbrel, StartOS, Synology or any Docker host | Available. See [self-hosting](docs/selfhost/README.md). |
| **Android** through [Zapstore](https://zapstore.dev), no Google Play Services needed | Coming with version 1.0 |
| **iPhone and iPad** on the App Store | Coming with version 1.0 |

More at [myprepstock.com](https://myprepstock.com).

## What it does

**Know where you stand**
- Tell it who lives with you, pets included, and how many days you want to be ready for.
- The dashboard shows how many days your water and food cover, and what is missing to reach
  your target. Daily amounts start from sensible defaults that you can change.

**Add supplies quickly**
- Scan a barcode with the camera. Scanning runs on the device, with no Google services.
- Optionally look up new products on [Open Food Facts](https://world.openfoodfacts.org). Results
  are cached, so a product you have scanned before fills in offline.
- Check a product's size and energy against its label, or read them from a photo of the label.
  The photo is read on your device and not saved.
- Keep several batches of the same product with different expiry dates, in the places you store
  them. Start from a checklist of essentials and see what is still missing.

**Go-bag and car kit**
- Set up bags with their own target in hours, and see how ready each one is and roughly what it
  weighs.

**Rotate before it expires**
- The Expiring list shows what is coming up. Using an item takes the oldest batch first.
- Reminders 90, 30 and 7 days before expiry, refill dates for water you bottle yourself, and a
  regular kit review. Reminders are local notifications scheduled on the device, with no push
  service involved.

**Your data, your file**
- Export a backup file (JSON) or a spreadsheet (CSV), and print an inventory sheet (PDF).

**In ten languages:** English, Portuguese (Portugal), Spanish, French, German, Italian, Polish,
Russian, Japanese and Simplified Chinese. The translations other than English and Portuguese
have not yet been reviewed by native speakers; [corrections are welcome](#contributing).

## Privacy

- **No account, no analytics, no tracking.** Your inventory never leaves your device.
- The app makes only two kinds of request:
  - **Product lookups on Open Food Facts**, while that is switched on in Settings. They send the
    barcode number, the app's language, name and version, and the usual data of a web request.
  - **A one-time download of label-reading data** for some languages. It is a plain file and
    sends nothing about you.
- The self-hosted version contacts no MyPrepstock server at all.
- The Android app works on de-Googled phones: no Firebase, no Play Services.

## Free, and how it is funded

Every feature above is free on every platform and stays free, with your data on your device.
**Sync between your devices and sharing with your family** are planned for after version 1 as
an optional paid service, end-to-end encrypted and still without an account. If you run your
own [Nostr](https://nostr.com) relay, you can sync through it for free. Optional tips are
welcome; they unlock nothing.

## For developers

One codebase: a web app built with [Ionic](https://ionicframework.com), React and Vite,
packaged with [Capacitor](https://capacitorjs.com) for iOS and Android, and served as an
installable PWA. Data lives in IndexedDB ([Dexie](https://dexie.org)).

```sh
cd app
npm ci
npm run dev        # development server
npm test           # unit tests (Vitest)
npm run test:e2e   # end-to-end tests (Playwright)
npm run build      # production build in app/dist
```

Node 22 or later.

MyPrepstock is built by its maintainer with the help of AI coding assistants. Every change is
reviewed and tested before it is merged.

| Folder | What is in it |
|---|---|
| `app/` | The app: web, iOS and Android |
| `site/` | The website, [myprepstock.com](https://myprepstock.com) (Astro) |
| `selfhost/` | The self-hosted image and packages for Umbrel, StartOS and Synology |
| `docs/` | [Architecture](docs/architecture.md), [decision records](docs/adr/README.md), design, release notes |

## Contributing

Bug reports, translation fixes and code are welcome. Please read
[CONTRIBUTING.md](CONTRIBUTING.md) first: contributions are under the project licence plus the
app-store permission, and commits are signed off.

Report a bug or suggest an idea in [GitHub Issues](../../issues), with your platform (iOS,
Android, web or self-hosted), the app version and the steps to reproduce.

## Licence

MyPrepstock is free software under the [GNU General Public License v3.0](LICENSE)
(GPL-3.0-only), with an [additional permission](LICENSE-APPSTORE-EXCEPTION.md) that allows
distribution through app stores such as the Apple App Store, as long as the source stays freely
available.

Product data comes from [Open Food Facts](https://world.openfoodfacts.org), under the
[Open Database License](https://opendatacommons.org/licenses/odbl/1-0/).

The gear photographs in the app and on the website are AI-generated images. They are not under
the GPL; their tool, date, prompts and terms are recorded in
[`NOTICE.txt`](app/src/ui/illustrations/photo-assets/NOTICE.txt) and
[`SOURCES.md`](docs/site/gear-originals/SOURCES.md).
