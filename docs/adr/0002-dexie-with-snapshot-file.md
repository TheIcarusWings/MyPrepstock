# ADR-0002: Dexie (IndexedDB) with a snapshot file instead of SQLite

**Status:** accepted, 24 Nov 2026.

## Context
The app must store its data on the device on iOS, Android and in the browser. The options were IndexedDB through Dexie 4 on all three, or `@capacitor-community/sqlite` on native. SQLite gives durable app-container storage, but its web path depends on `jeep-sqlite` (last published August 2024), so the PWA would need a second storage backend, and it adds native libraries per ABI. IndexedDB is one code path, but storage inside the iOS WebView is not formally guaranteed against eviction.

## Decision
- IndexedDB through **Dexie 4** on every target, behind repositories, operations and queries (`data/`), so no other module knows the engine.
- A **safety net on native:** an automatic snapshot file written with `@capacitor/filesystem` to the app's data directory (debounced after changes, plus a daily copy, seven kept), in the same format as the user export. At start-up, an empty database with a valid snapshot leads to a Restore screen.
- The PWA calls `navigator.storage.persist()` and relies on Export as its backup.
- Data volume is small (hundreds of rows), so most queries read whole tables and filter in memory; indexes are few.

## Consequences
- One data layer to write and test (with `fake-indexeddb`).
- Reactivity for free through `liveQuery` (ADR-0005).
- No encryption at rest beyond the operating system's. The app stores no secrets, so this is acceptable for v1.
- A snapshot can be up to 60 seconds behind after a crash. Writes are atomic and an empty database never overwrites a good snapshot.
- On native the snapshot is included in the user's own device backup; the privacy policy says so.
- If volume or encryption needs grow, only `data/` is rewritten; the snapshot/export format is the migration path.
