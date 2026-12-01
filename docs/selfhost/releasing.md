# Releasing the self-hosted packages (owner runbook)

For the owner. Decisions and background: [ADR-0012](../adr/0012-self-hosted-packages.md). No step
here needs a secret in the repo or the chat. Registry logins and signing keys stay on the
owner's Mac or in GitHub's own token.

## 1. Publish the image

The image is `ghcr.io/theicaruswings/myprepstock:<version>`, for amd64 and arm64. The version is
`app/package.json`'s.

**With GitHub Actions** (once billing allows): push the release tag `v<version>`, the same tag
as the Android release. `.github/workflows/selfhost-image.yml` smoke-tests and pushes the image
using the built-in `GITHUB_TOKEN`. The job summary shows the digest.

**Image only, without an app release:** Actions → "Self-hosted image" → Run workflow on `main`,
with **publish** ticked. It publishes `app/package.json`'s version and creates no tag and no
GitHub Release. A later `v<version>` tag rebuilds and re-points the same tag. Manifests pinned by
digest keep the image they were tested with, because GHCR keeps the old version untagged.

**From the Mac:**

```sh
# once: Docker Desktop with buildx; log in with a GitHub token that has write:packages
docker login ghcr.io -u <your GitHub user>      # you type the token at the prompt
git checkout v<version>                          # a clean checkout of the release commit
selfhost/publish-image.sh                        # builds, smoke-tests, pushes, prints the digest
```

**First push only:** on GitHub, open Packages → `myprepstock` → Package settings, set
visibility to **Public**, and link it to the repository. Umbrel requires public images.

## 2. Pin the new image in the packages

```sh
selfhost/set-image.sh <version> sha256:<digest printed above>
```

This updates the Umbrel compose file and manifest version and the Synology `compose.yaml`. Then
update the StartOS package version (section 5). Write release notes for each platform from the
CHANGELOG. Commit on a branch and open a PR as usual.

## 3. Umbrel

**Community store** (repository `TheIcarusWings/myprepstock-umbrel`, public, created by you):

```sh
git clone https://github.com/TheIcarusWings/myprepstock-umbrel ../myprepstock-umbrel
selfhost/umbrel/make-community-store.sh ../myprepstock-umbrel
cd ../myprepstock-umbrel && git add -A && git commit -m "MyPrepstock <version>" && git push
```

For an update, set `releaseNotes` in the generated `umbrel-app.yml` before committing.

**Official Umbrel App Store** (once the community version is tested on a real Umbrel):

1. Fork `getumbrel/umbrel-apps` and copy `selfhost/umbrel/myprepstock/` to the fork as
   `myprepstock/`.
2. Run `npm run lint:apps -- myprepstock --check-images` in the fork.
3. Open a PR with: the app and version, upstream repository, image source
   (`selfhost/Dockerfile`), the testing you did, screenshots, and the logo (Umbrel makes the
   store art). Explain `PROXY_AUTH_ADD: "false"`: public static files, no server-side data,
   family members install it without the Umbrel password. Explain `security_opt:
   [no-new-privileges:true]` too (the linter warns `access.security_opt`): it only takes rights
   away; the nginx process can never gain privileges, on top of `cap_drop: ALL`, a read-only root
   and a non-root user.
4. Put the PR URL in `submission:` in both copies, the fork and `selfhost/umbrel/`.
5. For updates: a PR that bumps `version` and the image tag and digest together, with
   `releaseNotes`.

## 4. Synology

