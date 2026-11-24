// SPDX-License-Identifier: GPL-3.0-only
// When the lookup queue drains (docs/architecture.md 10.2 rule 5): at start-up, on resume and on
// reconnect. Kept apart from queue.ts so wiring it does not pull the client into the initial chunk.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import type { LookupQueue } from './types';

/** Drains now (start-up), on every resume and whenever the device comes back online. */
export function attachQueueTriggers(
  events: {
    onResume(cb: () => void): () => void;
    onOnlineChange(cb: (online: boolean) => void): () => void;
  },
  queue: LookupQueue,
): () => void {
  const drain = () => void queue.drain();
  const offResume = events.onResume(drain);
  const offOnline = events.onOnlineChange((online) => {
    if (online) drain();
  });
  drain();
  return () => {
    offResume();
    offOnline();
  };
}
