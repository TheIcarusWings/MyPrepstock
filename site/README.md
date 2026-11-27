# MyPrepstock website

The marketing site for [myprepstock.com](https://myprepstock.com): a landing
page plus `/privacy` and `/support`, in ten languages: English at `/`, then `/pt` (pt-PT), `/es`, `/fr`, `/de`, `/it`, `/pl`, `/ru`, `/ja` and `/zh` (Simplified Chinese).

The landing page exists in three versions that share everything below the hero:

| URL | Hero | Indexed |
|-----|------|---------|
| `/`, `/<lang>` | An interactive cutaway house (`src/views/Home.astro`, `src/scripts/house.ts`) | yes |
| `/backpack`, `/<lang>/backpack` | An interactive go-bag (`src/views/Backpack.astro`, `src/scripts/bag.ts`) | yes |
| `/photos`, `/<lang>/photos` | The earlier photo version (`src/views/Photos.astro`) | no (`noindex`, not in the sitemap) |

The house and the go-bag link to each other through the "At home / Go-bag" switch
(`src/components/WhereSwitch.astro`). They are two places the same inventory covers, not modes of the app.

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
npm run assets       # regenerate the house posters, social images and icons (needs Playwright's Chromium); build before and after
npm run screenshots  # review screenshots + checks, written to ../docs/site/screenshots/
```

## Deploying

The root `vercel.json` builds this folder: `cd site && npm ci`, `cd site && npm run build`,
output `site/dist`. The app itself is a separate project and is not part of this build.

## Where things are

- `src/views/` page bodies, shared by both languages; `src/pages/` only maps URLs to them.
- `src/components/*Screen.astro` and `src/styles/kit.css`: app mockups, ported from the approved
  design in `docs/design/` (branch `docs/approved-design`). Keep them faithful to it.
- `src/scripts/house.ts` and `src/scripts/bag.ts`: the 3D house and go-bag, built in code. They load on
  the first interaction and never under `prefers-reduced-motion` or Save-Data; the poster images in
  `public/img/` stand in, one per openable place, and every room, pocket and item is also a real button.
- `src/scripts/common.ts`: behaviour shared by the landing pages (theme, calculator, privacy ledger);
  `site-house.ts` runs the house demo on top of it. `site-backpack.ts` and `site.ts` (photo version)
  still carry their own copy of the shared part.
- See `../docs/site/research.md` for the references and `../docs/site/assets.md` for asset sources.
