// SPDX-License-Identifier: GPL-3.0-only
// The data-dependent composition root (docs/architecture.md 3.2, 6.2, 10.2, 10.4, 11.4): start-up
// outcomes E12 / E13 / E15, the OFF client over the T4 repositories, the backup writer on pause,
// lookup switch off → queue cleared, persistent storage after onboarding.
import { waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { pendingLookupsRepository, metaRepository } from '../data/repositories';
import { VERSIONS, type SchemaVersionDef } from '../data/db';
import { STORES_V1 } from '../data/schema';
import { countingIds, sampleData } from '../test/dataHarness';
import { createFakeClock } from '../test/fakeClock';
import { makeDb } from '../test/makeDb';
import { createFakeSnapshotFiles } from './backup/files.fake';
import { createFakeHttp } from './off/off.fake';
import { createFakePlatform } from './platform/platform.fake';
import { snapshotFiles, startServices, type StartServicesOptions } from './runtime';
import { createFakeScanner } from './scanner/scanner.fake';

function setup(over: Partial<StartServicesOptions> = {}) {
  const clock = createFakeClock();
  const platform = createFakePlatform();
  const files = createFakeSnapshotFiles(() => clock.now());
  const http = createFakeHttp();
  const persist = vi.fn(async () => true);
  const options: StartServicesOptions = {
    db: makeDb(),
    clock,
    newId: countingIds(),
    files,
    offHttp: http,
    storage: { persist, persisted: async () => false },
    ...over,
  };
  const start = () => startServices({ platform, scanner: createFakeScanner() }, options);
  return { clock, platform, files, http, persist, start, options };
}

async function startOk(over: Partial<StartServicesOptions> = {}) {
  const s = setup(over);
  const result = await s.start();
  if (result.status !== 'ok') throw new Error(result.status);
  return { ...s, result, services: result.services };
}

const PENDING = {
  barcode: '5601234567890',
  productId: null,
  attempts: 0,
  lastAttemptAt: null,
  nextAttemptAt: '2030-01-01T00:00:00.000Z',
  createdAt: '2026-11-24T09:00:00.000Z',
};

describe('startServices: the database opens', () => {
  it('seeds a new database and exposes the repositories', async () => {
    const { services } = await startOk();
    const settings = await services.repositories.settings.get();
    expect(settings.onboardingCompletedAt).toBeNull();
    expect(await services.repositories.locations.listSorted()).toHaveLength(4);
    expect(services.off.attribution.name).toBe('Open Food Facts');
  });

  it('the OFF client reads and writes through the T4 repositories', async () => {
    const { services, http } = await startOk();
    http.replies.set('5601234567890', {
      status: 200,
      body: {
        status: 'success',
        product: {
          code: '5601234567890',
          product_name: 'Água',
          quantity: '1.5 L',
          product_quantity: '1500',
          product_quantity_unit: 'ml',
          categories_tags: ['en:waters'],
          lang: 'pt',
        },
      },
    });
    const res = await services.off.lookup('5601234567890');
    expect(res).toMatchObject({ status: 'found', fromCache: false });
    // Cached locally (§10.2 rule 4): the second lookup sends nothing.
    expect(await services.off.lookup('5601234567890')).toMatchObject({
      status: 'found',
      fromCache: true,
    });
    expect(http.requests).toHaveLength(1);
    expect(await services.off.resolveBarcode('5601234567890')).toMatchObject({ kind: 'foundNew' });
  });

  it('begin(): the queue drains at start, lookup off clears it, onboarding requests persistence once', async () => {
    const { services, result, persist } = await startOk();
    await pendingLookupsRepository.put({ ...PENDING });
    const stop = result.begin();
    expect(persist).not.toHaveBeenCalled();

    await services.repositories.settings.update({ lookupEnabled: false });
    await waitFor(async () => expect(await pendingLookupsRepository.list()).toEqual([]));

    await services.repositories.settings.update({
      onboardingCompletedAt: '2026-11-24T09:05:00.000Z',
    });
    await waitFor(() => expect(persist).toHaveBeenCalledTimes(1));
    await waitFor(async () => expect(await metaRepository.get('storagePersisted')).toBe(true));
    await services.repositories.settings.update({ targetDays: 14 });
    await new Promise((r) => setTimeout(r, 20));
    expect(persist).toHaveBeenCalledTimes(1);
    stop();
  });

  it('begin(): app going to the background writes the safety copy', async () => {
    const { services, result, platform, files } = await startOk();
    await services.repositories.settings.update({
      onboardingCompletedAt: '2026-11-24T09:05:00.000Z',
    });
    const stop = result.begin();
    await services.backup.whenIdle();
    await services.repositories.household.update({ adults: 3 });
    platform.emitPause();
    await waitFor(() => expect(files.files.has('latest.json')).toBe(true));
    await services.backup.whenIdle();
    expect(JSON.parse(files.files.get('latest.json')!.text).data.household[0].adults).toBe(3);
    stop();
  });
});

describe('startServices: start-up errors (§16.4)', () => {
  it('E15: no IndexedDB → unavailable', async () => {
    const idb = {
      open: () => {
        throw new Error('blocked');
      },
    } as unknown as IDBFactory;
    const { start } = setup({ idb });
    expect(await start()).toEqual({ status: 'unavailable' });
  });

  it('E13: data from a newer version → newerVersion', async () => {
    const name = `newer-${Date.now()}`;
    const v5: SchemaVersionDef = { version: 5, stores: STORES_V1 };
    const newer = makeDb([...VERSIONS, v5], name);
    await newer.open();
    newer.close();
    const { start } = setup({ db: makeDb(VERSIONS, name) });
    expect(await start()).toEqual({ status: 'newerVersion', storedVersion: 5 });
  });

  it('E12: a failing upgrade → upgradeFailed, and what can be read is exported', async () => {
    const name = `failing-${Date.now()}`;
    const old = makeDb(VERSIONS, name);
    await old.open();
    for (const [table, rows] of Object.entries(sampleData())) await old.table(table).bulkAdd(rows);
    old.close();
    const broken: SchemaVersionDef = {
      version: 5,
      stores: STORES_V1,
      upgrade: () => {
        throw new Error('boom');
      },
    };
    const { start, platform } = setup({ db: makeDb([...VERSIONS, broken], name) });
    const result = await start();
    expect(result).toMatchObject({ status: 'upgradeFailed', storedVersion: 4 });
    if (result.status !== 'upgradeFailed') return;
    expect(await result.exportReadable()).toBe('shared');
    expect(platform.calls.shared).toEqual([
      { fileName: 'myprepstock-recovery-2026-11-24.json', mimeType: 'application/json' },
    ]);
  });
});

describe('startServices: the fake snapshot files (`?fake=backup`)', () => {
  it('stamp file times with the injected clock, not the system time', async () => {
    const clock = createFakeClock('2031-05-06T07:08:09.000Z');
    const files = await snapshotFiles(
      { platform: createFakePlatform(), scanner: createFakeScanner() },
      { fake: new Set(['backup']) },
      clock,
    );
    await files.writeAtomic('latest.json', '{}');
    const listed = await files.list();
    expect(listed.length).toBeGreaterThan(0);
    for (const file of listed) expect(file.modifiedAt).toBe('2031-05-06T07:08:09.000Z');
  });
});
