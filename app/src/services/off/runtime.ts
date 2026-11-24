// SPDX-License-Identifier: GPL-3.0-only
// Builds the real client and queue with the transport for the platform (docs/architecture.md 3.2):
// CapacitorHttp on iOS and Android, fetch on the PWA. Loaded lazily by index.ts.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { createOffClient } from './client';
import { createWebHttp } from './http.web';
import type { OffDeps } from './ports';
import { createLookupQueue } from './queue';
import type { LookupQueue, OffClient, OffHttp } from './types';

export type OffRuntimeDeps = Omit<OffDeps, 'http'> & { http?: OffHttp };

export async function createOffRuntime(
  deps: OffRuntimeDeps,
): Promise<{ off: OffClient; lookupQueue: LookupQueue }> {
  let http = deps.http;
  if (!http) {
    if (deps.platform === 'web') http = createWebHttp();
    else {
      const { createNativeHttp } = await import('./http.native');
      http = createNativeHttp();
    }
  }
  const full: OffDeps = { ...deps, http };
  const off = createOffClient(full);
  return { off, lookupQueue: createLookupQueue(full, off) };
}
