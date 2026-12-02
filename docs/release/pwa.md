# Release notes: PWA (app.myprepstock.com)

> Hosting is moving to the VPS with Coolify (ADR-0011 D7): see `docs/ops/coolify-hosting.md`. `app/Caddyfile` mirrors `app/vercel.json` below; until the Vercel projects are removed, change both together.

## Two Vercel projects, one repository

| Vercel project | Root Directory | Config | Domain | Content |
|---|---|---|---|---|
| `myprepstock` | repository root | `/vercel.json` (`cd site && npm run build`, output `site/dist`) | `myprepstock.com` | marketing site (`site/`) |
| `myprepstock-app` | `app` | `app/vercel.json` (`npm ci`, `npm run build`, output `dist`) | `app.myprepstock.com` | the PWA (`app/`) |

Both build from branch `main`. Pull requests get preview deployments of both projects. Without `app/vercel.json` the app project would run the root commands and fail; do not delete it. Vercel Hobby plan: the PWA has no donation or support row (architecture §10.7); nothing in `app/dist` links to a donation page.

## Headers (`app/vercel.json`)

- `Content-Security-Policy`: the policy of architecture §15.2. It equals the `<meta http-equiv>` tag in `app/index.html` plus `frame-ancestors 'none'`, which a meta tag cannot set. `app/tests/unit/pwa/vercel.test.ts` enforces this; change both together.
- `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy: camera=(self), microphone=(), geolocation=()` (the scanner needs the camera).
- `Cache-Control: public, max-age=0, must-revalidate` for `/`, client routes, `index.html`, `sw.js`, `workbox-*.js`, `registerSW.js`, `theme-init.js`, `manifest.webmanifest`.
- `Cache-Control: public, max-age=31536000, immutable` for `/assets/*` (hashed JS, CSS and the scanner `.wasm`), and `Content-Type: application/wasm` for the wasm.
- Rewrite: any path without a dot (and not under `assets/`, `icons/`, `fonts/`) serves `/index.html`, so deep links to client routes work and a missing file is a real 404.

## How updates reach users

1. Merge to `main`; Vercel builds and promotes. Hashed assets get new names; `index.html` and `sw.js` are revalidated on every request.
2. The browser checks `sw.js` on launch and about once a day. A changed worker installs and precaches the new files in the background, then **waits** (`registerType: 'prompt'`, no `skipWaiting`).
3. The app shows "Update ready" with Reload (en and pt-PT, `UpdatePrompt`). Tapping Reload activates the new worker and reloads. It never reloads by itself, so nobody loses a half-filled form. Closing all tabs also applies it on the next visit.
4. The first visit has no previous worker, so it activates at once and the app works offline right away.

## Checking after a deploy

```sh
curl -sI https://app.myprepstock.com/ | grep -iE 'content-security|cache-control|permissions|referrer|nosniff'
curl -sI https://app.myprepstock.com/sw.js | grep -i cache-control
curl -sI https://app.myprepstock.com/manifest.webmanifest | grep -i cache-control
curl -sI https://app.myprepstock.com/inventory | grep -iE '^HTTP|cache-control'   # 200, SPA fallback
# Pick a real hashed file from the page source:
curl -sI https://app.myprepstock.com/assets/<file>.wasm | grep -iE 'content-type|cache-control'
curl -s https://app.myprepstock.com/ | grep -ic donat                              # expect 0
```

Then in Chrome DevTools, Application tab: the manifest has no warnings and Install is offered; the service worker is activated; set Network to Offline, reload, and the app still opens.
