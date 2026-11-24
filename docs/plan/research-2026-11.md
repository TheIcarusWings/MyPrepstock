# MyPrepstock: platform research (as of 2026-11-24)

How this was gathered: npm registry metadata and package tarballs were read directly with `npm view` and `npm pack` on 2026-11-24. GitHub repos were cloned read-only: `zapstore/zsp`, `zapstore/hotbox`, `greenart7c3/Amber`, and `openfoodfacts/openfoodfacts-server` (docs/api only). The rest came from web fetches and searches. This session's network blocked zapstore.dev, capacitorjs.com, openfoodfacts.github.io, vercel.com and community.vercel.com, so for those sites I used the source repos or search-engine excerpts instead. Each such case is flagged below.

---

## 1. Zapstore publishing (most important)

**Recommendation:** use `zsp` v2. Run the interactive wizard once, by hand, to create the C1 certificate proof. When it asks how future releases should be published, choose "Let Zapstore publish them for you". Then publish signed APKs as GitHub release assets with a committed `zapstore.yaml`, and no Nostr secret ever goes into CI. Sign Nostr events with a NIP-46 bunker (Amber, or Zapstore's `hotbox`), never with a pasted nsec.

### CLI name, install, version
- **Name:** `zsp` ("Zapstore Android app publishing tool"). It replaces the older `zapstore-cli` / `zapstore publish` flow that older blog posts and Nostr notes still describe.
- **Install:** download a binary from https://github.com/zapstore/zsp/releases, or run `go install github.com/zapstore/zsp/v2/cmd/zsp@latest`.
- **Version:** latest tag **v2.0.1**, tagged 2026-11-02. v2.0.0 was tagged 2026-10-26. Repo HEAD is a10cd7a, committed 2026-11-17. Licence MIT.
- **Docs:** the repo's README says "The skill is the documentation". It means `SKILL.md`, printed by `zsp skill`.
- Source: https://github.com/zapstore/zsp (README.md, SKILL.md, `internal/help/help.go`, `cmd/zsp/wizard.go`, read at commit a10cd7a). zapstore.dev/docs was unreachable from this session.

### Config file: `zapstore.yaml`
This is the canonical file in the project directory. `repository` or `release_source` is required. The docs say not to write `changelog`, `pubkey` or `communities`: "they have no effect".

Minimal annotated example for an APK attached to GitHub releases (all field names come from SKILL.md):

```yaml
repository: https://github.com/<you>/myprepstock   # source forge URL (or NIP-34 naddr)
release_source: https://github.com/<you>/myprepstock  # forge URL => zsp/indexer reads GitHub Releases
match: 'myprepstock-.*\.apk$'          # optional regex on asset names (use if >1 APK per release)
release_filter: '^v[0-9]+\.[0-9]+\.[0-9]+$'  # optional regex on release tags

name: MyPrepstock
summary: Offline household emergency-supplies tracker
description: |
  Longer **Markdown** description.
license: GPL-3.0-only                  # SPDX id
website: https://myprepstock.example
tags: [preparedness, inventory]
icon: ./assets/icon.png                # optional; otherwise extracted from the APK
images:                                # screenshots
  - ./fastlane/metadata/android/en-US/images/phoneScreenshots/1.png
release_notes: ./CHANGELOG.md          # Keep-a-Changelog: only this version's section is used
metadata_sources: [fastlane, github]   # omit for default; [] = none; playstore/fdroid are opt-in
```

Other fields, from SKILL.md:
- `prerelease_channel` selects prerelease source releases.
- `channel` is the NIP-82 channel; omit it for `main`.
- `supported_nips`, `min_allowed_version` and `min_allowed_version_code` are also available.
- A `release_source` mapping (`type: github|gitlab|gitea|fdroid|local`, `asset_url` containing `{version}`) is for self-hosted forges.

### Signing (Nostr events)
- **`SIGN_WITH`** is read from the environment or from a `.env` file in the working directory. It accepts `nsec1…` or `bunker://<signer-pubkey>?relay=…&secret=…` (`internal/nostr/signer.go`: "must be nsec1... or bunker://..."). zsp treats it as a secret and redacts it from all output. The help text says "An npub cannot publish". (The older zapstore-cli also accepted NIP-07 and npub-and-pipe; zsp v2 does not.)
- **The wizard won't take a pasted nsec.** Its signer choice is "Paste a bunker:// URL (recommended)" or "Use an nsec from .env". It can save the bunker URL to `.env` and adds `.env` to `.gitignore` when it does.
- **Amber** (https://github.com/greenart7c3/Amber, README checked 2026-11-24, tags at v7.0.0-pre5) describes itself as a NIP-46 signer on Android and on desktop (Windows, macOS, Linux). Create a bunker connection in Amber, copy its `bunker://` URL, and paste it into the `zsp` wizard or into `SIGN_WITH`. The nsec stays in Amber.
- **`hotbox`** (https://github.com/zapstore/hotbox, v0.1.0) is Zapstore's local vault. It holds the nsec and, optionally, the Android keystore. It prints a bunker URL for zsp, signs APKs through apksigner (`hotbox sign <apk>`), and creates the C1 proof when `HOTBOX_SOCKET` and `HOTBOX_PIN` are set.
- **Other environment variables:**
  - `RELAYS` (default `wss://relay.zapstore.dev`)
  - `BLOSSOM_URL` (default `https://cdn.zapstore.dev`)
  - `GITHUB_TOKEN` (optional, avoids rate limits)
  - `GITLAB_TOKEN` / `GITEA_TOKEN` and their `_HOST` variables
  - `HOTBOX_SOCKET` / `HOTBOX_PIN`

### APK requirements (from the zsp parser and SKILL.md)
- **Release builds only.** Never publish a debug APK.
- **Signing:** the APK must be signed by **exactly one current signer** ("found %d current signers, expected exactly one"). Signing-certificate lineage (key rotation) is checked. `versionCode` must be positive and greater than the published one. A downgrade is refused, and an equal `versionCode` needs `--overwrite-release`.
- **Icon:** must be present in the APK. An adaptive icon needs a foreground that isn't a solid colour.
- **ABI:** the skill publishes **one** APK, `arm64-v8a` or else universal ("Publish no other ABI"). A Capacitor app with no native libraries produces a single universal APK, which is fine. If you add SQLCipher (native `.so` files), a universal APK still works, or you can split per ABI and publish only arm64.
- **Reproducible builds:** not required. There is an optional `--commit <hash>` flag ("Git commit hash for reproducible builds").
- **Screenshots and metadata:** set through `images`, `description` and so on, or pulled from Fastlane / GitHub metadata.
- **Admission policy:** the code references an external "publisher-policy" spec (admission and bans) that isn't in this repo. Whether Zapstore currently whitelists or vets publishers is **unconfirmed**.

### Linking the developer pubkey to the APK certificate (one-time)
- **C1 proof** (NIP-C1): an event, signed with the **APK signing key**, that says "this certificate belongs to this npub". It is valid for **2 years** (`Expiry: "2y"`), and zsp renews it within 30 days of expiry.
- **How to create it:** run `zsp` (the wizard) **yourself**. It finds the APK and asks for the signing keystore, or uses hotbox. It signs the proof message with the certificate key, then signs and publishes the proof event with your Nostr signer. For an app that isn't listed yet, the proof goes out with the first release. The README says: "Do this by hand. Do not give an agent your keystore, password, private key, nsec, or .env."
- **Optional CI delegate:** the wizard can name a separate CI npub as a delegate in the proof. That key can publish releases but "can't change who owns it". Rotate it by re-running `zsp`.

### Step-by-step publish
1. Build and sign the release APK (Gradle signingConfig, `hotbox sign`, or `apksigner`). Attach it to a GitHub Release.
2. Commit `zapstore.yaml` (above).
3. **First time:** run `zsp` and follow the wizard: release source, C1 claim, signer (bunker), publish now. Then choose how future releases arrive.
4. **Later releases:**
   - If you chose "Let Zapstore publish them for you (recommended)", which is offered when the source is public and the Zapstore relay is in `RELAYS`, you just publish the GitHub release.
   - Otherwise, run `zsp check` (read-only) and then `zsp publish -q`.
   - Result status `pending` means the relay accepted the events and is running its own checks.

### GitHub Actions
- **Safest:** let Zapstore's indexer pick up new GitHub releases (above). CI only builds, signs and uploads the APK and needs no Nostr secret.
- **If CI must run `zsp publish -q`:** use a **delegate key** named in your C1 proof, not your main key. Put it in an Actions secret as `SIGN_WITH`, either as that delegate's nsec or as a bunker URL. The wizard notes that a bunker "keeps working on the machine that still has zsp's bunker-keys directory", so a bunker is awkward on ephemeral runners. The APK *keystore* would still have to be in CI if CI also signs the APK; keep that separate.
- I found no official GitHub Action. The help text shows `zsp publish -q` under "Publish from CI/CD".

---

## 2. Barcode scanning without Google

| Plugin (npm) | Version / date | Capacitor | iOS engine | Android engine | Google deps on Android | Licence |
|---|---|---|---|---|---|---|
| `@capacitor/barcode-scanner` (Ionic/OutSystems) | 3.1.4, 2026-11-19 | peer `>=8.0.0` | Apple Vision (OSBarcodeLib 3.0.1), iOS 15+ | `ionbarcode-android` 2.1.1 with a runtime choice of `ZXING` or `MLKIT` | **Always links `com.google.mlkit:barcode-scanning:17.3.0`** (bundled ML Kit) as well as `com.google.zxing:core:3.5.3` | MIT |
| `@capacitor-mlkit/barcode-scanning` (Capawesome) | 8.2.2, 2026-10-31 | peer `>=8.0.0` | Google ML Kit (`GoogleMLKit/BarcodeScanning ~>8.0`, CocoaPods only, no SPM) | ML Kit bundled | `com.google.mlkit:barcode-scanning` **plus `com.google.android.gms:play-services-code-scanner`** (`scan()` needs Play Services) | Apache-2.0 |
| `capacitor-barcode-scanner` (RuedaDeRepuesto) | 8.0.0, 2026-05-05 | `^8.0.0` | AVFoundation | ML Kit 17.3.0 | ML Kit (bundled) | MIT |
| `@capacitor-community/barcode-scanner` | 4.0.1 | peer `^5.0.0` (Cap 5 only) | n/a | n/a | n/a | effectively abandoned for Cap 8 |
| Capawesome "Barcode Scanner" (Insiders, paid sponsorware) | n/a | Cap 8 | AVFoundation + Vision | **unconfirmed** | **unconfirmed** | proprietary/sponsor |
| **`zxing-wasm`** (Sec-ant, ZXing-C++ in WASM) | 3.1.8, 2026-11-24 | web, so any | WASM | WASM | **none** | MIT |
| **`barcode-detector`** (Sec-ant, BarcodeDetector polyfill/ponyfill on zxing-wasm) | 3.2.5, 2026-11-24 | web | WASM | WASM | **none** | MIT |

Sources: npm registry (`npm view`, `npm pack`) on 2026-11-24, reading each package's `android/build.gradle`, podspec, `Package.swift` and README.

- **ML Kit "bundled" vs "unbundled":** `com.google.mlkit:barcode-scanning` is the *bundled* model and runs without Play Services at runtime, but it is a proprietary Google binary. From memory, it also pulls in `play-services-basement`/`tasks` client libraries; I couldn't fetch the POM here because dl.google.com was blocked, so this is **unconfirmed this session**. The *unbundled* variant is `com.google.android.gms:play-services-mlkit-barcode-scanning`, and it **needs** GMS. Either way it fails a "no Google-only dependencies" rule and F-Droid-style scanners.

**getUserMedia inside Capacitor (verified in Capacitor 8.6.2 sources):**
- **Android:** `BridgeWebChromeClient.onPermissionRequest` maps `VIDEO_CAPTURE` to a runtime `CAMERA` permission request and then grants the WebView request. You only need `<uses-permission android:name="android.permission.CAMERA"/>` in the manifest.
- **iOS:** `WebViewDelegationHandler` implements `requestMediaCapturePermissionFor` with `decisionHandler(.grant)`, so there's no second web prompt. You need `NSCameraUsageDescription`. WKWebView getUserMedia has worked since iOS 14.3, below Capacitor 8's iOS 15 floor.
- **Offline caveat:** zxing-wasm by default fetches its ~0.95 MB `.wasm` from **jsDelivr**. For offline use you must bundle it and point `prepareZXingModule({ overrides: { locateFile } })` at the local file (zxing-wasm README).
- **De-Googled caveat:** import the **ponyfill** (`barcode-detector/ponyfill`) rather than the polyfill. Native `BarcodeDetector` in Chrome/WebView on Android is, to my knowledge, backed by Play Services, so it may be missing or broken on de-Googled phones (**unconfirmed this session**). iOS has no native BarcodeDetector.
- **Limits of a WebView scanner:** torch and focus control through `MediaStreamTrack` constraints are limited, especially on iOS. Scanning is somewhat slower than native but fine for EAN/UPC.

**Recommendation:**
- **Android (de-Googled):** use `barcode-detector/ponyfill` (zxing-wasm) inside the WebView with a self-hosted `.wasm`. The same code then runs in the PWA. Avoid every ML Kit plugin. If you later want a native scanner, the safe option is a small custom plugin on `zxing-android-embedded` or `zxing-cpp`'s Android wrapper (Apache-2.0); I found no maintained Cap 8 npm plugin like that (**unconfirmed that none exists**).
- **iOS:** the same WASM path works. If you want a native feel, `@capacitor/barcode-scanner` uses Apple Vision on iOS. Because it links ML Kit on Android, restrict it to iOS with Capacitor's `android.includePlugins` allowlist (see §3).

---

## 3. Capacitor

- **Current stable:** `@capacitor/core` **8.6.2**, published 2026-11-12. 8.0.0 came out 2025-12-08. **Capacitor 9.0.0-rc.0** was published 2026-11-12 (npm `next` tag); its requirements are **unconfirmed**. Source: npm registry.
- **Minimums (Capacitor 8):**
  - iOS **15.0** (`Capacitor.podspec` deployment_target 15.0)
  - Android **minSdk 24** (Android 7.0), compile/target SDK **36** (`@capacitor/android` 8.6.2 `build.gradle`)
  - **Xcode 26.0** minimum, per the capacitorjs.com environment-setup / support-policy pages in search excerpts (capacitorjs.com was blocked for direct fetch)
  - Third-party upgrade guides add Node 22, JDK 21 and Android Studio Otter (capgo.app, capawesome.io); **unconfirmed** against the official site.
- **Choosing plugins per platform:** `capacitor.config` supports `android.includePlugins` / `ios.includePlugins` allowlists (since 3.0.0; checked in `@capacitor/cli` `declarations.d.ts`). This keeps an iOS-only IAP plugin out of the Android build.

| Need | Plugin | Version | Notes |
|---|---|---|---|
| Local notifications | `@capacitor/local-notifications` | 8.3.1 | **Android:** the plugin manifest declares `SCHEDULE_EXACT_ALARM`. Users can revoke it; check with `checkExactNotificationSetting()` and re-schedule on resume. On Android 14+ you may declare `USE_EXACT_ALARM` only if exact alarms are core to the app; for expiry reminders, inexact is acceptable and avoids policy issues. Android 13+ needs the runtime `POST_NOTIFICATIONS` request. **iOS:** an Apple engineer on the developer forums confirms a system limit of **64 pending requests per app**. Schedule only the soonest ≤64 and top them up on app open (https://developer.apple.com/forums/thread/811171). No Google deps. MIT. |
| Filesystem | `@capacitor/filesystem` | 8.1.5 | MIT, no Google deps |
| Share | `@capacitor/share` | 8.0.3 | MIT |
| Preferences (non-secret) | `@capacitor/preferences` | 8.0.1 | MIT; UserDefaults / SharedPreferences |
| Secure storage | `@aparajita/capacitor-secure-storage` | 8.0.1 | iOS Keychain (KeychainSwift), Android Keystore; Android deps are androidx only. MIT. |
| Secure storage (alt) | `capacitor-secure-storage-plugin` | 0.14.2 | Cap 8 peer, androidx only, MIT |
| IAP tip jar | `cordova-plugin-purchase` (CdvPurchase) | 13.20.0 | MIT. No server or account required (receipt validation optional, e.g. iaptic). Its `plugin.xml` adds `com.android.billingclient:billing:9.0.0` on Android, so **exclude it from Android with `android.includePlugins`**. |
| IAP (alt) | `@capgo/native-purchases` | 8.9.17 | MPL-2.0, StoreKit 2. Android `build.gradle` adds Google Play Billing, so exclude on Android the same way. No account needed. |
| IAP (alt) | `@revenuecat/purchases-capacitor` | 14.1.2 | MIT SDK, but **requires a RevenueCat account/server**. Android pulls `purchases-hybrid-common` (Play Billing). Overkill for a tip jar. |

**Recommendation:**
- Use Capacitor 8.6.x now and evaluate 9 after it goes GA.
- For the iOS tip jar, use `cordova-plugin-purchase` or `@capgo/native-purchases` (consumable IAPs) and put the plugin only in `ios.includePlugins`. On Android, link out to donations (Zapstore zaps, Liberapay and so on).

---

## 4. Local database for offline-first

- **IndexedDB with Dexie** (`dexie` 4.4.7, Apache-2.0)
  - *Pros:* one code path for the PWA and Capacitor; mature; `liveQuery` reactivity; small. Dexie Cloud exists (`dexie-cloud-addon` 4.4.16) but is a commercial/hosted service, so it's optional.
  - *Cons:* WebView storage can theoretically be evicted. On iOS, Safari-style eviction rules are less aggressive for app WebViews but not formally guaranteed (**unconfirmed**). Mitigate with `navigator.storage.persist()` and a periodic export-to-file backup (Filesystem/Share).
- **`@capacitor-community/sqlite`** (8.1.1, MIT; Android SQLCipher + androidx Room/security-crypto, no GMS)
  - *Pros:* real SQLite, encryption, durable app-container storage.
  - *Cons:* the web/PWA path depends on `jeep-sqlite` (2.8.0, **last published 2024-08**, looks stale), so you'd maintain two storage backends or use the official `@sqlite.org/sqlite-wasm` (3.54.1, Apache-2.0) with OPFS for the PWA. It also adds native libs per ABI.
- **Sync readiness:** whatever the store, use client-generated UUIDv7 IDs, `updatedAt` / `deletedAt` (soft-delete tombstones), and an append-only change-log table. That is enough for a later last-writer-wins or server-merge sync.
  - CRDT options if needed: `yjs` 13.6.33 (MIT), `@automerge/automerge` 3.5.0 (MIT), `loro-crdt` 1.19.1 (MIT), all active.
  - `@vlcn.io/crsqlite-wasm` was last published 2023-12 and looks dormant.
  - PowerSync (`@powersync/web` 2.7.0) and PGlite/Electric are active but server-oriented.
- **Recommendation:** Dexie with UUIDs, tombstones and a change log, plus JSON export/import. Revisit SQLite only if data volume or encryption needs grow.

---

## 5. Open Food Facts API

Source: `openfoodfacts/openfoodfacts-server` repo, `docs/api/index.md` and `ref-cheatsheet.md`, cloned 2026-11-24 (commit dated 2026-11-24). This is the source of https://openfoodfacts.github.io/openfoodfacts-server/api/.

- **Version:** "**v3** (latest: **v3.6**) – Current – recommended for all new integrations". v2 is "Deprecated – still supported".
  - Barcode lookup: `GET https://world.openfoodfacts.org/api/v3.6/product/{barcode}.json?fields=product_name,brands,quantity,image_front_small_url,…`
  - `/api/v2/product/{barcode}` still works.
  - Note: "`/api/v3/search` is not yet implemented."
- **Staging:** `https://world.openfoodfacts.net`, with basic auth `off`/`off`. The docs ask you to use it while testing.
- **User-Agent:** "always use a custom User-Agent… in the form of `AppName/Version (ContactEmail)`", e.g. `MyPrepstock/1.0 (contact@…)`. Reads need no other authentication.
  - Browsers generally don't let JS `fetch` set `User-Agent` (my note, not in the OFF docs). In Capacitor, use the native HTTP bridge (`CapacitorHttp`) for this call. In the PWA, also send the `app_name` / `app_version` query parameters (**unconfirmed** whether OFF accepts these on reads as identification).
- **Rate limits:** "15 req/min/IP address for all read product queries"; "10 req/min/IP address for all search queries… don't use it for search-as-you-type"; "If your requests come from your users directly (ex: mobile app), the rate limits apply per user." Exceeding them can lead to an IP ban, and global limits return HTTP 503. The docs also ask you to fill in an API-usage form.
- **Licences:** database under **ODbL 1.0**; individual contents under the **Database Contents License 1.0**; product images under **CC BY-SA** (link to 3.0). Attribute "Open Food Facts" with links. Any database you derive and share (e.g. a bundled offline subset) must stay ODbL (share-alike). Data has "no assurances that the data is accurate". Terms: https://world.openfoodfacts.org/terms-of-use.

---

## 6. Vercel Hobby plan

vercel.com was blocked for direct fetch in this session. The quotes below come from search-engine excerpts of https://vercel.com/docs/limits/fair-use-guidelines and https://vercel.com/terms, seen 2026-11-24.
- "Hobby teams are restricted to non-commercial personal use only. All commercial usage of the platform requires either a Pro or Enterprise plan."
- "Commercial usage is defined as any Deployment that is used for the purpose of financial gain of **anyone** involved in any part of the production of the project, including a paid employee or consultant writing the code."
- The guidelines' examples include advertisements, and a note saying "**Asking for donations fall[s] under commercial usage**." A Vercel Community reply (https://community.vercel.com/t/donations-on-the-hobby-plan/50665) reportedly says the opposite. Its author's role and date are **unconfirmed**, and the official docs win.
- Terms: "you shall only use the Services under a Hobby plan for your personal or non-commercial use."
- **Answer:** the site of a free, GPL app that **asks for donations** counts as commercial under Vercel's own written guideline. **Recommendation:** either keep donation links off the Vercel-hosted PWA/site (and get written confirmation from Vercel Support), or host on a donation-neutral free host such as Cloudflare Pages, GitHub Pages or Codeberg Pages, or use Vercel Pro.

---

## 7. Apple

Sources: https://developer.apple.com/app-store/review/guidelines/ ("Last Updated: October 16, 2026", fetched 2026-11-24), https://developer.apple.com/app-store/app-privacy-details/ (fetched 2026-11-24), and https://developer.apple.com/news/upcoming-requirements/.

**(a) Tips and donations**
- 3.1.1: "Apps may use in-app purchase currencies to enable customers to 'tip' the developer or digital content providers in the app." An IAP consumable tip jar is the clean path worldwide.
- 3.1.1(a), US storefront: "These entitlements are not required for developers to include buttons, external links, or other calls to action in their United States storefront apps", and "In all other storefronts, except for the United States storefront, where this prohibition does not apply, apps… may not include buttons, external links, or other calls to action that direct customers to purchasing mechanisms other than in-app purchase."
- So an external donation link is OK in the **US storefront only**. Elsewhere, assume it isn't allowed for an individual developer. That last point is my interpretation: donations to a non-nonprofit developer are treated like tips, and 3.2.2(iv) limits charity fundraising to approved nonprofits.
- **EU:** link-outs need the StoreKit External Purchase Link Entitlement (EU) with Apple commissions. Search excerpts say a 2026 Apple newsroom post set 15% (10% for eligible developers) for link-outs from 2026-10-01; the exact current figures are **unconfirmed**.
- **Recommendation:** IAP consumable tips on iOS; no donation link in the iOS build, or a US-only link if you implement storefront detection.

**(b) Privacy nutrition label**
- "'Collect' refers to transmitting data off the device in a way that allows you and/or your third-party partners to access it for a period longer than what is necessary to service the transmitted request in real time." Also: "Data that is processed only on device is not 'collected'."
- An optional OFF lookup sends only a barcode plus your User-Agent, no identifiers. **Data Not Collected** is defensible if you don't log anything. OFF itself does receive IP addresses and barcodes, so mention this in the privacy policy.
- If you add crash reporting or analytics, that changes.

**(c) Privacy policy and support URL**
- Privacy Policy URL: "(Required)" in App Store Connect. 5.1.1(i): "All apps must include a link to their privacy policy in the App Store Connect metadata field and within the app".
- Support URL: 1.5 says "Make sure your app and its Support URL include an easy way to contact you". Both are required.

**(d) Xcode/SDK minimum**
- Since **April 28, 2026**, uploads must be built with **Xcode 26 or later** using the **iOS 26 SDK** (Apple upcoming-requirements page, via search excerpt).
- The deployment target can stay lower (Capacitor 8 uses iOS 15).
