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
7. **[YOU]** Create the three **consumable IAP tip products** in App Store Connect. Claude provides the product IDs, reference names, EN/PT display names and descriptions, and a review screenshot. You choose the prices. IAPs must be submitted together with the first app version.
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
15. **[CLAUDE]** (task T23) Screenshots at the required iPhone size (6.9"), EN and PT, from the real app. **[YOU]** upload them.
16. **Account deletion:** not applicable, because v1 has no accounts. If sync accounts arrive in v2, in-app account deletion becomes mandatory.

## D. Submit
17. **[YOU]** Select the build, attach the IAP products, and paste the review notes. Claude's draft explains: offline-first, no login needed, sample barcodes to test with, and that tips are optional consumables that unlock nothing.
18. **[YOU]** Submit for review. Reply to any questions from App Review; Claude can draft the replies.
19. **[YOU]** Choose a manual or automatic release, then release.

## E. Every later release
- **[CLAUDE]** bumps the version, updates `CHANGELOG.md` and drafts What's New.
- **[YOU]** archive and upload, test in TestFlight, then submit.
- Re-check that the privacy answers are still true whenever network features change.
