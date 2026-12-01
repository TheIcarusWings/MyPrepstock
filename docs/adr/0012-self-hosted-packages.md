# ADR-0012: Self-hosted packages for Umbrel, StartOS and Synology

**Status:** accepted by the owner, 1 Dec 2026.

**Related:** ADR-0003 (WASM scanner, own origin), ADR-0009 (label reading: engine and language
data served from the app's origin, branch `label-ocr`), ADR-0010 and the sync spec (relay,
SYNC-121), ADR-0011 (D15: "use your own relay" is free), `docs/release/pwa.md` (headers, updates).

## 1. Decisions (owner)

| # | Decision | Date |
|---|---|---|
| S1 | **The self-hosted packages depend on no server run by the project.** Owner: "The self hosted version in umbrel, start9 etc should not depend on any servers from us." | 1 Dec 2026 |
| S2 | **Contents:** the PWA served from the home server now. When sync ships (1.x), the packages add a **private strfry relay** on the same server, used by default, free (ADR-0011 D15), never falling back to the project relay. | 1 Dec 2026 |
| S3 | **Distribution:** Umbrel through our own **community app store** first, then a PR to the **official Umbrel App Store**; StartOS 0.4 as a **sideloadable `.s9pk`** on GitHub Releases, then the **Start9 community registry**; Synology as a **Container Manager project** (Compose file) with a docs page, **no SPK**. | 1 Dec 2026 |
| S4 | **Start9's request to name AI models in PRs:** disclose AI assistance in general terms without naming a model (CLAUDE.md forbids model identifiers), and ask Start9 whether that is acceptable. | 1 Dec 2026 |
| S5 | **No platform login in front of the app** (Umbrel `PROXY_AUTH_ADD: "false"`): it serves public static files, holds no household data, and family members install it without the admin password. The server owner can turn the login back on. | 1 Dec 2026 |
| S6 | The Umbrel community store lives in **its own public repository** (`TheIcarusWings/myprepstock-umbrel`), created by the owner; `selfhost/umbrel/` here stays the source of truth. | 1 Dec 2026 |
| S7 | **A new app icon**, designed by Fable (Grok allowed for exploration), for the mobile apps, the PWA and these packages (`docs/design/icon-v2-brief.md`). Until it lands, the packages use the current icon. | 1 Dec 2026 |
| S8 | **Image builds:** a GitHub Actions workflow (ready for when the billing block on Actions is lifted) plus `selfhost/publish-image.sh` for the owner's Mac meanwhile. Images go to GHCR under the owner's account using only the workflow's built-in token or the owner's own `docker login`. | 1 Dec 2026 |

## 2. One image for every platform

`selfhost/Dockerfile` builds `app/` with `npm ci && npm run build` and serves `app/dist` with
**nginx-unprivileged** (Alpine), pinned by multi-arch digest and pulled from GHCR rather than
Docker Hub, which avoids Hub's pull limits for users.

- **Runs locked down:** non-root (uid 101), port 8080, a read-only root filesystem with a tmpfs
  `/tmp`, no capabilities, and a `HEALTHCHECK` on `/healthz`.
- **Mirrors `app/vercel.json`:** the same CSP and security headers, the same cache rules
  (revalidate `index.html`, `sw.js` and the manifest; hashed `assets/` and `ocr/` cached
  immutable), `application/wasm` for the scanner, and the SPA fallback for paths without a dot.
  `selfhost/test/smoke.sh` checks that the CSP stays equal to `app/vercel.json`.
- **No access log.** The server keeps no record of who opens the app.
- **Multi-arch:** `linux/amd64` and `linux/arm64`. The build stage runs on the build machine's
  own architecture, and the output is plain files, so no emulation is needed.
- **The Coolify hosting setup** (`docs/ops/coolify-hosting.md`) was not on any branch when this
  was written, so the nginx config copies `app/vercel.json` directly. When the Coolify setup
  lands, the two should share one config.

