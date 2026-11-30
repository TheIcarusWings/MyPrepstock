# App Store Connect answers: privacy, export compliance, content rights (T27)

The exact answers for the questionnaires in App Store Connect, and why each is true. They follow
from the network inventory in [`../architecture.md`](../architecture.md) §15 and the privacy policy
at https://myprepstock.com/privacy. If the app changes, re-check this page **before** the next
submission (see section 6).

## 1. App Privacy ("Data Not Collected")

App Store Connect → Apps → MyPrepstock → **App Privacy**.

1. **Privacy Policy URL:** `https://myprepstock.com/privacy` (Edit next to "Privacy Policy").
2. **Data Collection** → Get Started.
3. Question: **"Do you or your third-party partners collect data from this app?"**
   Answer: **"No, we do not collect data from this app."**
4. Save, then **Publish**.

The product page then shows **"Data Not Collected"**. Because no data is collected, App Store
Connect asks nothing about tracking, linking to identity or data types.

### Why this is the correct answer

Apple's definition: "'Collect' refers to transmitting data off the device in a way that allows you
and/or your third-party partners to access it for a period longer than what is necessary to service
the transmitted request in real time." Data processed only on the device is not collected.

| What the app does | Leaves the device? | Collected? |
|---|---|---|
| Inventory, household, settings, reminders, the automatic safety copy | No. Stored on the device only (IndexedDB and the app's own files). The safety copy is part of the user's own iPhone backup, controlled by the user and Apple, never by us. | No |
| Camera | No. Frames are decoded on the device to read the barcode; "Read from label" reads a still photo on the device (Apple Vision on iPhone) and drops it straight after. No image is stored or sent. | No |
| Label reading data (§15 N2, ADR-0009) | Only on iPhone for a label language Apple Vision lacks: a one-time `GET` of static engine and language files from our own web origin (app.myprepstock.com). No query, no identifier, no user data; the request carries only what any HTTPS request does. | No: nothing about the user is transmitted, and we keep nothing (static hosting logs only, as for the PWA) |
| Notifications | No. Local notifications scheduled on the device; no push service, no device token. | No |
| Export file, CSV, printable sheet | Only where the user sends it with the share sheet. A user action to a destination of their choice, not a transfer to us. | No |
| Tips (In-App Purchase) | Processed by Apple through StoreKit. We receive no personal data, run no receipt server and store nothing. Apple's own processing is covered by Apple, not by this label. | No |
| **Open Food Facts lookup** (§15 N1) | Yes: the barcode number, the app's language (`lc`) and the list of fields wanted, the app name and version with a generic contact address (User-Agent), and the technical data any HTTPS request carries (IP address, and the HTTP stack's own headers). | **No**, see below |

**Why the Open Food Facts lookup is not collection:**

- **What is sent:** the barcode number of a product (a public product code, not data about the
  user), the app's language and the field list of the query, and the app's name and version. No user
  id, device id, advertising id, account, location or inventory data is sent. There is no cookie and
  no session.
- **How often:** once per barcode, then again only after months: a "not found" answer is retried
  after 30 days, and a found product is refreshed once its cached entry is 180 days old.
- **Why:** to answer that one request in real time (return the product name, size and nutrition
  values). The response is cached on the device; nothing is sent back.
- **Who keeps it:** we run no server and receive nothing, so we store nothing. Open Food Facts is an
  independent open database, not our partner or processor: we do not instruct it, pay it, or get
  data from it about our users. The privacy policy names it and says what it receives.
- **User control:** Settings → Privacy → "Look up product names online" switches it off; nothing is
  sent while it is off or while the device is offline.

This matches the research note ([`../plan/research-2026-11.md`](../plan/research-2026-11.md) §7(b)):
an optional lookup that sends a barcode, the app's language and its User-Agent, with no identifiers and no logging
by us, is "Data Not Collected".

Re-checked on 27 Nov 2026 for "Read from label" (ADR-0009): the answer stays **Data Not Collected**.
The photo never leaves the device, and the only new request is a static file download from our own
origin that carries no user data.

**Caveat:** these answers are only true while §15.1 lists only these entries (N1, and N2's static
files). If analytics, crash
reporting, remote configuration, sync, accounts, an Android-style donation link on iOS, or any new
network call is ever added, the answers change and must be redone before that build is submitted.
Crash reports collected by Apple itself (TestFlight and "Share with App Developers") are Apple's,
and are not declared.

## 2. Privacy manifest (`PrivacyInfo.xcprivacy`)

The app's manifest (`app/ios/App/App/PrivacyInfo.xcprivacy`) says the same thing to Apple's
tooling: tracking **false**, no tracking domains, **no collected data types**, and one
required-reason API. The reasoning per API is in [`app-store.md`](app-store.md) section H.

## 3. Tracking (App Tracking Transparency)

The app does not track and never shows the ATT prompt. There is no `NSUserTrackingUsageDescription`
in `Info.plist`, which is correct.

## 4. Export compliance

`Info.plist` contains `ITSAppUsesNonExemptEncryption = NO`, so App Store Connect does not ask the
encryption questions for each build.

If App Store Connect asks anyway (for example on a build uploaded before the key was read):

- **"What type of encryption algorithms does your app implement?"** →
  **"None of the algorithms mentioned above"**.
  (Older wording: "Does your app use encryption?" → Yes; "Does your app qualify for any of the
  exemptions…?" → **Yes**: it only uses encryption built into iOS, for HTTPS to Open Food Facts.)
- The app contains no encryption code of its own: the only encrypted traffic is standard HTTPS
  (TLS) through the iOS networking stack. No proprietary or non-standard cryptography, no VPN, no
  end-to-end encryption, no encrypted storage of our own.
- No export compliance documentation (CCATS) and no French encryption declaration are needed.

## 5. Content rights

App Store Connect → App Information → **Content Rights**.

- **"Does your app contain, show, or access third-party content?"** → **Yes**.
- **"Do you have all necessary rights to that content or are you otherwise permitted to use it
  under the laws of each App Store country or region where your app is available?"** → **Yes**.

Why: the third-party content is **Open Food Facts** product data (names, sizes, nutrition values),
used under the **Open Database License (ODbL)**. The ODbL allows use, including in a free app, on
condition of attribution; the app shows it in Settings → About → Open Food Facts ("Product names
and nutrition, under the ODbL licence"), on the printable sheet ("Product names from Open Food Facts
(ODbL)") and on the product sheet after a lookup ("Found in Open Food Facts"). The app does not
upload or redistribute the database; it caches individual lookups on the device. No product photos
are shown (§15.1 forbids remote images). Everything else in the app (code, illustrations, fonts,
texts) is the project's own work or used under its own licence (Settings → About → Licence).

## 6. Re-check before every submission

- [ ] `docs/architecture.md` §15.1 still lists only N1 (Open Food Facts).
- [ ] No analytics, crash-reporting, advertising or attribution SDK in `app/package.json` or in
      `app/ios/App/CapApp-SPM/Package.swift`.
- [ ] `PrivacyInfo.xcprivacy` still matches the plugins in `capacitor.config.ts` (see
      [`app-store.md`](app-store.md) section H for how to check).
- [ ] The privacy policy page still says the same as this file.
