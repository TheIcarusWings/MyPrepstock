# ADR-0008: Refinements to the confirmed stack

**Status:** accepted, 24 Nov 2026.

## Context
The confirmed stack is: Ionic 8 + React + Vite + TypeScript; Capacitor 8.6.x; Dexie 4 with a snapshot file; zxing-wasm through `barcode-detector/ponyfill`; `@capacitor/local-notifications`; Open Food Facts v3.6 through `CapacitorHttp`; i18next (en, pt-PT); pdfmake; `cordova-plugin-purchase` on iOS only; no backend; no Google dependencies; sync-ready data. The spec may refine details; a deviation needs a record.

## Decision
**There is no deviation from the confirmed stack.** The spec adds these details:

| Area | Refinement | Reason |
|---|---|---|
| Reactivity | `dexie-react-hooks` (`useLiveQuery`) | The official React binding for Dexie live queries (ADR-0005). |
| Ids | `uuid` package, `v7` | Maintained UUIDv7 implementation; wrapped in `data/ids.ts`. |
| i18n | `react-i18next` and `i18next-icu` | The plan asks for ICU plurals; `i18next-icu` provides them. |
| Connectivity | `navigator.onLine` and window events, no `@capacitor/network` | Enough as a hint; every request has a timeout. One plugin fewer. |
| First-paint preferences | a `localStorage` mirror of appearance and language instead of `@capacitor/preferences` | Synchronous read before the database opens; the database stays the source of truth. `@capacitor/preferences` is not needed in v1. |
| Secure storage | not included | v1 stores no secret (the plan lists it as "only if a secret is ever stored"). |
| Opening links | `window.open`, handed to the system browser by Capacitor; no in-app browser plugin | Fewer plugins; verified in T20. |
| HTTP | `CapacitorHttp.get` called directly; the global `fetch` patch stays off | Only the Open Food Facts call needs a custom User-Agent; nothing else should be routed natively. |
| Product images | none | Owner decision with T30: no photos in the app; illustrations instead. Also keeps the network inventory to one call. |
| Android alarms | `SCHEDULE_EXACT_ALARM` removed from the merged manifest | The plan calls for inexact alarms. |
| Tests | Vitest, `fake-indexeddb`, `fast-check`, Testing Library, Playwright, axe-core | Development dependencies only. |
| PDF font | pdfmake's bundled Roboto | Covers Portuguese; no extra font work. |

## Consequences
- Extra runtime dependencies: `dexie-react-hooks`, `uuid`, `react-i18next`, `i18next-icu` (all MIT or Apache-2.0, no Google code, no network use).
- Plugins from the plan that v1 does not install: `@capacitor/preferences`, `@aparajita/capacitor-secure-storage`. They can be added later without changing the architecture.
- One conflict between the plan and older documents (the scanner rule in `CLAUDE.md`) is recorded in ADR-0003 and as open question Q4.
