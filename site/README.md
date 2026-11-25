# MyPrepstock website

The marketing site for [myprepstock.com](https://myprepstock.com): a landing
page plus `/privacy` and `/support`, in English and Portuguese (pt-PT under `/pt`).

- **Stack:** [Astro](https://astro.build) (static output, no client framework), hand-written CSS,
  one small TypeScript file for behaviour, and a procedural [three.js](https://threejs.org)
  go-bag for the hero, loaded lazily.
- **Privacy:** no cookies, no analytics, no third-party requests. Fonts (Inter, Fraunces) are
  bundled and self-hosted. `../vercel.json` sets a Content-Security-Policy that only allows this origin.
- **Languages:** all copy lives in `src/i18n/en.ts` and `src/i18n/pt.ts`. Add strings to both.

## Commands

```bash
npm ci
npm run dev          # local development
npm run build        # static site in dist/
npm run preview      # serve dist/ the way Vercel does (clean URLs, headers)
npm run assets       # regenerate hero posters, social images and icons (needs Playwright's Chromium)
npm run screenshots  # review screenshots + checks, written to ../docs/site/screenshots/
```

## Deploying

The root `vercel.json` builds this folder: `cd site && npm ci`, `cd site && npm run build`,
output `site/dist`. The app itself is a separate project and is not part of this build.

## Where things are

- `src/views/` page bodies, shared by both languages; `src/pages/` only maps URLs to them.
- `src/components/*Screen.astro` and `src/styles/kit.css`: app mockups, ported from the approved
  design in `docs/design/` (branch `docs/approved-design`). Keep them faithful to it.
- `src/scripts/bag.ts`: the 3D go-bag (drag to turn, pinch or ctrl+wheel to zoom, tap a pocket
  to open it, tap an item to log it). `src/scripts/site.ts` owns the state, so the buttons under
  the bag do exactly what the 3D does. The scene never loads under `prefers-reduced-motion` or
  Save-Data; the poster images in `public/img/` stand in for it, one per open pocket.
  `/?poster` and `/?poster=front` (lid, main, left, right) render a still, which is how
  `npm run assets` captures them.
- See `../docs/site/research.md` for the references and `../docs/site/assets.md` for asset sources.
