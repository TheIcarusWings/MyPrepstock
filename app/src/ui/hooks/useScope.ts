// SPDX-License-Identifier: GPL-3.0-only
// The Dashboard, Inventory and Expiring scopes (docs/design/go-bag.md G 3.7): ephemeral UI state
// (docs/architecture.md 11.1 rule 4), kept in memory for the session and reset on a cold start to At
// home (Dashboard) and All (lists). A scope naming a bag that is gone falls back (G 2.2). A link with
// `?scope=` (a notification, "See all N items in this bag", the Kit review) sets it.
import { useCallback, useMemo, useSyncExternalStore } from 'react';
import {
  parseScope,
  validDashboardScope,
  validListScope,
  type DashboardScope,
  type ListScope,
} from '../../domain/bag';
import type { Location } from '../../domain/types';

export type ScopeKey = 'dashboard' | 'inventory' | 'expiring';

const state: Record<ScopeKey, ListScope> = {
  dashboard: { kind: 'home' },
  inventory: { kind: 'all' },
  expiring: { kind: 'all' },
};
const listeners = new Set<() => void>();

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function setScope(key: ScopeKey, scope: ListScope): void {
  const current = state[key];
  if (current.kind === scope.kind && (current.kind !== 'bag' || (scope.kind === 'bag' && current.bagId === scope.bagId))) return;
  state[key] = scope;
  for (const cb of listeners) cb();
}

/** Applies a `?scope=` query to `key`; returns true when the query named a scope. */
export function applyScopeQuery(key: ScopeKey, search: string): boolean {
  const scope = parseScope(new URLSearchParams(search).get('scope'));
  if (!scope) return false;
  setScope(key, key === 'dashboard' && scope.kind === 'all' ? { kind: 'home' } : scope);
  return true;
}

/** Test hook: back to the cold-start scopes. */
export function resetScopes(): void {
  state.dashboard = { kind: 'home' };
  state.inventory = { kind: 'all' };
  state.expiring = { kind: 'all' };
  for (const cb of listeners) cb();
}

function useRaw(key: ScopeKey): ListScope {
  return useSyncExternalStore(subscribe, () => state[key]);
}

export function useDashboardScope(locations: readonly Location[] | undefined): [DashboardScope, (s: DashboardScope) => void] {
  const raw = useRaw('dashboard');
  const scope = useMemo<DashboardScope>(() => {
    const s: DashboardScope = raw.kind === 'bag' ? raw : { kind: 'home' };
    return locations ? validDashboardScope(s, locations) : s;
  }, [raw, locations]);
  const set = useCallback((s: DashboardScope) => setScope('dashboard', s), []);
  return [scope, set];
}

export function useListScope(key: 'inventory' | 'expiring', locations: readonly Location[] | undefined): [ListScope, (s: ListScope) => void] {
  const raw = useRaw(key);
  const scope = useMemo(() => (locations ? validListScope(raw, locations) : raw), [raw, locations]);
  const set = useCallback((s: ListScope) => setScope(key, s), [key]);
  return [scope, set];
}
