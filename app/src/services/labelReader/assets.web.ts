// SPDX-License-Identifier: GPL-3.0-only
// The label reader's files on the PWA (ADR-0009): fetched from our own origin (`/ocr/…`, never a
// CDN) and kept in the `mp-ocr` cache. The service worker serves that cache first (vite.config.ts
// runtimeCaching), so the engine, which loads the same URLs, works offline afterwards. The files are
// not in the precache: the precache budget has no room for them (§18.1).
import { contentTypeOf, matchesFile, type AssetStore, type FileOutcome } from './assets';
import type { OcrFile } from './types';

export const OCR_CACHE = 'mp-ocr';

export interface CacheStoreOptions {
  /** The origin the files come from; this page's own origin by default. */
  origin?: string;
  fetchImpl?: typeof fetch;
  cachesImpl?: CacheStorage;
  isOnline?: () => boolean;
}

function concat(chunks: Uint8Array[], length: number): Uint8Array {
  const out = new Uint8Array(length);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

export function createCacheStore(options: CacheStoreOptions = {}): AssetStore {
  const origin = options.origin ?? globalThis.location?.origin ?? '';
  const fetchImpl = options.fetchImpl ?? ((input: RequestInfo | URL, init?: RequestInit) => fetch(input, init));
  const isOnline = options.isOnline ?? (() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  const open = async (): Promise<Cache | null> => {
    const store = options.cachesImpl ?? (typeof caches === 'undefined' ? undefined : caches);
    if (!store) return null;
    try {
      return await store.open(OCR_CACHE);
    } catch {
      return null;
    }
  };
  const urlOf = (file: OcrFile) => `${origin}/ocr/${file.path}`;
  // The service worker's `mp-ocr` route (CacheFirst) keeps every 200 response it fetched under the
  // same URL, before the hash check below and whatever its result. So an entry counts only once
  // its bytes matched the hash in this session; one that does not match is removed, or the route
  // would keep answering the next download with it.
  const checked = new Set<string>();

  return {
    async baseUrl() {
      return `${origin}/ocr/`;
    },
    async has(file) {
      const cache = await open();
      if (!cache) return false;
      const url = urlOf(file);
      const hit = await cache.match(url).catch(() => undefined);
      if (hit === undefined) return false;
      if (checked.has(url)) return true;
      let ok = false;
      try {
        ok = await matchesFile(file, new Uint8Array(await hit.arrayBuffer()));
      } catch {
        ok = false;
      }
      if (ok) checked.add(url);
      else await cache.delete(url).catch(() => false);
      return ok;
    },
    async fetchFile(file, onBytes, signal): Promise<FileOutcome> {
      const cache = await open();
      if (!cache) return 'failed';
      let response: Response;
      try {
        response = await fetchImpl(urlOf(file), { signal, credentials: 'omit' });
      } catch {
        if (signal?.aborted) return 'cancelled';
        return isOnline() ? 'failed' : 'offline';
      }
      if (!response.ok) return 'failed';
      // A `.gz` file sent with Content-Encoding arrives unpacked: progress in packed bytes.
      const unpacked = file.raw !== undefined && /gzip/i.test(response.headers.get('Content-Encoding') ?? '');
      const scale = unpacked && file.raw ? file.bytes / file.raw.bytes : 1;
      const chunks: Uint8Array[] = [];
      let received = 0;
      try {
        const reader = response.body?.getReader();
        if (reader) {
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            chunks.push(value);
            received += value.length;
            onBytes(Math.round(received * scale));
          }
        } else {
          const all = new Uint8Array(await response.arrayBuffer());
          chunks.push(all);
          received = all.length;
          onBytes(Math.round(received * scale));
        }
      } catch {
        if (signal?.aborted) return 'cancelled';
        return isOnline() ? 'failed' : 'offline';
      }
      const bytes = concat(chunks, received);
      if (!(await matchesFile(file, bytes))) {
        checked.delete(urlOf(file));
        await cache.delete(urlOf(file)).catch(() => false);
        return 'failed';
      }
      try {
        await cache.put(
          urlOf(file),
          new Response(bytes as Uint8Array<ArrayBuffer>, { headers: { 'Content-Type': contentTypeOf(file.path), 'Content-Length': String(bytes.length) } }),
        );
      } catch {
        return 'failed';
      }
      checked.add(urlOf(file));
      return 'done';
    },
    async prune(keep) {
      const cache = await open();
      if (!cache) return 0;
      let removed = 0;
      for (const request of await cache.keys().catch(() => [] as readonly Request[])) {
        let path: string;
        try {
          path = new URL(request.url).pathname;
        } catch {
          continue;
        }
        // Only the engine and language files; the reader's own chunks in this cache are left alone.
        if (!path.startsWith('/ocr/')) continue;
        if (keep.has(path.slice('/ocr/'.length))) continue;
        if (await cache.delete(request).catch(() => false)) removed += 1;
        checked.delete(request.url);
      }
      return removed;
    },
    async clear() {
      checked.clear();
      const store = options.cachesImpl ?? (typeof caches === 'undefined' ? undefined : caches);
      // Rejects when the cache cannot be removed ("Delete all data" says so).
      await store?.delete(OCR_CACHE);
    },
  };
}
