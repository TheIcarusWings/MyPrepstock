# Release checklist: Zapstore (Android)

**Legend:** **[YOU]** = only the owner can do it (your keys, your accounts).
**[CLAUDE]** = prepared or done in the repo by Claude sessions.

**Never** paste your nsec, your keystore, or their passwords into a chat. Never commit them. The Zapstore `zsp` README itself says: *"Do this by hand. Do not give an agent your keystore, password, private key, nsec, or .env."*

Sources: `zapstore/zsp` v2.0.1 (tagged 2 Nov 2026) README and SKILL.md. Details are in [`../plan/research-2026-11.md`](../plan/research-2026-11.md) §1. Re-check `zsp skill` before the first publish in case anything changed.

## A. Before the first release
1. **[YOU]** Make the GitHub repository **public**. The licence is open source, and Zapstore's automatic publishing needs a public release source.
2. **[YOU]** Create the **Android app-signing keystore** on your own computer. It is permanent: losing it means you can never update the app. Either:
   - use Zapstore's `hotbox` vault (`hotbox` can hold the keystore and sign APKs); or
   - use `keytool -genkeypair -v -keystore myprepstock-release.jks -alias myprepstock -keyalg RSA -keysize 4096 -validity 10000`.

   Back it up **offline in two places**, together with the passwords.
3. **[YOU]** Choose how release APKs get signed:
   - **Option A (recommended, simpler):** CI signs. Add four **GitHub Actions secrets** yourself in the repo's Settings → Secrets and variables → Actions: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. Claude never sees the values.
   - **Option B:** CI builds an **unsigned** release APK, and you sign it locally (`hotbox sign <apk>` or `apksigner`), then upload it to the GitHub release yourself.
4. **[YOU]** Nostr signer: in **Amber** (or `hotbox`), create a NIP-46 bunker connection for `zsp` and copy its `bunker://…` URL. Your nsec stays in Amber.
5. **[YOU]** Install `zsp` on your computer: download a binary from https://github.com/zapstore/zsp/releases, or run `go install github.com/zapstore/zsp/v2/cmd/zsp@latest`.

## B. Prepared in the repo (task T26)
6. **[CLAUDE]** `zapstore.yaml` with these fields:
   - `repository` / `release_source` (this GitHub repo)
   - `match: 'myprepstock-.*\.apk$'` and a release-tag filter
   - `name`, `summary`, `description`, `license: GPL-3.0-only`, `website: https://myprepstock.com`, `tags`
   - `icon`, `images` (screenshots), `release_notes: ./CHANGELOG.md`
7. **[CLAUDE]** GitHub Actions workflow: on a `vX.Y.Z` tag, it builds **one universal release APK** (Capacitor has no native ABIs), signed with option A or left unsigned for option B. The workflow:
   - checks that versionCode increases;
   - checks that the dependency tree has **no Google/GMS libraries**;
   - creates the GitHub Release with the APK (`myprepstock-X.Y.Z.apk`) and that version's changelog section.
   Listing assets (task T23), paths from the repository root, ready for `icon` and `images`:
   - `icon`: `docs/release/screenshots/icon-512.png` (512 × 512, opaque, full bleed). The APK's own
     adaptive icon has a non-solid foreground (the mark on transparency over a pine background
     layer); `npm run check:icons` in `app/` verifies it.
   - `images` (1080 × 2400, in this order), English:
     `docs/release/screenshots/android/en/01-dashboard.png`, `02-add.png`, `03-expiring.png`,
     `04-item.png`, `05-kit-review.png`, `06-privacy.png`.
   - The Portuguese set has the same file names under `docs/release/screenshots/android/pt-PT/`.
   - Regenerate with `npm run store:screenshots` in `app/` (see `app/resources/README.md`); more
     languages are added in T34.
8. **[CLAUDE]** `CHANGELOG.md` in Keep a Changelog format; Zapstore reads the current version's section.

## C. First publish (by hand, once)
9. **[YOU]** Push the release tag, or ask Claude to prepare the release PR and tag after you merge. Wait for the GitHub Release with the APK.
10. **[YOU]** In the repo folder on your computer, run `zsp` with no arguments to start the wizard:
    - Release source: this GitHub repo.
    - **C1 certificate proof** (links the APK signing certificate to your npub, valid for 2 years): the wizard asks for your keystore, or uses hotbox, to sign the proof.
    - Signer: **"Paste a bunker:// URL (recommended)"**, then paste the Amber URL.
    - Publish now.
    - For future releases, choose **"Let Zapstore publish them for you"**. Zapstore then indexes each new GitHub release automatically and **no Nostr secret is ever needed in CI**.
11. **[YOU]** Open Zapstore on an Android phone (ideally a de-Googled one), find MyPrepstock, install it, and run the smoke test Claude provides. A status of `pending` after publishing means the relay is still running its checks.

## D. Every later release
- **[CLAUDE]** opens a release PR: version bump, versionCode, `CHANGELOG.md`.
- **[YOU]** merge it and push the tag (or approve Claude pushing it). CI builds and attaches the APK, and Zapstore picks it up automatically.
- Option B only: **[YOU]** sign and upload the APK.
- After about 2 years, the C1 proof needs renewing. `zsp` renews it when run within 30 days of expiry, so run `zsp` by hand around then.

## Open questions to re-check before the first publish
- Whether Zapstore currently vets or allow-lists new publishers. This is unconfirmed; check zapstore.dev or ask in their community.
- Whether the "Let Zapstore publish them for you" option is still offered for this setup.
