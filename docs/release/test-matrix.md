# Manual device test matrix

Results of the manual real-device checks of `docs/architecture.md` §17. The owner runs these on
real hardware; each row records the device, OS version, app build, date and the result. Status is
one of: **not yet run**, **pass**, **fail** (with a note or issue link).

Devices:

- **iPhone:** a real iPhone on the current iOS, plus the oldest supported device available.
- **De-Googled Android:** GrapheneOS or LineageOS without Play Services.

## iOS Simulator run (1 Dec 2026)

Debug build, unsigned (`CODE_SIGNING_ALLOWED=NO`), Xcode 26.6, iPhone 17 Pro simulator on iOS 26.5.
It builds with no errors and no warnings in the app's own Swift files. A simulator is not a device:
the rows below stay "not yet run" for the real iPhone.

| Check | Simulator | Notes |
|---|---|---|
| App starts, onboarding (household, preferences), Dashboard | pass | |
| Add by typing a barcode (Scan → Enter barcode manually), Open Food Facts lookup, check card, expiry, quantity, place | pass | Simulator camera is a test pattern; real decoding needs a device |
| Read from label with a photo from the library (L2, L7 in part) | pass after fixes | Vision returned the lines; the result screen filled 539 kcal per 100 g (matches 2,252 kJ) and 400 g with outlines on the photo. Synthetic label, not a real pack |
| Delete item, then Undo | pass | Reminders cancelled on delete and scheduled again on Undo |
| Add essentials (Torch) | pass | Checklist 0 → 1 of 8 |
| Local notifications permission (N2, N3 in part) | pass | Reminder sheet, then the iOS prompt; allowed → 4 reminders scheduled |

Fixed in this run: `SceneDelegate` created a plain `CAPBridgeViewController`, so the local plugins
(`AppSettings`, `LabelReader`) were never registered and JS got "not implemented on ios"; and
`loadVisionPlugin` resolved a promise with the Capacitor plugin proxy, which never settles, so
"Read from label" spun forever.

Seen, not fixed: with the keyboard up, the "Enter barcode manually" sheet header slides under the
status bar (U6/U7); on the Read from label capture screen the status bar text is dark on the dark
background (U2).

Still needs a real iPhone: camera scanning (S1 to S9), camera permission (P1 to P6, incl. P4 Open
Settings via `AppSettings`), Vision on real label photos (L2, L3, L10), delivery of reminders
(N5 to N12), StoreKit (T1 to T10) and all of U1 to U15.

## Scanning (T14)

