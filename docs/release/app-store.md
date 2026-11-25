# Release checklist: Apple App Store (iOS)

**Legend:**
- **[YOU]**: only the owner can do it (needs your Apple account, Mac, money or legal answers).
- **[CLAUDE]**: prepared or done in the repo by Claude sessions.
- **[BOTH]**: Claude prepares it and you click or confirm.

Sources and dates: [`../plan/research-2026-11.md`](../plan/research-2026-11.md) §3 and §7.

## A. Now (before or while building)
1. **[YOU]** Check that your Mac can run **Xcode 26**: App Store uploads have required the Xcode 26 / iOS 26 SDK since 28 Apr 2026. Install Xcode 26 from the Mac App Store and open it once to install its components.
2. **[YOU]** Confirm your Apple Developer Program membership is active. Note your **Team ID** (Membership page); it is not a secret.
3. **[YOU]** In App Store Connect → **Business**, sign the **Paid Apps agreement** and add your bank and tax details. The app is free, but the In-App Purchase tip jar requires this.
4. **[YOU]** In App Store Connect, create the app record:
   - Name: "MyPrepstock". If the name is taken, try a subtitle-style variant and tell me.
   - Bundle ID: `com.myprepstock.app` (create it under Certificates, Identifiers & Profiles if it isn't offered).
   - SKU: `myprepstock-ios`.
   - Primary language: English (U.K.) or (U.S.) — your choice.
5. **[BOTH]** Decide the device scope. **Recommendation: iPhone only for v1**, because iPad would need its own screenshots and layout review.

## B. During the build (tasks T21 and T27)
6. **[CLAUDE]** Prepare the iOS project:
   - bundle id
   - `PrivacyInfo.xcprivacy`
   - camera and notification usage strings in EN/PT
   - `ITSAppUsesNonExemptEncryption = NO` (the app only uses standard HTTPS)
   - app icon set
   - launch screen
   - the version and build number scheme
7. **[YOU]** Create the three **consumable IAP tip products** in App Store Connect, exactly as in [section F](#f-tip-jar-in-app-purchases-t21). You choose the prices. IAPs must be submitted together with the first app version.
8. **[YOU]** First build on your Mac. Claude gives you the exact commands (`npm ci`, `npm run build`, `npx cap sync ios`, `npx cap open ios`). In Xcode:
   - Signing & Capabilities → choose your Team, keep "Automatically manage signing" on, and add the In-App Purchase capability.
   - Product → Archive → Distribute App → App Store Connect → Upload.
9. **[YOU]** TestFlight:
   - Add yourself as an internal tester.
   - Install the build on your iPhone and run the test script Claude provides: offline mode, scanning, notifications, export, print, and the tip jar in the sandbox.
   - Report anything odd.

## C. Store listing (Claude drafts it, you paste or confirm)
10. **[CLAUDE]** Draft the metadata in **EN and PT**: subtitle, promotional text, description, keywords, What's New, review notes.
11. **[YOU]** Enter the URLs:
    - Privacy Policy: `https://myprepstock.com/privacy`
    - Support: `https://myprepstock.com/support`
    - Marketing: `https://myprepstock.com`

    Review the privacy policy text first; it is a draft.
12. **[YOU]** Answer the **App Privacy** questionnaire with Claude's prepared answers. Expected result: **"Data Not Collected"**. There is no account and no analytics, and the barcode lookup sends only the barcode number for an immediate response; nothing is stored by us.
13. **[YOU]** Age rating questionnaire. Expected: 4+, no objectionable content.
14. **[YOU]** Category: **Utilities** (secondary: Lifestyle). Price: Free. Availability: all countries, or your choice.
15. **[CLAUDE]** (task T23) Screenshots at the required iPhone size (6.9", 1320 × 2868), EN and PT, from the real app: `docs/release/screenshots/ios/en/` and `docs/release/screenshots/ios/pt-PT/`, six each, in file-name order. Regenerate with `npm run store:screenshots` in `app/`. **[YOU]** upload them.
16. **Account deletion:** not applicable, because v1 has no accounts. If sync accounts arrive in v2, in-app account deletion becomes mandatory.

## D. Submit
17. **[YOU]** Select the build, attach the IAP products, and paste the review notes. Claude's draft explains: offline-first, no login needed, sample barcodes to test with, and that tips are optional consumables that unlock nothing.
18. **[YOU]** Submit for review. Reply to any questions from App Review; Claude can draft the replies.
19. **[YOU]** Choose a manual or automatic release, then release.

## E. Every later release
- **[CLAUDE]** bumps the version, updates `CHANGELOG.md` and drafts What's New.
- **[YOU]** archive and upload, test in TestFlight, then submit.
- Re-check that the privacy answers are still true whenever network features change.

## F. Tip jar In-App Purchases (T21)

The app's tip jar (`app/src/services/purchases/`, `docs/architecture.md` §10.7) asks the App Store
for exactly these three product ids. A product whose id differs by one character never appears in
the app. Tips unlock nothing: there is no entitlement, no restore button and no receipt server.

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
and attach all three to the first app version when you submit it (D.17). Requirements before they can
be submitted: the Paid Apps agreement (A.3) and the **In-App Purchase** capability in Xcode (B.8).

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
