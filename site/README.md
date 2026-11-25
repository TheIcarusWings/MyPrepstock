# MyPrepstock website

The marketing site for [myprepstock.com](https://myprepstock.com): a landing
page plus `/privacy` and `/support`, in ten languages: English at `/`, then `/pt` (pt-PT), `/es`, `/fr`, `/de`, `/it`, `/pl`, `/ru`, `/ja` and `/zh` (Simplified Chinese).

- **Stack:** [Astro](https://astro.build) (static output, no client framework), hand-written CSS,
  one small TypeScript file for behaviour, and a procedural [three.js](https://threejs.org)
  scene for the hero, loaded lazily.
- **Privacy:** no cookies, no analytics, no third-party requests. Fonts (Inter, Fraunces) are
  bundled and self-hosted. `../vercel.json` sets a Content-Security-Policy that only allows this origin.
- **Languages:** all copy lives in `src/i18n/<lang>.ts` (terms follow the app glossaries in `docs/i18n/`). Add strings to every file; `npm run check:i18n` verifies keys, placeholders and markup. Fonts: Inter/Fraunces Latin plus Latin Extended (Polish) and Inter Cyrillic (Russian) are self-hosted and fetched only when a page needs them; Japanese and Chinese use system CJK fonts. `npm run check:languages` (needs Playwright) tests every page, the language menu, hreflang and third-party requests.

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
- `src/scripts/scene.ts`: the 3D shelf. It never loads under `prefers-reduced-motion`
  or Save-Data; the poster images stand in for it.
- See `../docs/site/research.md` for the references and `../docs/site/assets.md` for asset sources.