| # | Check | Real iPhone | De-Googled Android | Notes |
|---|---|---|---|---|
| S1 | Scan an EAN-13 (for example a Portuguese 560… pack) | not yet run | not yet run | |
| S2 | Scan an EAN-8 | not yet run | not yet run | |
| S3 | Scan a UPC-A (12 digits are kept) | not yet run | not yet run | |
| S4 | Scan a UPC-E (stored as its 12-digit UPC-A form) | not yet run | not yet run | |
| S5 | Time to first decode of a clear EAN-13 after opening Scan, engine preloaded (budget ≤ 1.5 s; camera visible ≤ 1 s) | not yet run | not yet run | |
| S6 | Poor light: a dim kitchen cupboard | not yet run | not yet run | |
| S7 | Torch: button shown only where supported; turns the light on and off | not yet run | not yet run | iOS WebViews may not expose the torch: the button is then hidden |
| S8 | Airplane mode: Scan opens, the engine loads and codes are read; Offline chip/card shown | not yet run | not yet run | |
| S9 | Leaving Scan (other tab, background, lock) releases the camera (indicator off) | not yet run | not yet run | |
| S10 | "Enter barcode manually": bad check digit shows the error and "Use it anyway" | not yet run | not yet run | |
| S11 | No Google: scanning works with no Play Services installed | n/a | not yet run | |
| S12 | Essentials → a line → "Scan its barcode" → scan it → Done; then open Scan from the tab bar and scan another product: its add flow shows no checklist line and the product is not linked | not yet run | not yet run | The iOS tab bar reopens Scan at its last address (review Dec 2026) |
| S13 | Scan stays live while the Dashboard or Inventory under it refreshes (add an item on another screen, come back): the camera preview does not freeze or restart | not yet run | not yet run | The detection callback is read through a ref (PR #64) |
| S14 | A go-bag → "Scan into <bag>" (or the picker's "Scan something else" for the bag) → scan → Done; then open Scan from the tab bar and scan another product: its add flow asks for a place, it does not go into the bag | not yet run | not yet run | Same rule as S12, for `?location=` (review Dec 2026) |

## Camera permission (T14)

| # | Check | Real iPhone | De-Googled Android | Notes |
|---|---|---|---|---|
| P1 | First visit to Scan shows the system prompt over the viewfinder (R1); text in en and pt-PT | not yet run | not yet run | |
| P2 | Allow: the camera starts and codes are read | not yet run | not yet run | |
| P3 | Deny: "Camera access is off", Open Settings, Enter barcode manually (R2) | not yet run | not yet run | |
| P4 | Open Settings opens the app's page in system Settings | not yet run | not yet run | |
| P5 | Re-enable in Settings, return to the app: the camera starts without restarting the app | not yet run | not yet run | |
| P6 | Camera in use by another app shows "The camera is busy" (R3) | not yet run | not yet run | |

## Read from label (ADR-0009)

The container has no Xcode and no camera: the Apple Vision plugin (`ios/App/App/LabelReaderPlugin.swift`)
and the Android downloads were written blind and must be checked here first. The iPhone never downloads
the reading engine (owner decision, 1 Dec 2026). The web engine is
covered end to end (`tests/e2e/label-ocr.spec.ts`).

| # | Check | Real iPhone | De-Googled Android | Notes |
|---|---|---|---|---|
| L1 | The app builds with `LabelReaderPlugin.swift` (Xcode, iOS 15 target); `npx cap sync` lists `@capacitor/file-transfer` for Android only; neither the IPA nor the APK contains a `public/ocr/` folder (`unzip -l app.apk \| grep ocr/`); `node scripts/check-android-deps.mjs` passes | pass (simulator build, 1 Dec 2026, before file-transfer; rebuild to confirm) | not yet run | `scripts/strip-native-ocr.mjs` runs as `capacitor:copy:after`; file-transfer from 1 Dec 2026 |
| L2 | iPhone: "Read from label" opens the camera with no download screen; Vision reads a pt-PT or en label; the values and their outlines match the photo | not yet run | n/a | Vision, accurate level |
| L3 | iPhone on iOS 15 (or the oldest available): a Russian or Japanese label ends on "The label could not be read" saying iOS 16 or later can read it, with "Type it instead"; no download screen ever appears. On iOS 16 or later: Russian, Japanese, Chinese and Polish labels are read by Vision | not yet run | n/a | Owner decision 1 Dec 2026: the iPhone never downloads the engine |
| L4 | Android: first tap shows the size, then progress (the bar moves during a large file); the files land in the app's data folder; airplane mode afterwards: reading still works | n/a | not yet run | Downloads from app.myprepstock.com through `@capacitor/file-transfer` |
| L5 | Android, airplane mode before the first download: the screen says it needs internet once and offers typing | n/a | not yet run | |
| L6 | Android camera: preview, torch, shutter; the frame-guide crop keeps small print readable (a 400 g tin, a 1.5 L bottle) | not yet run | not yet run | |
| L7 | Choose a photo (gallery) instead of the camera | not yet run | not yet run | |
| L8 | Reading time on a mid-range phone (budget: about 3 s; after 10 s "Type it instead" appears; at 15 s it stops) | not yet run | not yet run | |
| L9 | Settings → Delete all data removes the downloaded files (Android: `files/ocr/` gone). If they cannot be removed, the wipe still finishes and Welcome shows a short notice saying so | n/a | not yet run | Review Dec 2026: the failure is reported, not swallowed |
| L10 | Field test: 30 real label photos, `npm run field-test -- <folder> --lang <app language>`; target ≥ 80 % of fields | not yet run | not yet run | Owner's photos, not committed |
| L11 | Android, a fresh install: the very first download ends in the camera, not in "Download failed" (`files/ocr/engine-…/` and `files/ocr/lang-…/` did not exist before) | n/a | not yet run | Review Dec 2026: the Android `downloadFile` does not create the folder; `assets.native.ts` now makes it first |
| L12 | Android: the worker and the core start from the Capacitor file URL (`https://localhost/_capacitor_file_/…/ocr/…`): no MIME or CSP error in `chrome://inspect`, a reading returns values | n/a | not yet run | The worker gets no CSP from a file URL, so also do L13 |
| L13 | Behind a logging proxy (or `adb logcat` with network tracing): the first download asks only `app.myprepstock.com/ocr/…`; a reading afterwards makes no request at all, in particular none to `cdn.jsdelivr.net`. iPhone: reading any label (also Cyrillic) makes no request at all | not yet run | not yet run | tesseract.js keeps CDN defaults in `worker.min.js`; all three paths are always given |
| L14 | Download interrupted: airplane mode at about half, then the app sent to the background for a minute, then back online → "Try again" finishes with only the missing files; no `.part` file is left in `files/ocr/` | n/a | not yet run | |
| L15 | Storage almost full (under 5 MB free): the download ends in "Download failed", the app stays usable, and it succeeds after space is freed | n/a | not yet run | |
| L16 | Low-end Android (2 GB RAM): three readings in a row from the camera and one from a 12 MP or larger gallery photo; the WebView does not reload and the app does not close | n/a | not yet run | A picked photo is scaled to 12 MP at most; the camera asks for up to 3840×2160 |
| L17 | A slow first reading (cold start right after the download): at 15 s the screen says it could not read, even if the engine is still starting; "Try again" then works | not yet run | not yet run | |
| L18 | iPhone 15 or later: pick a 24 MP or 48 MP photo of a label from the library; Vision reads it (not "could not read") | not yet run | n/a | WebKit draws nothing on a canvas above 16.7 MP |
| L19 | iPhone: close the sheet while "Reading…" shows, ten times in a row, then read once more: no crash, the last reading works | not yet run | n/a | The Vision request cannot be cancelled; it ends on its own |
| L20 | iPhone: hold the phone in landscape and upside down while taking the photo: the outlines on the result still sit on the numbers | not yet run | n/a | The photo reaches Vision as upright pixels (`.up`) |
| L21 | Camera permission texts name both uses (barcodes and labels) in every app language; the photo picker needs no photo-library permission prompt | not yet run | not yet run | `NSCameraUsageDescription`, `InfoPlist.strings` |
| L22 | A label that prints the unit first ("Energia kJ 1552 / kcal 366", common on Italian packs): the kcal figure is read, not the kJ one | not yet run | not yet run | Review Dec 2026, `labelText.ts` |
| L23 | Android: install a build whose engine or language folder differs from the one on the phone (or copy an old `files/ocr/engine-…/` folder in with `adb`), open "Read from label": the old folder is gone afterwards, the current files stay, and a reading started at once still works | n/a | not yet run | Review Dec 2026: pruning after an update; the PWA side is covered by unit tests |

## Notifications (T17)

Local notifications only: nothing goes through a server, FCM or Play Services (§10.3, ADR-0006).
Use an item that expires soon so a threshold falls within minutes: set "Notify at" a few minutes
ahead and a threshold that matches the item (for example 3 days for an item dated 3 days ahead).

| # | Check | Real iPhone | De-Googled Android | Notes |
|---|---|---|---|---|
| N1 | Onboarding asks nothing about notifications (no sheet, no system prompt) | not yet run | not yet run | §10.3.5 rule 1 |
| N2 | First item saved with a date: the reminder sheet opens over Saved and previews that item's notification (R4); text in en and pt-PT | not yet run | not yet run | |
| N3 | "Allow reminders": the system prompt follows (iOS; Android 13+ `POST_NOTIFICATIONS`); allowed → Settings > Reminders shows the switch on | not yet run | not yet run | Android ≤ 12 grants without a prompt |
| N4 | "Not now": no system prompt; the sheet never appears again; the Dashboard shows the due reminders in the app | not yet run | not yet run | |
| N5 | A reminder arrives at the chosen time of day, with the title and body of §10.3.1 | not yet run | not yet run | Android: inexact alarm, may be a few minutes late |
| N6 | Two items with the same expiry date arrive as one notification ("Use soon: 2 items") | not yet run | not yet run | |
| N7 | Tapping a reminder opens the right screen: expiry and refill → Expiring; "Remind me in 7 days" → the item; kit review → Kit review. Also with the app closed (cold start) | not yet run | not yet run | |
| N8 | Changing "Notify at", a threshold or the language replaces what is pending (no duplicates, no stale text) | not yet run | not yet run | |
| N9 | Deny in the system settings: the Reminders banner and "Open Settings" (R5); returning to the app reads the permission again; nothing is delivered | not yet run | not yet run | |
| N10 | Notification cap: 80 dated batches → 60 pending (kit review among them); open the app after the first ones fire → the list tops back up to 60 | not yet run | not yet run | Count pending with Xcode / `adb shell dumpsys alarm` |
| N11 | Delete all data cancels every pending reminder | not yet run | not yet run | |
| N12 | Reboot with reminders pending: they still arrive (the plugin restores its alarms on Android; iOS keeps them) | not yet run | not yet run | §10.3.4 "Reboot" |
| N13 | Doze: phone idle and unplugged (or `adb shell dumpsys deviceidle force-idle`), a reminder still arrives, possibly late | n/a | not yet run | `allowWhileIdle`, inexact |
| N14 | Battery optimisation on and off: delivery with "Unrestricted" and with "Optimised"; the Settings help row opens the app's system page (R7) | n/a | not yet run | |
| N15 | No exact-alarm permission is requested or listed in the app's system permissions (`SCHEDULE_EXACT_ALARM`, `USE_EXACT_ALARM` removed) | n/a | not yet run | CI manifest check (T3) |
| N16 | No Google: reminders work with no Play Services installed | n/a | not yet run | |
| N17 | Android: the small notification icon renders (not a white square) and the "Reminders" channel appears in the app's notification settings | n/a | not yet run | `ic_stat_myprepstock` (T23), set as `LocalNotifications.smallIcon` in `capacitor.config.ts` |

## Tip jar and Support (T21)

A real StoreKit purchase cannot run in CI or in a browser; the app's side is covered by the fake
store (unit and Playwright tests). These rows are the owner's checks on an iPhone. Set-up: either
Xcode with `Tips.storekit` selected in the scheme (local, no money), or a sandbox tester / TestFlight
build against the products created in App Store Connect. Steps for both are in
[`app-store.md`](app-store.md) section F.

| # | Check | Real iPhone | De-Googled Android | Notes |
|---|---|---|---|---|
| T1 | Settings → About → "Support MyPrepstock" opens the sheet: three tiers, a spinner in each price until it loads, then the prices in the storefront's currency (none typed into the app) | not yet run | n/a | Local file: $0.99 / $2.99 / $5.99; sandbox: the prices chosen in App Store Connect |
| T2 | Buy the small tip: the system purchase sheet names "Small tip"; confirm → "Thank you!"; Done closes it | not yet run | n/a | |
| T3 | Repeat T2 for the medium and the large tip (consumables can be bought again) | not yet run | n/a | |
| T4 | Every purchase is **finished**: Xcode → Debug → StoreKit → Manage Transactions shows no unfinished transaction (sandbox: buying the same tier again works at once) | not yet run | n/a | §10.7 rule 4 |
| T5 | Nothing changes after a tip: no new row or feature, no badge; force-quit and reopen → the sheet no longer says "Thank you for your tip." (nothing stored) | not yet run | n/a | |
| T6 | Cancel on the system sheet: nothing is shown, the tiers stay enabled | not yet run | n/a | |
| T7 | Fail Transactions (local file) or an interrupted payment: "The purchase did not go through. You were not charged." (E17) | not yet run | n/a | |
| T8 | Ask to Buy (local file: Enable Ask to Buy): "Waiting for approval"; approve later → it is finished, nothing else happens | not yet run | n/a | |
| T9 | Airplane mode, then open the sheet: "The App Store cannot be reached right now", buttons disabled (O5); back online and reopen → prices load | not yet run | n/a | StoreKit may answer from cache for a while; the message appears when it cannot |
| T10 | pt-PT: the sheet and the system purchase sheet show the Portuguese names | not yet run | n/a | |
| T11 | Android with `VITE_DONATION_URL` set at build time: "Support MyPrepstock" row opens the page in the system browser; without it: no row | n/a | not yet run | |
| T12 | Android: no billing in the APK. CI `android` job green (`check-android-deps.mjs` forbids `com.android.billingclient`); `npx cap sync android` lists 7 plugins, none of them `cordova-plugin-purchase` | n/a | not yet run | |

## Native polish (T20)

What a browser could check is automated (`tests/e2e/native-polish.spec.ts`, `large-text.spec.ts`,
`tab-labels.spec.ts`, `performance.spec.ts`; screenshots in `app/tests/screenshots/t20/`). These
rows are what only the phones can show. "Light" and "Dark" mean the system appearance with the app
on System.

| # | Check | Real iPhone | De-Googled Android | Notes |
|---|---|---|---|---|
| U1 | Status bar, light theme: dark text on every screen; dark theme: light text | not yet run | not yet run | §12.2; switch the system appearance while the app is open: the bar follows |
| U2 | Status bar on Scan (tab on iPhone, full-screen page on Android): light text in **both** themes; back on another screen it follows the theme again | not yet run | not yet run | `ui/theme/statusBar.ts` |
| U3 | Safe areas: nothing under the notch / Dynamic Island, the home indicator or the Android gesture bar; landscape is locked to portrait | not yet run | not yet run | iPhone with a notch and one with a Home button if available |
| U4 | Splash hand-off, light and dark, cold start: the splash goes straight to the first screen, no white frame and no empty page in between | not yet run | not yet run | Android: `values-night/colors.xml` colours the window and WebView; iOS: check the launch screen colour in Xcode (below) |
| U5 | Haptics: a light tick on a category, month, day, fill date, location, pack size and on any − / + stepper; a success tap on Saved and on a scanned barcode; a warning on "Yes, delete" (Delete all data, a category, a location) and on removing a batch. Nothing on other taps (Use, Undo, a tip) | not yet run | not yet run | §10.8.3; Android: vibration on touch must be on in system settings |
| U6 | Keyboard on the add flow's Name step: the field and Continue stay above the keyboard, the question does not jump | not yet run | not yet run | Android uses `adjustResize`; iOS relies on WKWebView and Ionic's keyboard handling (no Keyboard plugin) |
| U7 | Keyboard on Edit item and Edit batch: the focused field scrolls into view above the keyboard; Save (top bar) stays reachable | not yet run | not yet run | |
| U8 | Android back, in order: an open sheet closes (filters, Edit item, a row's menu, Delete all data); in the add flow back is the previous step, and from the first step it leaves the flow; on item detail and Settings pages it goes back; on Inventory / Expiring / Settings it goes back through the tabs visited, then to the Dashboard; on the Dashboard it leaves the app (the app is minimised, not closed) | n/a | not yet run | Table: `src/ui/components/AppShell/back.test.ts`; predictive back gesture (Android 14+) too |
| U9 | Largest text: iOS Settings → Accessibility → Larger Text at the largest non-accessibility size and at AX3; Android font size at maximum (Android 14: 200 %). Dashboard, Inventory, item, Expiring, Settings, Kit review, Scan and every add-flow step: nothing cut off, no number broken over lines | not yet run | not yet run | App text follows Dynamic Type (`-apple-system-body`) and the Android WebView text zoom; the tab bar and toolbar titles keep their size, as in iOS |
| U10 | Links open in the system browser, not inside the app, and Back returns to the app where it was: About → source code, licences; Preferences → ANEPC source; item → Open Food Facts; Android support link | not yet run | not yet run | §10.8 rule 5 (`window.open`, no in-app browser) |
| U11 | Cold start to an interactive Dashboard with the sample household (budget: iPhone ≤ 1.5 s; mid-range 2020 Android ≤ 2.5 s). Measure from the icon tap, 3 runs, after a reboot | not yet run | not yet run | Browser, desktop Chromium: 0.7 s; with 4× CPU throttling 1.2 s |
| U12 | Tab switch ≤ 100 ms (screen recording at 60 fps, tap to the new tab's content) | not yet run | not yet run | Browser: 93 ms; 4× CPU 398 ms, so check on the oldest phone |
| U13 | Inventory with 500 rows scrolls at 60 fps (Android: GPU rendering profile; iPhone: Instruments, Core Animation FPS) | not yet run | not yet run | Browser, 120 products: 62 fps (longest frame 33 ms); 4× CPU: 35 fps |
| U14 | Add-flow step transitions feel instant (tap to the next question < 100 ms) | not yet run | not yet run | Browser: 14 ms mean; 4× CPU 49 ms mean, 79 ms max |
| U15 | Scanner budgets: camera visible ≤ 1 s after opening Scan; first decode of a clear EAN-13 ≤ 1.5 s | not yet run | not yet run | Same as S5 |

### For the owner in Xcode (iOS cannot be built here)

- `ios/App/App/Base.lproj/LaunchScreen.storyboard`: the launch screen background should be the
  app background in both appearances (light `#EEF1EF`, dark `#0E1412`, e.g. a named colour asset
  with a dark variant), so the splash hand-off has no flash in dark mode (U4). `capacitor.config.ts`
  `SplashScreen.backgroundColor` is a single colour (`#EEF1EF`).
- Info.plist: `UIViewControllerBasedStatusBarAppearance` must stay `YES` for
  `@capacitor/status-bar` to change the style (U1, U2).
- Dynamic Type (U9) needs nothing in Xcode: Ionic sets the root font to `-apple-system-body`.

## Shopping list (docs/design/shopping-list.md)

The list, ticks, the queue and sharing are covered by unit and Playwright tests. These rows need a
real device: the screen kept on by the app's own `KeepAwake` plugin (`ios/App/App/KeepAwakePlugin.swift`,
`android/.../KeepAwakePlugin.java`), which a browser or a simulator cannot show, and the system
share sheet with plain text.

| # | Check | Real iPhone | De-Googled Android | Notes |
|---|---|---|---|---|
| SH1 | Dashboard → Shopping list → Start shopping: "Screen stays on" is shown; leave the phone untouched for longer than its auto-lock time: the screen stays on | not yet run | not yet run | iOS `isIdleTimerDisabled`; Android `FLAG_KEEP_SCREEN_ON` |
| SH2 | In the shop, tap Done (or Finish shopping): the screen locks again after the usual auto-lock time | not yet run | not yet run | Released on leaving the mode |
| SH3 | In the shop, press the home button / switch apps, wait past auto-lock, come back: the lock was released in the background and is asked again on return | not yet run | not yet run | Released on pause, asked again on resume |
| SH4 | In the shop, leave the phone untouched for 30 minutes: the screen may lock again (the hold ends after 30 minutes without a touch) | not yet run | not yet run | A phone left in a pocket must not drain |
| SH5 | Kill the app in shop mode and reopen: the list opens in shop mode with the ticks kept | not yet run | not yet run | `meta['shopping']`, ticks saved at once |
| SH6 | Share → "Share as text": the system share sheet offers Messages, Notes, mail; the text arrives as plain lines (no markup) | not yet run | not yet run | `Share.share({ text })` |
| SH7 | Share → Copy, then paste in Notes: the same text | not yet run | not yet run | Clipboard in the WebView |
| SH8 | Share → "Print or save as PDF": the A4 sheet by aisle with tick boxes; in Japanese the HTML sheet | not yet run | not yet run | Same path as the inventory sheet |
| SH9 | De-Googled phone: the plugin needs no Play Services; `npx cap sync android` lists no new npm plugin | n/a | not yet run | The plugin is in the app, no Gradle dependency |
| SH10 | Airplane mode: list, ticks, shop mode, "Add what you bought" and Undo all work | not yet run | not yet run | No network call in this feature |