**Label reading (ADR-0009) works fully offline here with no app change.** Its engine and language
data are static files under `/ocr/` on the app's own origin, left out of the precache and cached
on first use. In the image they are part of `app/dist`, so the first "Read from label" downloads
them from the home server, not the internet. The nginx config already has the `/ocr/` rules.

**Platform folders hold only manifests:** `selfhost/umbrel/`, `selfhost/startos/`,
`selfhost/synology/`. User docs are in `docs/selfhost/`.

## 3. HTTPS per platform (feasibility)

Service workers (offline use) and `getUserMedia` (barcode camera) need a secure context. Plain
`http://` on a LAN address is not one, so this decided feasibility.

| Platform | Facts (checked 1 Dec 2026) | Our choice |
|---|---|---|
| Umbrel | umbrelOS 2.0 (22 Sep 2026) serves every app port over HTTP and HTTPS, with a per-device "Umbrel Local HTTPS CA". The `requiresHttps: true` manifest flag (needs `manifestVersion: 2.0`) opens the app over HTTPS [U1][U2]. umbrelOS 1.x is HTTP only. Tor `.onion` is a secure context only in Tor Browser [U3]. The Umbrel Tailscale app does not run `tailscale serve` [U4]. | `requiresHttps: true`, `manifestVersion: 2.0`; docs tell households to install the Umbrel CA on each device. |
| StartOS | 0.4.0 shipped 24 Jul 2026; current 0.4.2.1 (11 Nov 2026). LAN interfaces are HTTPS signed by the server's Root CA, which devices must trust; HTTP LAN addresses are hidden by default; clearnet domains get Let's Encrypt [S1]. | A `ui` interface on 0.4; docs tell households to trust the Root CA. |
| Synology | DSM reverse proxy (Login Portal → Advanced → Reverse Proxy) with a Let's Encrypt certificate for a public name (e.g. `synology.me` DDNS), assigned per proxy entry [Y1]. Synology's own KB was not reachable from the research session. | Container on `127.0.0.1:7737`, DSM reverse proxy with Let's Encrypt; a self-signed CA as the fallback. |

**Not verified from a session:** that browsers refuse to register a service worker after a
certificate warning is clicked through (expected for Chrome; to confirm on devices); the exact
DSM 7.3 menu names; the Umbrel CA install flow on iOS. These are in the device test steps in
`docs/selfhost/releasing.md`.

**Data is per origin.** Each household's data lives in the browser under the app's origin
(scheme, host, port). The Umbrel port is fixed at **7737** in both the community and official
packages so that moving between them keeps the origin. Users are told to keep one address and
export a backup before changing it.

## 4. Distribution and updates

| Platform | Package | How updates reach users |
|---|---|---|
| Umbrel | `umbrel-app.yml` + `docker-compose.yml`, image pinned `tag@sha256:<multi-arch index>` [U2]. Official id `myprepstock`; community id `myprepstock-app` (community ids must start with the store id), derived by `selfhost/umbrel/make-community-store.sh`. Passes Umbrel's `lint:apps` (apart from `submission`, filled with the PR URL). | Community store: push a new version to the store repo. Official store: a PR bumping `version`, the image tag and digest, with `releaseNotes`. umbrelOS offers the update. |
| StartOS | 0.4 TypeScript package (`@start9labs/start-sdk`), built with `make` into an `.s9pk`. Sideload from GitHub Releases; later the community registry (email submission; Start9 forks the repo) [S2]. The owner signs packages with their own key. | A new `.s9pk` with a new version in the version graph. |
| Synology | `compose.yaml`, run as a Container Manager project. | The owner publishes a new `compose.yaml` with the new digest; users rebuild the project. |

In every case, the app's own update prompt then applies the new build on each device
(`docs/release/pwa.md`).

