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

   Back it up **offline in two places**, together with the passwords. Never put it in the repository (no `.jks` or `.keystore` file is ever committed).
3. **[YOU]** Choose how release APKs get signed:
   - **Option A (recommended, simpler):** CI signs. First create a **GitHub environment named `release`**: the repo's Settings → Environments → New environment → `release`. Give it protection rules:
     - **Deployment branches and tags:** "Selected branches and tags", add the tag rule `v*` (so only release tags can use it; dry runs on branches never see the secrets and build unsigned).
     - **Required reviewers:** yourself, so every release job waits for your approval before it can read the key.
     - Optionally **Prevent self-review** off (you are the only maintainer).

     Then add the four secrets **inside that environment** (Settings → Environments → `release` → Environment secrets → Add secret), **not** as repository secrets. If you added them as repository secrets earlier, delete those. Claude never sees the values.

     | Secret | Value |
     |---|---|
     | `ANDROID_KEYSTORE_BASE64` | the keystore file as one base64 line: `base64 -w0 myprepstock-release.jks` (Linux) or `base64 -i myprepstock-release.jks` (macOS), pasted straight into the secret field |
     | `ANDROID_KEYSTORE_PASSWORD` | the keystore (store) password |
     | `ANDROID_KEY_ALIAS` | the key alias, e.g. `myprepstock` |
     | `ANDROID_KEY_PASSWORD` | the key password (the same as the store password if you did not set a separate one) |

     Set **all four or none**: with only some of them the workflow stops with an error.

     Optionally add the public SHA-256 digest of your release certificate as the **repository variable** `ANDROID_CERT_SHA256` (Settings → Secrets and variables → Actions → Variables; get it with `keytool -list -v -keystore myprepstock-release.jks` or `apksigner verify --print-certs <signed apk>`). It is not a secret. When it is set, a release signed with any other certificate fails, so a wrong keystore can never ship an update users cannot install.
   - **Option B:** add no secrets. CI builds an **unsigned** release APK and creates the GitHub Release as a **draft**; you sign the APK locally and publish the draft (step 12).
4. **[YOU]** Nostr signer: in **Amber** (or `hotbox`), create a NIP-46 bunker connection for `zsp` and copy its `bunker://…` URL. Your nsec stays in Amber.
5. **[YOU]** Install `zsp` on your computer: download a binary from https://github.com/zapstore/zsp/releases, or run `go install github.com/zapstore/zsp/v2/cmd/zsp@latest`.

