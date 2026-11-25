# ADR-0005: The database is the store

**Status:** accepted, 24 Nov 2026.

## Context
Every screen shows data that lives in IndexedDB and can be changed from several places: another screen, the add flow, an import, the lookup queue, an undo. A separate in-memory store (Redux, Zustand) would be a second copy of that data that has to be kept in step with the database.

## Decision
- Persistent state is read with Dexie `liveQuery` through one hook, `useLive` (a wrapper over `useLiveQuery` from `dexie-react-hooks`), and screen-level hooks built on it.
- Writes call operations in `data/`; components do not update local copies. The live query delivers the result.
- Derived values (readiness, expiry buckets, gaps) are computed in render by pure `domain/` functions and memoised; they are never stored.
- Short-lived UI state is React state. The add flow is a pure reducer in `domain/addFlow.ts` used with `useReducer`.
- Services are provided through React context.
- No global state library.

## Consequences
- A change made anywhere appears everywhere, including changes from background work.
- Domain logic is testable without React or a database; screens are thin.
- The first frame of a page has no data (`undefined`), so pages render skeletons of the same height.
- Reading whole small tables on each change is fine at this data size (budgeted in the spec); if it stops being fine, queries are narrowed inside `data/queries.ts` without touching screens.
- Background reactions (snapshot, notification reconcile) subscribe to the same live queries, debounced.
