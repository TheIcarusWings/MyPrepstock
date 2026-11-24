# ADR-0001: Repository layout

**Status:** accepted, 24 Nov 2026.

## Context
The repository holds two deployable things: the app (web code plus Capacitor iOS and Android projects, also deployed as the PWA) and the marketing site, which is built in a separate session. They share no code and deploy to two Vercel projects. Capacitor expects `ios/` and `android/` next to `capacitor.config.ts`.

## Decision
- `app/` holds the app with its own `package.json` and lockfile. `app/ios/` and `app/android/` are committed.
- `site/` holds the marketing site with its own tooling. App tasks never touch it.
- `docs/`, the licence files, `CHANGELOG.md` and `zapstore.yaml` stay at the root.
- No workspace or monorepo tool. Inside `app/src` the code is split into `domain/`, `data/`, `services/`, `presets/`, `i18n/` and `ui/` with lint-enforced import rules.

## Consequences
- Each Vercel project sets its root directory (`app/` or `site/`); a change in one never rebuilds the other.
- CI workflows filter on paths.
- Commands run from `app/`. Root-level scripts are limited to release tooling.
- If shared code ever appears (for example design tokens used by the site), it is copied or a workspace is introduced then, by a new ADR.
