// SPDX-License-Identifier: GPL-3.0-only
// Deterministic in-memory fakes for the Open Food Facts client (docs/architecture.md 3.2 rule 4):
// repositories, a scripted OffHttp that records every request, and a manual clock with sleeps.
// Used by the integration tests; usable by the `?fake=off` flag later.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import type {
  Barcode,
  Id,
  IsoInstant,
  Language,
  MetaValues,
  PendingLookup,
  Product,
  ScanCacheEntry,
} from '../../domain/types';
import type {
  MetaRepository,
  OffClock,
  OffSettingsSource,
  PendingLookupsRepository,
  ProductsRepository,
  ScanCacheRepository,
} from './ports';
import type { OffHttp } from './types';

export function createMemoryScanCache(): ScanCacheRepository & {
  rows: Map<Barcode, ScanCacheEntry>;
} {
  const rows = new Map<Barcode, ScanCacheEntry>();
  return {
    rows,
    get: async (b) => rows.get(b),
    put: async (e) => void rows.set(e.barcode, { ...e }),
  };
}

export function createMemoryPending(): PendingLookupsRepository & {
  rows: Map<Barcode, PendingLookup>;
} {
  const rows = new Map<Barcode, PendingLookup>();
  return {
    rows,
    get: async (b) => rows.get(b),
    list: async () => [...rows.values()].map((r) => ({ ...r })),
    put: async (e) => void rows.set(e.barcode, { ...e }),
    remove: async (b) => void rows.delete(b),
    clear: async () => rows.clear(),
  };
}

export function createMemoryProducts(): ProductsRepository & { rows: Map<Id, Product> } {
  const rows = new Map<Id, Product>();
  return {
    rows,
    get: async (id) => rows.get(id),
    findLiveByBarcode: async (b) =>
      [...rows.values()].find((p) => p.barcode === b && p.deletedAt === null),
    put: async (p) => void rows.set(p.id, { ...p }),
  };
}

export function createMemoryMeta(): MetaRepository & { rows: Map<string, unknown> } {
  const rows = new Map<string, unknown>();
  return {
    rows,
    get: async <K extends keyof MetaValues>(k: K) => rows.get(k) as MetaValues[K] | undefined,
    put: async <K extends keyof MetaValues>(k: K, v: MetaValues[K]) => void rows.set(k, v),
  };
}

export function createFakeSettings(
  initial: { lookupEnabled?: boolean; language?: Language } = {},
): OffSettingsSource & { value: { lookupEnabled: boolean; language: Language } } {
  const value = {
    lookupEnabled: initial.lookupEnabled ?? true,
    language: initial.language ?? 'en',
  };
  return { value, get: async () => ({ ...value }) };
}

/** A manual clock; `sleep` resolves when `advance` moves time past its deadline. */
export interface ManualTime extends OffClock {
  nowMs(): number;
  sleep(ms: number): Promise<void>;
  advance(ms: number): Promise<void>;
  set(iso: IsoInstant): void;
}

export function createManualTime(start: IsoInstant = '2026-11-24T09:00:00.000Z'): ManualTime {
  let ms = Date.parse(start);
  let timers: { at: number; resolve: () => void }[] = [];
  const flush = () => new Promise<void>((r) => setTimeout(r, 0));
  return {
    now: () => new Date(ms).toISOString(),
    nowMs: () => ms,
    set(iso) {
      ms = Date.parse(iso);
    },
    sleep(delay) {
      return new Promise<void>((resolve) => timers.push({ at: ms + delay, resolve }));
    },
    async advance(delta) {
      const target = ms + delta;
      for (;;) {
        await flush();
        const next = timers.filter((t) => t.at <= target).sort((a, b) => a.at - b.at)[0];
        if (!next) break;
        ms = Math.max(ms, next.at);
        timers = timers.filter((t) => t !== next);
        next.resolve();
      }
      ms = target;
      await flush();
    },
  };
}

export type FakeReply =
  | { status: number; body: unknown }
  | { networkError: true; timedOut?: boolean }
  /** Never answers until `release()` is called. */
  | { hang: true };

export interface FakeHttp extends OffHttp {
  requests: { url: string; headers: Record<string, string>; timeoutMs: number }[];
  /** Replies by barcode; the default answers 404. */
  replies: Map<Barcode, FakeReply | FakeReply[]>;
  release(barcode: Barcode, reply: { status: number; body: unknown }): void;
}

export function createFakeHttp(): FakeHttp {
  const replies = new Map<Barcode, FakeReply | FakeReply[]>();
  const hanging = new Map<Barcode, (r: { status: number; body: unknown }) => void>();
  const requests: FakeHttp['requests'] = [];
  return {
    requests,
    replies,
    release(barcode, reply) {
      hanging.get(barcode)?.(reply);
      hanging.delete(barcode);
    },
    async get(url, headers, timeoutMs) {
      requests.push({ url, headers: { ...headers }, timeoutMs });
      const barcode = /\/product\/(\d+)\.json/.exec(url)?.[1] ?? '';
      const configured = replies.get(barcode);
      const reply = Array.isArray(configured)
        ? configured.length > 1
          ? configured.shift()
          : configured[0]
        : configured;
      if (!reply)
        return { status: 404, body: { status: 'failure', result: { id: 'product_not_found' } } };
      if ('hang' in reply) return new Promise((resolve) => hanging.set(barcode, resolve));
      return reply;
    },
  };
}
