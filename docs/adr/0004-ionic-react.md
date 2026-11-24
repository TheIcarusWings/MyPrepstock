# ADR-0004: Ionic 8 with React

**Status:** accepted, 24 Nov 2026.

## Context
The app ships to the App Store, where guideline 4.2 rejects apps that feel like wrapped websites, and to Android, where it should look like a Material app. The approved design has an iOS variant and a Material 3 variant of the same screens. One web codebase is required (it is also the PWA).

## Decision
Ionic Framework 8 with React, Vite and TypeScript. Ionic's adaptive components provide iOS styling and behaviour on iPhone (large titles, swipe back, sheets, action sheets) and Material styling on Android from the same component tree. The "Quiet Ledger" tokens from `kit.css` are mapped onto Ionic's CSS variables; Ionic's stock palettes are not used. Design-specific parts (meters, status badges, summary chips, the add-flow steps) are app components styled with the tokens.

## Consequences
- Native-feeling navigation and gestures without writing them.
- Platform differences are mostly Ionic's mode; the app decides only the navigation structure (tab bar with centre Scan, versus navigation bar plus FAB).
- Ionic's component styles need `style-src 'unsafe-inline'` in the CSP.
- The team must resist per-component mode overrides, which would make the two platforms drift.
- React is the most widely known option for the implementing models, and `dexie-react-hooks` fits it directly.
