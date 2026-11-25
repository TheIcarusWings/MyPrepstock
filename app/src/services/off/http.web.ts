// SPDX-License-Identifier: GPL-3.0-only
// OffHttp for the PWA: plain `fetch` (docs/architecture.md 10.2 rule 1). The browser sets its own
// User-Agent (scripts may not), so identification goes in the query string (config.ts). No
// cookies, no referrer, no HTTP cache.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import type { OffHttp } from './types';

export function createWebHttp(fetchImpl: typeof fetch = (...a) => fetch(...a)): OffHttp {
  return {
    async get(url, headers, timeoutMs) {
      const controller = new AbortController();
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, timeoutMs);
      try {
        const res = await fetchImpl(url, {
          method: 'GET',
          headers,
          credentials: 'omit',
          cache: 'no-store',
          referrerPolicy: 'no-referrer',
          redirect: 'error',
          signal: controller.signal,
        });
        let body: unknown = null;
        try {
          body = await res.json();
        } catch {
          body = null;
        }
        return { status: res.status, body };
      } catch {
        return timedOut ? { networkError: true, timedOut: true } : { networkError: true };
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
