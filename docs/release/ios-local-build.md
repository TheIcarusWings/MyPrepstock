# Building the iOS app on your Mac

The iOS project lives in `app/ios/` (Capacitor 8.6.x, Swift Package Manager, no CocoaPods). CI does not build iOS; you build it locally. Nothing here needs a secret in the repository: signing uses your own Apple account inside Xcode.

## Requirements

- macOS that runs **Xcode 26** (minimum for Capacitor 8 and for App Store uploads since 28 Apr 2026). Open Xcode once after installing so it installs its components and the iOS 26 simulator runtime.
- **Node 22** (`node -v`), npm 10 or later.
- No CocoaPods and no Ruby: the project uses Swift Package Manager (`ios/App/CapApp-SPM/Package.swift`).
- Deployment target: **iOS 15.0**.

## Commands

From the repository root:

```sh
cd app
npm ci                 # exact dependencies from package-lock.json
npm run build          # web app into app/dist
npx cap sync ios       # copies dist into the iOS app, regenerates Package.swift and the Cordova plugin package
npx cap open ios       # opens ios/App/App.xcodeproj in Xcode
```

Run `npm run build` and `npx cap sync ios` again after every change to the web code or to the plugins. `cap sync` regenerates ignored files (`ios/App/App/public/`, `capacitor.config.json`, `config.xml`, `ios/capacitor-cordova-ios-plugins/`); never edit those by hand.

## In Xcode

1. The first open resolves the Swift packages (Capacitor from `github.com/ionic-team/capacitor-swift-pm`, the plugins from `node_modules`). Wait for "Resolving Package Graph" to finish. If it fails: **File → Packages → Reset Package Caches**.
2. Select the **App** target → **Signing & Capabilities**:
   - Team: your team (your Team ID is not a secret, but Xcode stores the choice in the project; do not commit a change that adds a provisioning profile or certificate file).
   - Bundle Identifier: `com.myprepstock.app`.
   - Add the **In-App Purchase** capability (tip jar, T21).
3. Pick an iPhone simulator (iOS 26) and press **Run** (⌘R). The app should open on the app shell from T2.
4. For a device: connect the iPhone, trust the Mac, enable **Developer Mode** on the phone (Settings → Privacy & Security), choose it as the run destination, Run.

## What the project already contains (T3)

- App id `com.myprepstock.app`, display name "MyPrepstock".
- Portrait only. **iPhone only** since T27 (`TARGETED_DEVICE_FAMILY = 1`); the iPad orientation keys and `UIRequiresFullScreen` stay in `Info.plist` so iPad can be turned back on without other changes ([`app-store.md`](app-store.md) item B.6). `UIRequiredDeviceCapabilities` is `arm64` (every iOS 15 device).
- `App/PrivacyInfo.xcprivacy` (T27): no tracking, no collected data, file-timestamp API reason C617.1 ([`app-store.md`](app-store.md) section H). Signing is automatic with **no team in the repo**: you pick the team in Xcode and do not commit the `DEVELOPMENT_TEAM` line ([`app-store.md`](app-store.md) D.4).
- `NSCameraUsageDescription` in English (`Info.plist` and `en.lproj/InfoPlist.strings`) and European Portuguese (`pt-PT.lproj/InfoPlist.strings`).
- `ITSAppUsesNonExemptEncryption = NO` (standard HTTPS only).
- Plugins: app, filesystem, haptics, local-notifications, share, splash-screen, status-bar, and `cordova-plugin-purchase` (iOS only, for the tip jar of T21).
- A local plugin `AppSettings` (`App/AppSettingsPlugin.swift`, registered in `App/MainViewController.swift`) that opens the app's page in Settings.

## Xcode 26 notes

- Swift Package Manager is the default for Capacitor 8; do not run `pod install`, there is no Podfile.
- If Xcode warns that `UIRequiresFullScreen` is deprecated: it only matters for iPad, and the app is iPhone only, so it is harmless.
- If the build fails with "Missing package product 'CordovaPluginPurchase'", run `npx cap sync ios` again: that package is generated into the ignored folder `ios/capacitor-cordova-ios-plugins/`.
- If Xcode reports the deployment target of a package as lower than 15.0, ignore it; the app target and `Package.swift` both declare iOS 15.
- Archive for TestFlight with **Product → Archive** using "Any iOS Device (arm64)", then **Distribute App → App Store Connect**. Release steps are in [`app-store.md`](app-store.md).

## What you should check and report back

- The app builds and launches in the simulator (task T3 acceptance).
- The camera prompt shows the English text, and the Portuguese text when the phone language is Português (Portugal) — this appears once scanning lands (T14).
