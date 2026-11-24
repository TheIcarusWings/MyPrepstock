// SPDX-License-Identifier: GPL-3.0-only
// OffHttp for iOS and Android: `CapacitorHttp.get` through the native bridge, so the request can
// carry the `MyPrepstock/<version> (hello@myprepstock.com)` User-Agent (docs/architecture.md 10.2
// rule 1). The global fetch patch stays disabled (T3: `CapacitorHttp: { enabled: false }`).
// @capacitor/core is imported dynamically so the PWA bundle never carries the bridge (3.2 rule 3).
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import type { HttpOptions, HttpResponse } from '@capacitor/core';
import type { OffHttp } from './types';

type NativeGet = (options: HttpOptions) => Promise<HttpResponse>;

async function loadCapacitorGet(): Promise<NativeGet> {
  const { CapacitorHttp } = await import('@capacitor/core');
  return (options) => CapacitorHttp.get(options);
}

export function createNativeHttp(load: () => Promise<NativeGet> = loadCapacitorGet): OffHttp {
  return {
    async get(url, headers, timeoutMs) {
      try {
        const get = await load();
        const res = await get({
          url,
          headers,
          connectTimeout: timeoutMs,
          readTimeout: timeoutMs,
          responseType: 'json',
        });
        let body: unknown = res.data;
        if (typeof body === 'string') {
          try {
            body = JSON.parse(body);
          } catch {
            body = null;
          }
        }
        return { status: res.status, body };
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        return /time(d)? ?out/i.test(msg)
          ? { networkError: true, timedOut: true }
          : { networkError: true };
      }
    },
  };
}