Attach `selfhost/synology/compose.yaml` to the GitHub Release. Users replace their file and
rebuild the project ([synology.md](synology.md#updating)).

## 5. StartOS

The package is `selfhost/startos/` (StartOS 0.4, `@start9labs/start-sdk` 4.1.0, so StartOS 0.4.1
or later). Per-release steps are in `selfhost/startos/UPDATING.md`: `set-image.sh` sets the image
tag; add a new version in `startos/versions/` with release notes.

**Build and sign on the Mac** (needs Docker, Node 22, `jq` and `start-cli`). The image must
already be on GHCR, because the build pulls it into the `.s9pk`.

```sh
curl -fsSL https://start9.com/start-cli/install.sh | sh     # once
start-cli s9pk init-workspace <folder that contains your MyPrepstock checkout>
                                                           # once: creates YOUR signing key there;
                                                           # never commit it or paste it anywhere
cd MyPrepstock/selfhost/startos && npm ci && make          # both architectures
```

Attach `myprepstock_x86_64.s9pk` and `myprepstock_aarch64.s9pk` to the GitHub Release. To
install on your own server: StartOS **Sideload**, or `start-cli auth login` and `make install`.

**Start9 community registry** (after a real install, uninstall and reinstall test on StartOS):

- Email submissions@start9.com with the repository link. Start9 forks it into Start9-Community,
  and later changes are PRs against that fork.
- Start9 will probably prefer a standalone repository (e.g. `myprepstock-startos`) with its CI
  workflows over a subfolder. If they ask, split `selfhost/startos/` out with `git subtree split`.
- Their PR template asks for the AI model used. Per ADR-0012 S4, write "written with AI
  assistance" without naming a model, and ask whether that is acceptable.
- They require the newest SDK at submission time; bump `@start9labs/start-sdk` then.

**Not verified in the build session:** `make` (start-cli not available there) and declaring the
service with no volume at all. If install or backup fails on that, switch to `volumes: ['main']`
with `sdk.Backups.ofVolumes('main')` (see `startos/backups.ts`).

## 6. Device test steps (before the first public release)

None of these could run in the build session. Tick each on real hardware.

**Image (any Docker host, e.g. the Mac):**
- [ ] `selfhost/test/smoke.sh` passes.
- [ ] With the image running (`docker run -d -p 127.0.0.1:18080:8080 --read-only --tmpfs /tmp
  myprepstock:test`), `NODE_PATH=app/node_modules node selfhost/test/offline.mjs` passes (after
  `npm ci` in `app/`, which brings Playwright).
- [ ] `docker run --platform linux/arm64 ...` starts and becomes healthy (on Apple Silicon, or
  any arm64 machine).

**Umbrel (umbrelOS 2.x, ideally one x86 and one Raspberry Pi):**
- [ ] The community store adds and MyPrepstock installs; the app opens at
  `https://umbrel.local:7737` without asking for the Umbrel login.
- [ ] Without the Umbrel CA installed: the warning page appears. After clicking through, does
  the app install for offline use? (Expected: no. Record the result in ADR-0012 section 3.)
- [ ] Install the Umbrel CA on an iPhone (with full trust), an Android phone and a Mac. No
  warning appears.
- [ ] iPhone Safari: Add to Home Screen; airplane mode; open it; the inventory works; add an
  item.
- [ ] Android Chrome: Install app; offline; scan a barcode with the camera (the lookup fails
  quietly offline).
- [ ] Label reading: the first "Read from label" downloads from the Umbrel with no internet (cut
  the router's uplink); it then works offline.
- [ ] Update: install a newer package version; the app shows "Update ready"; Reload; the data is
  kept.
- [ ] Restart the Umbrel; the app still opens; no data loss (the data is on the phone anyway).

**StartOS 0.4.x:**
- [ ] Sideload the `.s9pk`; the service starts and its health check is green.
- [ ] Trust the Root CA on a phone; open the LAN `.local` HTTPS address; install; offline; camera.
- [ ] Update to a newer `.s9pk`; "Update ready" appears.

**Synology (DSM 7.2/7.3, Container Manager):**
- [ ] The project builds from `compose.yaml`; the container is healthy.
- [ ] Reverse proxy plus Let's Encrypt; the HTTPS address opens with no warning; install;
  offline; camera.
- [ ] Update by changing the `image:` line and running Build; "Update ready" appears.
- [ ] Correct any DSM menu names in [synology.md](synology.md) that differ.