## B. Prepared in the repo (task T26)
6. **[CLAUDE]** [`zapstore.yaml`](../../zapstore.yaml) at the repository root (no `pubkey`, `changelog` or `communities`, which the zsp docs say have no effect, and no key of any kind):
   - `repository` and `release_source`: `https://github.com/TheIcarusWings/MyPrepstock` (Zapstore reads its GitHub Releases)
   - `match: '^myprepstock-[0-9]+\.[0-9]+\.[0-9]+\.apk$'` (anchored: the `-unsigned.apk` of option B never matches) and `release_filter: '^v[0-9]+\.[0-9]+\.[0-9]+$'`
   - `name`, `summary`, `description` (English only: zsp v2's SKILL.md lists a single `summary` and `description` and no localised fields, so the listing text is not translated; the description does say the app comes in ten languages), `license: GPL-3.0-only`, `website: https://myprepstock.com`, `tags`
   - `icon: ./docs/release/screenshots/icon-512.png` (512 × 512, opaque, full bleed, from T23). The APK's own adaptive icon has a non-solid foreground (the mark on transparency over a pine background layer); `npm run check:icons` in `app/` verifies it.
   - `images`: the six English Android screenshots (1080 × 2400, T34), in this order: `docs/release/screenshots/android/en/01-dashboard.png`, `02-expiring.png`, `03-go-bag.png`, `04-item.png`, `05-label-check.png`, `06-privacy.png`. Zapstore shows this English set to everyone (zsp v2 has no localised images); the same six exist for the other nine languages under `android/<code>/` (`pt-PT`, `es-ES`, `fr-FR`, `de-DE`, `it`, `pl`, `ru`, `ja`, `zh-Hans`) for other Android stores or the website. All of them at a glance: `docs/release/screenshots/review-sheet-android.png`. Regenerate with `npm run store:screenshots` in `app/` (see `app/resources/README.md`).
   - `release_notes: ./CHANGELOG.md`
7. **[CLAUDE]** Versioning, from `app/package.json` only:
   - `versionName` = the package version `X.Y.Z`; `versionCode = X × 10000 + Y × 100 + Z` (so `0.1.0` → 100, `1.2.3` → 10203). Minor and patch must stay at 99 or below.
   - `npm run version:apply` (in `app/`) writes them into `app/android/app/build.gradle` and the iOS project (`MARKETING_VERSION` → `CFBundleShortVersionString`, `CURRENT_PROJECT_VERSION` → `CFBundleVersion`).
   - `npm run version:check` fails if the native projects and `package.json` disagree; it runs in `app-ci` on every push and pull request.
8. **[CLAUDE]** [`CHANGELOG.md`](../../CHANGELOG.md) at the repository root in Keep a Changelog format. `node scripts/changelog.mjs X.Y.Z` (in `app/`) prints one version's section; the workflow uses it for the GitHub Release notes, and Zapstore reads the same section.
9. **[CLAUDE]** [`.github/workflows/android-release.yml`](../../.github/workflows/android-release.yml). On a pushed tag `vX.Y.Z` it:
   1. checks out the repo with its tags, sets up Node 22, JDK 21 and the Android SDK;
   2. runs `npm ci` and the **version check**: the tag must be `v` + the `package.json` version, the native projects must match it, and its versionCode must be **above every earlier `v*.*.*` tag** (Zapstore refuses a downgrade);
   3. takes that version's section from `CHANGELOG.md` (it fails if `## [X.Y.Z]` is missing);
   4. runs `npm run build` and `npx cap sync android`;
   5. runs the **no-Google dependency check** on the release runtime classpath and the merged release manifest (no Play Services, Firebase, ML Kit or Play Billing);
   6. runs `./gradlew assembleRelease`, which makes **one universal APK** (no ABI splits; R8/minify is off because Capacitor plugins are found by reflection, see the comment in `build.gradle`);
   7. **with the four secrets (option A):** decodes the keystore into a temporary file readable only by the runner, passes the passwords to Gradle as environment variables, verifies the APK with `apksigner verify --print-certs` (the log shows only the certificate's SHA-256 digest, and the job fails unless there is exactly one signer), and **deletes the keystore file** in a step that always runs. Secret values are never printed;
      **without them (option B):** builds the APK unsigned and says so in the job summary and the release notes;
   8. names the APK `myprepstock-X.Y.Z.apk` (unsigned: `myprepstock-X.Y.Z-unsigned.apk`), writes its SHA-256 to `myprepstock-X.Y.Z.apk.sha256`, and writes a job summary (version, versionCode, signed or not, checksum);
   9. in a separate job that alone has `contents: write`, creates the **GitHub Release** for the tag with the APK, the checksum file and the changelog section, using `gh release create` and the built-in `GITHUB_TOKEN`. Option A: the release is published, and Zapstore picks it up. Option B: the release is a **draft**, which Zapstore cannot see.

   No Nostr key or `zsp` runs in CI.
10. **[CLAUDE]** **Dry run** (to test the pipeline on any branch without releasing): on GitHub, open Actions → **android-release** → **Run workflow**, pick the branch, leave **"Dry run"** ticked, and run it. Every step up to the checksum runs (unsigned on a branch: the signing secrets live in the `release` environment, which only `v*` tags can use), the files are kept as the workflow artifact `android-release` for 7 days, and no GitHub Release is created. On a branch the notes fall back to the `[Unreleased]` section. With the GitHub CLI: `gh workflow run android-release.yml --ref <branch>`.

## C. First publish (by hand, once)
11. **[YOU]** Optionally, run the dry run of step 10 first. It builds unsigned on a branch; the first tag run shows whether signing works (the job waits for your approval of the `release` environment, then the summary says **signed**). A release tag must point at a commit on `main`, or the workflow stops.
12. **[YOU]** Release: in `CHANGELOG.md` rename `## [Unreleased]` to `## [X.Y.Z] - YYYY-MM-DD` (Claude can prepare this in the release PR, together with the version bump and `npm run version:apply`). Merge the PR, then push the tag yourself:
    `git tag vX.Y.Z && git push origin vX.Y.Z` (or approve Claude pushing it). Wait for the **android-release** workflow to finish and the GitHub Release to appear with `myprepstock-X.Y.Z.apk` and its `.sha256`.
    - **Option B only:** the release is a draft. Download `myprepstock-X.Y.Z-unsigned.apk`, sign it on your computer (`hotbox sign <apk>`, or `apksigner sign --ks myprepstock-release.jks <apk>`), rename it `myprepstock-X.Y.Z.apk`, upload it to the draft, **delete the unsigned asset and the old `.sha256`** (upload a new checksum if you like), then **edit the release notes**: remove the "Unsigned build" banner at the top and replace the file name and SHA-256 on the last line with those of the signed `myprepstock-X.Y.Z.apk` (`sha256sum myprepstock-X.Y.Z.apk`). Only then press **Publish release**.
13. **[YOU]** In the repo folder on your computer, run `zsp` with no arguments to start the wizard:
    - Release source: this GitHub repo (it reads `zapstore.yaml`).
    - **C1 certificate proof** (links the APK signing certificate to your npub, valid for 2 years): the wizard asks for your keystore, or uses hotbox, to sign the proof. Do this yourself; do not give Claude the keystore, passwords, nsec or `.env`.
    - Signer: **"Paste a bunker:// URL (recommended)"**, then paste the Amber URL.
    - Publish now.
    - For future releases, choose **"Let Zapstore publish them for you"**. Zapstore then indexes each new published GitHub release automatically and **no Nostr secret is ever needed in CI**.
14. **[YOU]** Open Zapstore on an Android phone (ideally a de-Googled one), find MyPrepstock, install it, and run the smoke test Claude provides. A status of `pending` after publishing means the relay is still running its checks.

## D. Every later release
- **[CLAUDE]** opens a release PR: the version bump in `app/package.json`, `npm run version:apply`, and the `CHANGELOG.md` section renamed from `[Unreleased]`.
- **[YOU]** merge it and push the tag `vX.Y.Z` (or approve Claude pushing it). CI builds, signs and attaches the APK, and Zapstore picks it up automatically.
- Option B only: **[YOU]** sign, upload and publish the draft as in step 12.
- After about 2 years, the C1 proof needs renewing. `zsp` renews it when run within 30 days of expiry, so run `zsp` by hand around then.

## Open questions to re-check before the first publish
- Whether Zapstore currently vets or allow-lists new publishers. This is unconfirmed; check zapstore.dev or ask in their community.
- Whether the "Let Zapstore publish them for you" option is still offered for this setup.
