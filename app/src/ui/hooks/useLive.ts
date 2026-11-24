// SPDX-License-Identifier: GPL-3.0-only
// useLive(query, deps): the one bridge from Dexie live queries to React (docs/architecture.md 11.1
// rule 1, ADR-0005). The only file that imports dexie-react-hooks (section 3.1). The query re-runs
// whenever a row it read changes, whoever wrote it. Returns `undefined` while loading: pages render
// their skeleton for that frame (rule 6).
import { useLiveQuery } from 'dexie-react-hooks';
import type { DependencyList } from 'react';

export function useLive<T>(query: () => Promise<T> | T, deps: DependencyList): T | undefined {
  return useLiveQuery(query, [...deps]);
}
