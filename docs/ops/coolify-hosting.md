# Runbook: website and web app on the VPS with Coolify

ADR-0011 D7, section 5.4 and task 1. This replaces the two Vercel projects in
`docs/release/pwa.md`. Private details (server address, SSH user, Coolify URL, server layout,
backup locations) are never written here; they are shown as `<PLACEHOLDERS>`. The owner enters
every secret in Coolify; no session sees them.

## What runs

| Coolify application | Base directory | Build | Domain (staging, then production) | Content |
|---|---|---|---|---|
| `myprepstock-site` | `/site` | `site/Dockerfile` (Node 22 build, then Caddy) | `staging.myprepstock.com`, then `myprepstock.com` | Astro website, 10 languages |
| `myprepstock-app` | `/app` | `app/Dockerfile` (Node 22 build, then Caddy) | `app-staging.myprepstock.com`, then `app.myprepstock.com` | the PWA |

Each image is a static build served by Caddy on port 80. Coolify's proxy terminates HTTPS
(Let's Encrypt, renewed automatically) and forwards to the container. The Caddyfiles copy the
Vercel behaviour exactly:

- **Website** (`site/Caddyfile`, as `/vercel.json`): `/pt` serves `pt.html`; `/pt.html`, `/pt/`,
  `/index.html` redirect (308) to the clean URL, keeping the query string; unknown paths get
  `404.html` with status 404. `/_astro/*` is `public, max-age=31536000, immutable`; everything else
  is `public, max-age=0, must-revalidate`. Same CSP, `nosniff`, `Referrer-Policy` and
  `Permissions-Policy` as today.
- **Web app** (`app/Caddyfile`, as `app/vercel.json`): any path with no dot, outside `assets/`,
  `icons/` and `fonts/`, serves `index.html` (SPA fallback); a missing file is a real 404.
  `/assets/*` (hashed JS, CSS, `.wasm`, language packs) is immutable for a year; `index.html`,
  `sw.js`, `workbox-*.js`, `registerSW.js`, `theme-init.js`, `manifest.webmanifest`, icons and
  fonts are revalidated on every request. `.wasm` is `application/wasm`, `.webmanifest` is
  `application/manifest+json`, `.traineddata` is `application/octet-stream`.
- Both: `Strict-Transport-Security: max-age=63072000` (as Vercel sends; no `includeSubDomains`,
  so other subdomains are not affected), no `Server` header, gzip/zstd, and 404s are `no-store`.
- OCR files (ADR-0009): put the engine `.wasm` and the `.traineddata` packs under `assets/` with a
  content hash in the name; they then get the year-long immutable cache. An unhashed file outside
  `assets/` is revalidated on each request, which is safe but slower.

`app/tests/unit/pwa/caddy.test.ts` keeps the app CSP equal to the meta CSP in `app/index.html`
(plus `frame-ancestors`). Change `app/index.html`, `app/vercel.json` and `app/Caddyfile` together
until the Vercel projects are deleted.

## 1. Read-only checks (before anything changes)

Run on the server from a session on the owner's Mac; report in chat, never in the repo:
Coolify version and existing projects, the proxy (Traefik or Caddy) and its certificate resolver,
ports 80 and 443, how DNS for myprepstock.com is managed, and what Coolify backs up today.
Ask the owner before changing anything that other services share (proxy settings, Coolify
instance settings, other projects).

## 2. Create the applications in Coolify (owner, in the Coolify UI)

0. Source (once): Integrations > Sources > New > GitHub App, name `myprepstock-coolify`, not
   system wide. Start "Register with GitHub" from Coolify's **public** URL (`<COOLIFY_PUBLIC_URL>`),
   signed in there: GitHub returns to that URL, and the hand-off is lost if that session is not
   signed in. Install the App on **Only select repositories** > `TheIcarusWings/MyPrepstock`. The
   App's keys stay in Coolify; nobody copies them.
1. Projects > New project `MyPrepstock`, environment `production`.
2. Add resource > Git Repository (with GitHub App) > `myprepstock-coolify` >
   `TheIcarusWings/MyPrepstock`, branch `main` (the staging run used the PR branch).
3. Build pack **Dockerfile**. Base directory `/site`, Dockerfile location `/Dockerfile` (it is
   relative to the base directory: `/site/Dockerfile` would resolve to `/site/site/Dockerfile`).
   Edit Networking > Ports exposes `80`, no port mapping. Name `myprepstock-site`.
4. Domains: remove the generated sslip.io address; Add Domain `https` + `staging.myprepstock.com`,
   port 80. Coolify also adds a `www.` twin: remove it (it has no DNS record, and a name that cannot
   be validated can hold up the certificate). When removing, leave "delete the DNS record" off.
5. Leave basic auth off. No environment variables are needed: both builds are public static files.
6. Healthcheck: the image has one (`wget` on `/`); Coolify can use it as is.
7. Repeat for `myprepstock-app` with base directory `/app` and domain
   `https://app-staging.myprepstock.com`.
8. Auto deploy is on by default for GitHub App sources (a webhook on every push to the branch).
   The server builds one deployment at a time, so the second app queues behind the first.

## 3. DNS for staging (owner, at the DNS provider)

| Type | Name | Value |
|---|---|---|
| A | `staging` | `<VPS_IPV4>` |
| AAAA | `staging` | `<VPS_IPV6>` (only if the server has IPv6 and the proxy listens on it) |
| A | `app-staging` | `<VPS_IPV4>` |
| AAAA | `app-staging` | `<VPS_IPV6>` (same condition) |

TTL 300. If the DNS provider proxies traffic (an orange cloud or similar), turn the proxy off for
these records so the certificate challenge reaches the server. Then Deploy both applications.

## 4. Verify staging

```sh
scripts/check-hosting.sh https://staging.myprepstock.com https://app-staging.myprepstock.com
```

It checks every website page in all 10 languages (200, headers), the redirects and the 404 page,
and for the app: client routes, the shell, `sw.js`, `workbox-*.js`, the manifest, a hashed asset,
the scanner `.wasm` (immutable, `application/wasm`) and a missing file. It must end with
"All checks passed."

Then in Chrome on `https://app-staging.myprepstock.com` (DevTools, Application tab and Console):

- [ ] The console shows no CSP errors on the website and the app (open a few pages, scan screen).
- [ ] The manifest has no warnings and Install is offered; install it.
- [ ] The service worker is activated. Network > Offline, reload: the app still opens; add an item.
- [ ] Update: merge a visible change to `main` (or Redeploy in Coolify after a commit). Reopen the
      app: "Update ready" appears; Reload shows the new build. It never reloads by itself.
- [ ] Choosing another language (for example Deutsch) loads it, and it still works offline.

## 5. Cutover (owner)

Lower the TTL of the current `@`, `www` and `app` records to 300 a day before. Then:

1. In Coolify, add the production domains to each application (keep the staging ones for now):
   site: `https://myprepstock.com,https://www.myprepstock.com`; app: `https://app.myprepstock.com`.
   Coolify redirects `www` to the apex if "Direction" is set to non-www.
2. At the DNS provider, replace the Vercel records:

   | Type | Name | Old value (Vercel) | New value |
   |---|---|---|---|
   | A | `@` | Vercel IP | `<VPS_IPV4>` |
   | AAAA | `@` | (none) | `<VPS_IPV6>` (if available) |
   | CNAME or A | `www` | Vercel | A `<VPS_IPV4>` (and AAAA if available) |
   | CNAME | `app` | Vercel | A `<VPS_IPV4>` (and AAAA if available) |

   Leave MX, TXT (SPF, DKIM, DMARC, verification) and any other records untouched.
3. Wait for the certificates (Coolify proxy logs, or `curl -I https://myprepstock.com`).
4. Run `scripts/check-hosting.sh https://myprepstock.com https://app.myprepstock.com`.

Existing PWA installs keep working: the origin `app.myprepstock.com` does not change, so the data
on the device, the installed app and the service worker stay. The next `sw.js` check picks up the
build from the VPS like any other update.

### Rollback

Point `@`, `www` and `app` back to the Vercel values in the table above. The Vercel projects stay
untouched until the new hosting has been stable for at least a few days; with TTL 300 a rollback
takes effect within minutes. Remove the Vercel projects only after that (owner).

### After cutover

- [ ] `scripts/check-hosting.sh` passes on the production domains.
- [ ] Remove the staging domains from both applications, then their DNS records.
- [ ] Add `https://myprepstock.com` and `https://app.myprepstock.com` to the owner's uptime monitor.
- [ ] Search Console / Bing: the sitemap still resolves (`/sitemap.xml`).
- [ ] After a few stable days: raise the DNS TTL again, delete the Vercel projects, then remove
      `vercel.json`, `app/vercel.json`, `app/tests/unit/pwa/vercel.test.ts` and update
      `docs/release/pwa.md` and `site/scripts/serve.mjs` (which reads `vercel.json`).

## 6. Backups

The website and the app are static builds from Git: the repository is the source of truth and any
build can be redone with Redeploy. What needs a backup is the **Coolify configuration** (the
applications, domains and settings), which lives in Coolify's own database.

- Coolify > Settings > Backup: enable the scheduled backup of the Coolify database (daily), with
  an S3-compatible destination **off the server** (`<BACKUP_DESTINATION>`). A copy on the same
  server is not a backup.
- Keep `<COOLIFY_ENV_FILE>` (Coolify's `.env`, which holds `APP_KEY`) in the owner's password
  manager: the database backup cannot be restored without it.
- Test a restore once (owner), as ADR-0011 section 5.4 requires.

Nothing user-related is stored by these two applications: the app's data lives on each device.

## 7. Deploying after this

Merge to `main`. Coolify builds both images and swaps the containers when the healthcheck passes.
No session needs server access to ship. To roll back a bad build: Coolify > application >
Deployments > pick the previous one > Redeploy.