**Licence.** GPL-3.0-only plus the app-store exception. Umbrel and Start9 list the licence
(`org.opencontainers.image.licenses`, the StartOS manifest's SPDX field). Neither requires more
than an open-source licence as far as their docs show [U2][S2]. Synology's Package Center terms
don't apply, because there is no SPK.

**Branding.** Umbrel's official store makes its own icon and gallery art from the logo and
screenshots in the PR (icons and gallery images are not committed to their repo). The community
store and StartOS use `selfhost/assets/icon.svg`, which must stay ≤ 40 KiB for StartOS.

## 5. Privacy

The self-hosted build contacts no MyPrepstock server. The only outside requests are the
user-chosen Open Food Facts lookups (already in the CSP and switchable off in Settings). Label
reading language data comes from the home server (section 2). The image is built with
`VITE_SELF_HOSTED=1` (`selfhost/Dockerfile`, `app/src/hosting.ts`, owner decision 1 Dec 2026): the
privacy texts say "this server" instead of naming app.myprepstock.com, in all ten languages, and
every file comes from the same origin; the public build is unchanged. `selfhost/test/smoke.sh` runs
`selfhost/test/no-host.sh` in the image (BusyBox, so no `grep --include`), which fails when the
built JavaScript, JSON or HTML names any `myprepstock.com` host; the contact address in the Open
Food Facts User-Agent is not a host. Umbrel's and Synology's compose files set
`no-new-privileges`; StartOS 0.4 subcontainers have no such option in the SDK. `selfhost/test/offline.mjs` checks
in Chromium that loading the app requests nothing from another origin, that the service worker
precaches the app, and that it reloads offline.

When sync ships, the self-hosted build needs a build-time default relay (the server's own,
for example `wss://<same host>/relay`) instead of the project relay. That is a small `app/`
change, to be designed with sync task S5.

## 6. Consequences

- One more release step: publish the image, then run `selfhost/set-image.sh` and update the
  three packages (`docs/selfhost/releasing.md`).
- Owner tasks: create the public store repository; make the GHCR package public after the first
  push; sign the `.s9pk`; send the Umbrel and Start9 submissions; test on real devices.
- The CSP and headers now live in three places: `app/index.html`, `app/vercel.json` and
  `selfhost/nginx/`. The smoke test keeps the nginx copy equal to `app/vercel.json`.

## 7. Sources (checked 1 Dec 2026)

- [U1] getumbrel/umbrel, `packages/ui/src/routes/settings/https-access.tsx` and `locales/en.json`, master, 25 Nov 2026; umbrelOS 2.0 announcement, 22 Sep 2026: https://alternativeto.net/news/2026/9/umbrel-announces-umbrelos-2-0-with-photos-new-ios-app-mcp-server-and-wider-gpu-support/
- [U2] getumbrel/umbrel-apps, `.agents/skills/umbrel-package-app/SKILL.md`, commit 96c0968 (1 Dec 2026); community store template: https://github.com/getumbrel/umbrel-community-app-store
- [U3] Tor Browser treats `.onion` as a secure context: https://bugzilla.mozilla.org/show_bug.cgi?id=1382359
- [U4] getumbrel/umbrel-apps, `tailscale/docker-compose.yml` (1 Dec 2026); Tailscale serve: https://tailscale.com/docs/reference/tailscale-cli/serve
- [S1] Start9Labs/start-technologies, `projects/start-os/docs/src/` (`lan.md`, `trust-ca.md`, `interfaces.md`, `clearnet.md`, `update-040.md`), master and tags `start-os/v0.4.0`, `v0.4.2.1`
- [S2] Start9Labs/start-technologies, `projects/start-sdk/docs/src/` (`manifest.md`, `publishing.md`, `sideloading.md`)
- [Y1] DSM reverse proxy and certificates (third-party guides; Synology KB not reachable): https://www.wundertech.net/synology-reverse-proxy-setup-config/ , https://mariushosting.com/synology-how-to-use-reverse-proxy-on-dsm-7/ ; Synology developer guide, package review: https://help.synology.com/developer-guide/appendix/publication_review.html
