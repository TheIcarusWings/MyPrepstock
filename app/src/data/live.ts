// SPDX-License-Identifier: GPL-3.0-only
// observe(query, callback): a liveQuery wrapper for services and ui/hooks (docs/architecture.md 11).
// The query re-runs whenever a row it read changes, whoever wrote it.
import { liveQuery } from 'dexie';

export function observe<T>(
  query: () => Promise<T> | T,
  onValue: (value: T) => void,
  onError?: (error: unknown) => void,
): () => void {
  const subscription = liveQuery(query).subscribe({
    next: onValue,
    error: (e: unknown) => onError?.(e),
  });
  return () => subscription.unsubscribe();
}
