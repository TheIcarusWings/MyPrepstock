# Release runbook: Apple App Store (iOS)

The single list of steps from an Apple account to an app on the App Store. Do the sections in
order; each step says who does it.

**Legend:**
- **[YOU]**: only the owner can do it (needs your Apple account, Mac, money or legal answers).
- **[CLAUDE]**: prepared or done in the repo by Claude sessions.
- **[BOTH]**: Claude prepares it and you click or confirm.

Nothing in this runbook needs a secret in the repository. Signing happens inside Xcode with your
own Apple account; the repo never contains a Team ID, certificate, provisioning profile or key.

Sources and dates: [`../plan/research-2026-11.md`](../plan/research-2026-11.md) §3 and §7. The
paste-ready texts are in [`app-store-metadata/`](app-store-metadata/README.md); the questionnaire
answers are in [`app-privacy-answers.md`](app-privacy-answers.md).

## What is already in the repo **[CLAUDE]**

| Item | Where | Value |
|---|---|---|
| Bundle ID | `project.pbxproj` (`PRODUCT_BUNDLE_IDENTIFIER`) | `com.myprepstock.app` |
| Display name | `Info.plist` (`CFBundleDisplayName`) | MyPrepstock |
| Version / build | `project.pbxproj` (`MARKETING_VERSION`, `CURRENT_PROJECT_VERSION`) | 1.0.0 / 1 (section I) |
| Deployment target | `project.pbxproj`, `CapApp-SPM/Package.swift` | iOS 15.0 |
| Device family | `project.pbxproj` (`TARGETED_DEVICE_FAMILY`) | **1 = iPhone only** (item B.6) |
| Orientation | `Info.plist` (`UISupportedInterfaceOrientations`) | portrait |
| Signing | `project.pbxproj` (`CODE_SIGN_STYLE`) | Automatic, **no team set** (you choose it in D.4) |
| Privacy manifest | `App/PrivacyInfo.xcprivacy`, in the App target's Copy Bundle Resources | no tracking, no collected data, one required-reason API (section H) |
| Encryption | `Info.plist` | `ITSAppUsesNonExemptEncryption = NO` (standard HTTPS only) |
| Usage strings | `Info.plist`, `en.lproj/` and `pt-PT.lproj/InfoPlist.strings` | camera only, all ten languages (notifications need none) |
| Languages | `Info.plist` (`CFBundleLocalizations`), project known regions | all ten (section G) |
| App icon, launch screen | `App/Assets.xcassets`, `Base.lproj/LaunchScreen.storyboard` | T23 |
| Tip products (local test file) | `App/Tips.storekit` | section F |
| Screenshots | `docs/release/screenshots/ios/<code>/` | 6.9" (1320 × 2868), six per language, all ten languages (T34); overview in `docs/release/screenshots/review-sheet-ios.png` |
| Store texts | `docs/release/app-store-metadata/` | all ten languages (T34) |

## A. Apple account and agreements (once)

1. **[YOU]** Check that your Mac runs **Xcode 26** or later: App Store uploads have required the
   Xcode 26 / iOS 26 SDK since 28 Apr 2026. Install Xcode from the Mac App Store and open it once
   so it installs its components and an iOS 26 simulator.
2. **[YOU]** Confirm your **Apple Developer Program** membership is active
   (https://developer.apple.com/account → Membership). Your Team ID is shown there; it is not a
   secret, but it stays out of the repo (D.4).
3. **[YOU]** In Xcode → Settings → **Accounts**, add your Apple Account so Xcode can sign with
   your team.
4. **[YOU]** App Store Connect → **Business**: accept the **Paid Apps agreement** and fill in bank
   and tax details. The app is free, but the In-App Purchase tip jar needs this agreement, and the
   IAP products cannot be submitted without it.
5. **[YOU]** App Store Connect → **Business** (or the app's **App Information**): answer the
   **EU Digital Services Act trader status**. Apple requires it before the app can be offered in
   EU storefronts. If you declare yourself a trader, your address, phone and email are shown on
   the product page in the EU. This is a legal decision for you; if unsure, ask before submitting.

## B. App record (once)

1. **[YOU]** If `com.myprepstock.app` is not offered in the next step: Certificates, Identifiers &
   Profiles → **Identifiers** → **+** → App IDs → App → Bundle ID **Explicit**
   `com.myprepstock.app`, description "MyPrepstock". In-App Purchase is enabled by default; add no
   other capability (no Push Notifications: reminders are local).
2. **[YOU]** App Store Connect → Apps → **+** → New App:
   - Platform: **iOS**
   - Name: **MyPrepstock** (if the name is taken, tell Claude; the subtitle carries the keywords)
   - Primary language: **English (U.K.)** or **English (U.S.)**, your choice
   - Bundle ID: `com.myprepstock.app`
   - SKU: `myprepstock-ios`
   - User Access: Full Access
3. **[YOU]** App Information:
   - Category: primary **Utilities**, secondary **Lifestyle**.
   - Content Rights: **Yes, contains third-party content; Yes, I have the rights**
     ([`app-privacy-answers.md`](app-privacy-answers.md) section 5).
   - Age Rating: section C, step 6.
   - Add the localisation **Portuguese (Portugal)** (language menu at the top right) so section C
     can fill it.
4. **[YOU]** Pricing and Availability: **Free**; availability: all countries and regions, or your
   choice.
5. **[YOU]** Create the three **tip products** exactly as in [section F](#f-tip-jar-in-app-purchases-t21).
   You choose the prices.
6. **[BOTH]** Device family. **Recommendation, already set: iPhone only for v1**
   (`TARGETED_DEVICE_FAMILY = 1`). An iPad build would need its own 13" iPad screenshots and a
   layout review on large screens, and Apple reviews iPad layout for any app that supports it.
   iPhone-only apps still install on iPads in an iPhone-sized window. **To reverse it:** Xcode →
   App target → General → **Supported Destinations** → **+** → iPad (this sets "1,2"), then ask
   Claude for an iPad layout pass and 13" screenshots before submitting. Once a version supporting
   iPad is live, later versions cannot drop iPad again, so start with iPhone only unless you are
   sure.

## C. Store listing (Claude drafts, you paste)

Texts: [`app-store-metadata/`](app-store-metadata/README.md). Paste each file's content into the
field named in that README. Do it once per language: ten in all (the folder to App Store Connect
language mapping is in that README: `en`, `pt-PT`, `es-ES`, `fr-FR`, `de-DE`, `it`, `pl`, `ru`, `ja`,
`zh-Hans`). In App Store Connect add each language first (language menu at the top right of the
version page), then paste. The eight translations other than English and Portuguese say "community
review welcome" in their description. `ru` deliberately does not mention tips (Apple's tip jar may not
work for users in Russia).

1. **[CLAUDE]** Drafts in all ten languages (review notes in English only): name, subtitle,
   promotional text, description, keywords, What's New. Limits checked with `npm run check:store-metadata` in `app/`.
2. **[YOU]** Read the drafts once. Change anything that does not sound like you; then run the check
   again (or ask Claude to).
3. **[YOU]** On the version page (iOS App → 1.0 Prepare for Submission), for each language:
   - **Screenshots:** iPhone **6.9" Display**: upload the six files of
     `docs/release/screenshots/ios/<code>/`, where `<code>` is the same folder name as the language's
     texts (`en`, `pt-PT`, `es-ES`, `fr-FR`, `de-DE`, `it`, `pl`, `ru`, `ja`, `zh-Hans`), in file-name order
     (01 to 06: dashboard, expiring, go-bag, item, label check, privacy). Look at
     `docs/release/screenshots/review-sheet-ios.png` first: it shows all ten sets side by side.
     The captions are in `app/scripts/store-captions.json` and the sample product names in
     `app/tests/fixtures/store/names.json`, if a word needs correcting. Smaller iPhone
     sizes are scaled from these. No iPad screenshots (iPhone only). Regenerate with
     `npm run store:screenshots` in `app/` if the UI changes.
   - **Promotional Text, Description, Keywords, Support URL, Marketing URL:** from the language's
     folder (`promotional-text.txt`, `description.txt`, `keywords.txt`, `urls.txt`).
   - **What's New:** not shown for a first version; keep `whats-new.txt` for 1.0.1.
4. **[YOU]** App Information, for each language: **Name** (`name.txt`), **Subtitle**
   (`subtitle.txt`), and **Privacy Policy URL** (`urls.txt`).
   Check first that the privacy policy (`https://myprepstock.com/privacy` and `/pt/privacy`, `/es/privacy`
   and so on for each language) and
   support pages are live and say what [`app-privacy-answers.md`](app-privacy-answers.md) says.
5. **[YOU]** **App Privacy:** answer exactly as in
   [`app-privacy-answers.md`](app-privacy-answers.md) section 1 → **"Data Not Collected"**, then
   Publish. This is right for v1 only. The label changes when sync ships (ADR-0010 decision 9,
   amended by ADR-0011): see section K.
6. **[YOU]** **Age Rating** (App Information → Age Rating → Edit). Expected result: **4+**.
   - Every content question (violence, horror, mature or suggestive themes, profanity, alcohol,
     tobacco or drugs, simulated gambling, sexual content or nudity): **None**.
   - Medical or treatment information: **None** (the app counts supplies; it gives no medical
     advice). Health or wellness topics: **No**.
   - Contests: **No**. Real-money gambling: **No**. Loot boxes: **No**.
   - Unrestricted web access: **No** (links open Safari; there is no in-app browser).
   - User-generated content: **No**. Messaging or chat: **No**. Advertising: **No**.
   - Parental controls: **No**. Age assurance: **No**.
   - Made for Kids: **No**.
   If App Store Connect shows a question not listed here, answer it from these facts: no account,
   no network content except product names from Open Food Facts, no communication between users,
   no ads; then tell Claude so this list can be updated.
7. **[YOU]** **App Review Information:** sign-in required **off** (no account); contact name, phone
   and email: yours (Apple only); **Notes:** paste `app-store-metadata/review-notes.txt`.
8. **[YOU]** **Version Release:** choose manual or automatic release after approval.
9. **Account deletion:** not applicable, because v1 has no accounts. If sync accounts arrive in v2,
   in-app account deletion becomes mandatory.

## D. Build, archive and upload (Xcode 26)

On your Mac, from the repository root, on the commit you want to ship:

```sh
cd app
npm ci                 # exact dependencies from package-lock.json
npm run build          # production web build into app/dist
npx cap sync ios       # copies dist into the iOS app and regenerates the plugin packages
npx cap open ios       # opens ios/App/App.xcodeproj in Xcode
```

1. **[YOU]** Run the commands above. `npm run build` must be the production build (no test flags);
   it ships all ten languages (section G).
2. **[YOU]** Wait for Xcode to finish "Resolving Package Graph". If it fails: File → Packages →
   **Reset Package Caches**. If it reports "Missing package product 'CordovaPluginPurchase'", run
   `npx cap sync ios` again.
3. **[YOU]** Select the **App** project → **App** target → **General**:
   - Identity: Display Name **MyPrepstock**, Bundle Identifier `com.myprepstock.app`,
     **Version 1.0.0**, **Build** 1 for the first upload. Every later upload needs a higher Build
     number (section I).
   - Supported Destinations: **iPhone** only (B.6). Minimum Deployments: iOS 15.0.
4. **[YOU]** **Signing & Capabilities** → **All**:
   - Keep **Automatically manage signing** ticked.
   - **Team:** choose your team from the menu. Xcode creates the certificate and the App Store
     profile for you.
   - **+ Capability → In-App Purchase** if it is not already listed.
   - Do not add Push Notifications, Background Modes or any other capability.
   - Xcode writes your team into `project.pbxproj` as `DEVELOPMENT_TEAM = …`. **Do not commit that
     line**: before committing, run `git diff app/ios/App/App.xcodeproj/project.pbxproj` and drop
     it (`git checkout -p` on that file), so the repo stays free of account details.
5. **[YOU]** Check (once per release) in the Project navigator that `PrivacyInfo.xcprivacy` is
   listed under **App** and that, in its File inspector, **Target Membership → App** is ticked.
6. **[YOU]** Set the run destination (top bar) to **Any iOS Device (arm64)**.
7. **[YOU]** **Product → Archive.** When it finishes the Organizer opens with the new archive.
   - Optional but useful: **Validate App** first; it catches icon, plist and privacy-manifest
     problems before upload.
8. **[YOU]** **Distribute App → App Store Connect → Distribute** (Xcode 26 shows "App Store
   Connect" as the first option; choose it, not "TestFlight Internal Only", so the build can also
   be submitted for review). Keep the defaults (upload symbols on, automatic signing). Xcode
   uploads the build.
9. **[YOU]** After a few minutes the build appears in App Store Connect → TestFlight as
   "Processing", then "Ready to Submit" / "Ready to Test". No export-compliance question appears,
   because `ITSAppUsesNonExemptEncryption = NO`
   ([`app-privacy-answers.md`](app-privacy-answers.md) section 4). If Apple emails "ITMS-91053:
   Missing API declaration" or a similar privacy-manifest warning, forward it to Claude.

## E. TestFlight, then submit

1. **[YOU]** TestFlight → Internal Testing → add yourself as a tester; install the TestFlight app on
   your iPhone and install the build.
2. **[YOU]** Run the iPhone column of [`test-matrix.md`](test-matrix.md) on that build: offline use,
   scanning, reminders, export and print, and the tip jar (TestFlight purchases are sandbox and
   free; section F.3). Report anything odd to Claude.
3. **[YOU]** Version page → **Build** → **+** → choose the tested build.
4. **[YOU]** Version page → **In-App Purchases and Subscriptions** → **+** → select the three
   tips. They must go with this first version.
5. **[YOU]** Check sections C.3 to C.8 are filled for both languages, then **Add for Review** →
   **Submit for Review**.
6. **[YOU]** Reply to any message from App Review in App Store Connect; Claude can draft the replies.
7. **[YOU]** After approval: release (manual) or wait (automatic).

## F. Tip jar In-App Purchases (T21)

The app's tip jar (`app/src/services/purchases/`, `docs/architecture.md` §10.7) asks the App Store
for exactly these three product ids. A product whose id differs by one character never appears in
the app. Tips unlock nothing: there is no entitlement, no restore button and no receipt server.

The tip jar stays for good, next to the paid sync plans of section K (ADR-0011 D12). Tips never
unlock anything and never appear in the subscription group.

### F.1 Create the three consumables in App Store Connect **[YOU]**

App Store Connect → Apps → MyPrepstock → **Monetization → In-App Purchases** → **+**. For each row
below choose type **Consumable**, then fill in the fields.

| Product ID (exact) | Reference name | Price |
|---|---|---|
| `com.myprepstock.app.tip.small` | Tip small | chosen by the owner |
| `com.myprepstock.app.tip.medium` | Tip medium | chosen by the owner |
| `com.myprepstock.app.tip.large` | Tip large | chosen by the owner |

Prices: pick a price point per product under **Price Schedule** (base country first; Apple converts
the others). The app never contains a price: it shows the localised price StoreKit returns.

**App Store localisations** (display name ≤ 30 characters, description ≤ 45 characters). Add both
languages to each product:

| Product | Language | Display name | Description |
|---|---|---|---|
| tip.small | English (U.K. and/or U.S.) | Small tip | A small thank-you. Unlocks nothing. |
| tip.small | Portuguese (Portugal) | Gorjeta pequena | Um pequeno obrigado. Não desbloqueia nada. |
| tip.medium | English | Medium tip | Helps cover a month of developer fees. |
| tip.medium | Portuguese (Portugal) | Gorjeta média | Ajuda a pagar um mês de taxas. |
| tip.large | English | Large tip | A very generous tip. Thank you! |
| tip.large | Portuguese (Portugal) | Gorjeta grande | Uma gorjeta muito generosa. Obrigado! |

If App Store Connect rejects a description as too long, shorten it there and tell Claude so the
`Tips.storekit` file can match.

**Review information** for each product:
- **Screenshot:** the Support sheet with the prices loaded. Take it on a device or simulator with
  the StoreKit configuration file (F.2) or a sandbox account (F.3): Settings → Support MyPrepstock.
  The review screenshot may show the placeholder prices of `Tips.storekit`. A reference layout is in
  `app/tests/screenshots/t21/support-prices.png` (390 × 844; Apple asks for at least 640 × 920, so
  use a device or simulator capture, not this file).
- **Review notes:** "Optional tip. A consumable that unlocks nothing; every feature of the app is
  free. Reached from Settings → About → Support MyPrepstock."

Leave **Family Sharing** off (consumables cannot be shared). Leave the products in "Ready to Submit"
and attach all three to the first app version when you submit it (E.4). Requirements before they can
be submitted: the Paid Apps agreement (A.4) and the **In-App Purchase** capability in Xcode (D.4).

### F.2 Test locally with the StoreKit configuration file (no App Store Connect needed)

`app/ios/App/App/Tips.storekit` declares the same three consumables with placeholder prices
(0.99, 2.99, 5.99 USD) and the EN/PT names above. Xcode serves them on the simulator or a device
connected to Xcode; no Apple account, no sandbox tester, no money.

1. `cd app && npm ci && npm run build && npx cap sync ios && npx cap open ios`.
2. In Xcode's Project navigator, if `Tips.storekit` is not listed under **App**: File → Add Files to
   "App"… → select `App/Tips.storekit`, and **untick every target** in "Add to targets" (it must not
   ship inside the app).
3. Product → Scheme → **Edit Scheme…** → Run → **Options** → **StoreKit Configuration**: choose
   `Tips.storekit`. (This setting lives in your local scheme; do not commit it unless you want every
   developer's runs to use the local store.)
4. Run the app → Settings → **Support MyPrepstock**. Expect the three tiers with $0.99 / $2.99 /
   $5.99 (formatted for the simulator's region).
5. Buy each tier → the system sheet → confirm → "Thank you!". Then Debug → StoreKit → **Manage
   Transactions…**: each purchase is listed and marked **finished**, never "pending".
6. Failure and Ask to Buy, from Xcode with `Tips.storekit` open in the editor:
   - Editor → **Fail Transactions** (or the "Fail Transactions" option in the file's settings) →
     buy → expect "The purchase did not go through. You were not charged."
   - Editor → **Enable Ask to Buy** → buy → expect "Waiting for approval"; approve it in Manage
     Transactions → it is finished on its own (the sheet does not change; nothing unlocks).
   - Cancel on the system sheet → nothing is shown.
7. Turn the scheme option back to **None** before testing against the real App Store (F.3).

### F.3 Test against the App Store sandbox

1. App Store Connect → **Users and Access → Sandbox → Test Accounts** → **+**: create a tester
   with an email address you control that is not an Apple Account already. Not a secret: it is a
   test account, but keep its password to yourself.
2. On the iPhone: Settings → Developer → **Sandbox Apple Account** (iOS 18+; older iOS: Settings →
   App Store → Sandbox Account) → sign in with the tester.
3. Install a build from Xcode (scheme StoreKit Configuration **None**) or from TestFlight
   (TestFlight purchases are always sandbox and free).
4. Run the "Tip jar" rows of [`test-matrix.md`](test-matrix.md) and record the results there.

## G. Languages

The app ships the languages the production build offers: **all ten** (`en`, `pt-PT`, `es`, `fr`,
`de`, `it`, `pl`, `ru`, `ja`, `zh-Hans`; `docs/architecture.md` §14.1). iOS is told the same list:

- `Info.plist` → `CFBundleLocalizations`: all ten codes.
- Project → Info → Localizations (`knownRegions` in `project.pbxproj`): English (development
  language), Base, Portuguese (Portugal), Spanish, French, German, Italian, Polish, Russian,
  Japanese, Chinese (Simplified).
- `<code>.lproj/InfoPlist.strings` for each of the ten: the camera usage text in each language.

This list matters beyond the App Store page: iOS picks the app's language from it, and the
WebView's `navigator.language` (which the app uses to detect the language) follows that choice. A
language missing here falls back to English on the device even if the web build contains it.

**Adding a further language** **[CLAUDE]**, in one change, for each new code (items 1 to 5 are done for the ten above;
item 6, adding the localisations in App Store Connect, is yours):

1. Nothing to set when the code is in `LANGUAGE_CODES`: the `VITE_LANGS` default offers every
   language that is translated (§14.5 item 4).
2. Create `app/ios/App/App/<code>.lproj/InfoPlist.strings` with the translated
   `NSCameraUsageDescription` (same key and comment style as the `pt-PT` file).
3. `project.pbxproj`: add a `PBXFileReference` for it (name `<code>`, path
   `<code>.lproj/InfoPlist.strings`) to the `InfoPlist.strings` variant group, and add the code
   to `knownRegions` (quoted if it contains a hyphen). In Xcode the same is: Project → Info →
   Localizations → **+**, tick only `InfoPlist.strings`.
4. `Info.plist` → `CFBundleLocalizations`: add the code.
5. `docs/release/app-store-metadata/<App Store Connect code>/` with the six text files and `urls.txt`
   (add the code to `REQUIRED_LOCALES` in `app/scripts/check-store-metadata.mjs`), then
   `npm run check:store-metadata`; screenshots in `docs/release/screenshots/ios/<code>/`.
6. **[YOU]** Add the localisation in App Store Connect (Spanish (Spain), French, German, Italian,
   Polish, Russian, Japanese, Chinese (Simplified)) and paste the texts and screenshots.

## H. Privacy manifest: required-reason APIs

`app/ios/App/App/PrivacyInfo.xcprivacy` declares:

| Key | Value | Why |
|---|---|---|
| `NSPrivacyTracking` | false | No tracking, no ATT prompt. |
| `NSPrivacyTrackingDomains` | empty | No domain is contacted for tracking. |
| `NSPrivacyCollectedDataTypes` | empty | Matches "Data Not Collected" ([`app-privacy-answers.md`](app-privacy-answers.md)). |
| `NSPrivacyAccessedAPITypes` | File timestamp, reason **C617.1** | See below. |

**Declared: File timestamp APIs (`NSPrivacyAccessedAPICategoryFileTimestamp`), reason `C617.1`**
("access the timestamps, size, or other metadata of files inside the app container, app group
container, or the app's CloudKit container"). The automatic safety copy (`docs/architecture.md`
§10.4) lists its snapshot files in the app's own Documents folder with `Filesystem.readdir`, which
returns each file's size and modification time. `@capacitor/filesystem` 8.1.5 does this through its
dependency `ion-ios-filesystem` 2.0.1, which calls `FileManager.attributesOfItem(atPath:)`. Only
files inside the app container are read; no timestamp leaves the device. Neither package ships a
privacy manifest (checked: neither contains a `PrivacyInfo.xcprivacy`), so the app declares it.

**Not declared, because nothing in the app uses them:**

| Category | Why not |
|---|---|
| User defaults (`CA92.1`) | The app does not use `@capacitor/preferences`; settings live in IndexedDB. No `UserDefaults` / `NSUserDefaults` call in the app's Swift code, in the seven Capacitor plugins in use (app, filesystem, haptics, local-notifications, share, splash-screen, status-bar), in `ion-ios-filesystem`, or in `cordova-plugin-purchase`. |
| System boot time | No `systemUptime` / `mach_absolute_time` call. |
| Disk space | No free-space query (`volumeAvailableCapacity…`, `NSFileSystemFreeSize`). |
| Active keyboards | Not used. |

**Manifests shipped by dependencies:** Capacitor itself ships two manifests
(`Capacitor/PrivacyInfo.xcprivacy` and `CapacitorCordova/PrivacyInfo.xcprivacy`, both with no
tracking, no collected data and no required-reason APIs); they are bundled with the Capacitor
framework and are not duplicated here. No plugin in use ships its own. None of the dependencies is
on Apple's list of commonly used third-party SDKs that need a signed manifest.

**Re-check when a native plugin is added or updated** **[CLAUDE]**, from `app/` after `npm ci`:

```sh
find node_modules/@capacitor node_modules/cordova-plugin-purchase -name PrivacyInfo.xcprivacy
grep -rnE "UserDefaults|attributesOfItem|creationDate|modificationDate|systemUptime|mach_absolute_time|volumeAvailableCapacity|NSFileSystemFreeSize|activeInputModes" \
  ios/App/App node_modules/@capacitor/*/ios node_modules/cordova-plugin-purchase/src/ios
```

Remote Swift packages (such as `ion-ios-filesystem`) are not in `node_modules`: after Xcode resolves
the packages, search `~/Library/Developer/Xcode/DerivedData/App-*/SourcePackages/checkouts/` the
same way. Add a category to the manifest only for an API that is really called, with Apple's
reason code for that use.

## I. Version and build numbers

- **Version** (`MARKETING_VERSION`, "Version" in Xcode): `1.0.0` for the first release. It is
  what the App Store shows.
- **Build** (`CURRENT_PROJECT_VERSION`, "Build" in Xcode): `1` for the first upload. Every upload
  to App Store Connect needs a build number higher than the previous one for that version; a
  rejected or replaced build also needs a new number.
- **Release scripts (T26):** `app/scripts/version.mjs` is **not on `main` yet**. When T26 lands, the
  version comes from `app/package.json` (currently `0.1.0`, to be set to `1.0.0` for the release)
  and the script should also write `MARKETING_VERSION` and `CURRENT_PROJECT_VERSION` in
  `project.pbxproj`. Until then, set both in Xcode (D.3) and commit that change (it holds no account
  details).

## J. Every later release

1. **[CLAUDE]** Bumps the version (section I), updates the changelog, drafts What's New
   (`whats-new.txt` in each language) and re-runs `npm run check:store-metadata`.
2. **[CLAUDE]** Re-checks the privacy manifest (section H) and the privacy answers
   ([`app-privacy-answers.md`](app-privacy-answers.md) section 6) whenever a plugin or a network
   feature changes.
3. **[YOU]** App Store Connect → **+ Version** → the new version number; paste What's New.
4. **[YOU]** Section D (build, archive, upload with a higher build number), then section E steps
   1 to 3 and 5 to 7 (TestFlight, choose the build, submit).

## K. Subscriptions for the sync release (1.x), not v1

**Nothing in this section applies to v1.** v1 has no subscriptions, no sync and no account, and
every v1 feature is free ([ADR-0011](../adr/0011-monetization.md) D1). Do not create these
products, change the privacy answers or add the metadata below until the sync release is built
and working end to end: the paid feature must be fully usable when submitted, with no "coming
soon" (guidelines 2.1 and 4.2). The sync design is in [`../sync/spec.md`](../sync/spec.md) and
[`../design/sync-screens.md`](../design/sync-screens.md).

### K.1 App Privacy label changes **[YOU]**

Before the first sync build is submitted, re-answer App Privacy
([`app-privacy-answers.md`](app-privacy-answers.md)). ADR-0010 decision 9 and ADR-0011 section 5
expect **"Data Not Linked to You: User Content"** for households that turn sync on, plus
**Purchases** (handled by Apple). Update `PrivacyInfo.xcprivacy` (section H) to match. The
website privacy policy gets its sync, Stripe and BTCPay sections in the same release; it says
today only that paid sync is planned.
TODO(owner): confirm the final label answers and the encryption export-compliance answer at the
first sync build (ADR-0010 decision 12).

### K.2 Subscription products **[YOU]**

One subscription group, auto-renewable, created in App Store Connect (ADR-0011 task 4):

| Product id | Plan | Period | Introductory offer | Indicative price (ADR-0011 section 3) |
|---|---|---|---|---|
| `com.myprepstock.app.sync.personal.yearly` | Personal | 1 year | **14 days free** | €19.99 |
| `com.myprepstock.app.sync.personal.monthly` | Personal | 1 month | none | €2.99 |
| `com.myprepstock.app.sync.family.yearly` | Family | 1 year | none until Family ships | €32.99 |
| `com.myprepstock.app.sync.family.monthly` | Family | 1 month | none until Family ships | €3.99 |

- **Only Personal is on sale in the first sync release** (sync-screens Y 12 question 1): selling
  Family before invites exist would be a paid "coming soon". Create or submit the two Family
  products when family sharing ships, with an upgrade path in the same group.
- **The 14-day introductory offer is on the yearly plan only** (Y 12 question 2). It is a free
  trial offer for new subscribers, shown by StoreKit; the app shows the trial line only when
  the offer is available to that Apple account.
- Prices are the owner's choice and can change before launch; the website card price is the base
  and App Store prices are about 30% higher (D13). TODO(owner): confirm the price points.
- The subscription belongs to the household, not to a device. There is no account: the relay
  checks Apple's signed transaction (ADR-0011 section 4.3).

### K.3 Review rules for subscriptions (guideline 3.1.2)

- **Restore Purchases** is on the purchase screen.
- Price, period and what the plan contains are shown clearly before purchase; the prices come
  from StoreKit.
- **Terms of Use (EULA) and Privacy Policy links** are in the app (purchase screen) and in the
  App Store metadata: Privacy Policy URL in App Information, and the EULA link either as a custom
  EULA or in the description. TODO(owner): the Terms of Use page does not exist yet; ADR-0011
  section 6 lists it among the owner's legal tasks.
- "I have a code" lets a household bought on the website use the app. This is allowed by guideline
  3.1.3(b) only because the same plan is also sold as an In-App Purchase.
- The paid feature works fully at submission. Give App Review a sandbox way to see it in the
  review notes (`review-notes.txt`); never a real code.

### K.4 Website link and prices **[BOTH]**

- **The iOS app does not mention the website price, Bitcoin or the Bitcoin discount** in the app,
  the screenshots, the description or the review notes (guideline 3.1.1; ADR-0011 section 4.1).
- **Storefront rule for the website link (D13):** the link to the website checkout appears only
  on the **US storefront** at launch, if the court ruling that lets apps link out still stands on
  that day (Y 12 question 7), and on **EU storefronts** later, after Apple's link entitlement and
  disclosure sheet are in place. Everywhere else there is no link. The app checks the storefront
  on the device. Check Apple's current terms on the day of submission.
- Android and the web app may show the website prices (Y 12 question 3). Never iOS.

### K.5 Metadata for the sync release

- Add the sync and plan sentences to the descriptions only in the sync release, in all ten
  languages, with the subscription terms (period, renewal, how to cancel) and the EULA and
  privacy links. The v1 texts in [`app-store-metadata/`](app-store-metadata/README.md) say
  nothing about sync, plans or prices, and the `ru` texts still must not mention tips.
- Re-run `npm run check:store-metadata` in `app/` after every edit.
- Screenshots for the plan screens are new work for that release (design by Fable).
