// SPDX-License-Identifier: GPL-3.0-only
// Final review of schema versions 2 and 3: backups across the upgrade (docs/architecture.md 10.5,
// go-bag G 6, label-check.md §5.2). A phone upgraded from version 2 reads its own older backup
// without inventing conflicts; a full round trip keeps bags, corrections (tombstones included),
// several batches per product and undone history; a correction from a file never touches a product.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { beforeAll, describe, expect, it } from 'vitest';
import { configureData } from '../../data/context';
import { openDatabase, VERSIONS } from '../../data/db';
import { readAll } from '../../data/dump';
import {
  addStock,
  deleteAllData,
  editBatch,
  moveUnits,
  restoreOffValues,
  saveLabel,
  saveLocation,
  undo,
  useStock as takeStock,
} from '../../data/operations';
import { productsRepository } from '../../data/repositories';
import { draftFromProduct } from '../../domain/labelCheck';
import type { ExportFileV1, Product } from '../../domain/types';
import { initI18n } from '../../i18n';
import { countingIds, loadSample, sampleData, setupData } from '../../test/dataHarness';
import { createFakeClock } from '../../test/fakeClock';
import { makeDb } from '../../test/makeDb';
import { createExportImportService } from './service';

beforeAll(() => initI18n('en'));

const LABEL_FIELDS = ['sizeSource', 'energySource', 'massKind', 'checkedAt', 'dismissedFlags'] as const;

/** Appendix A as a version 2 app holds and exports it: no label fields, no corrections. */
function v2Rows(): Record<string, object[]> {
  const { labelCorrections: _none, ...rest } = sampleData();
  void _none;
  return {
    ...rest,
    products: rest.products.map((p) => {
      const row: Record<string, unknown> = { ...p };
      for (const f of LABEL_FIELDS) delete row[f];
      return row;
    }),
  };
}

const v2File = (data: Record<string, object[]>) =>
  JSON.stringify({
    format: 'myprepstock-backup',
    formatVersion: 1,
    schemaVersion: 2,
    appVersion: '1.1.0',
    kind: 'export',
    exportedAt: '2026-11-20T09:00:00.000Z',
    deviceId: 'dev_a',
    counts: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v.length])),
    data,
  });

describe('a phone upgraded from version 2 imports its own version 2 backup', () => {
  it('every product is unchanged: the number sources a lift guesses are not a conflict', async () => {
    const name = `rev3-imp-${Date.now()}`;
    const rows = v2Rows();
    // At least one product came from Open Food Facts; this phone's scan cache no longer has it.
    expect((rows.products as Product[]).some((p) => p.source === 'off')).toBe(true);
    const old = makeDb(VERSIONS.filter((v) => v.version <= 2), name);
    await old.open();
    for (const [table, list] of Object.entries(rows)) await old.table(table).bulkAdd(list);
    await old.table('meta').put({ key: 'deviceId', value: 'dev_a' });
    old.close();

    const db = makeDb(VERSIONS, name);
    expect(await openDatabase(db)).toMatchObject({ status: 'ok', upgradedFrom: 2 });
    const clock = createFakeClock('2026-11-27T09:00:00.000Z');
    configureData({ db, clock, newId: countingIds() });
    const service = createExportImportService({ clock, appVersion: '1.2.0', suspendBackup: (fn) => fn() });

    const before = await readAll();
    const r = await service.preview({ name: 'before-upgrade.json', text: v2File(rows) });
    if (!r.ok) throw new Error(`rejected: ${r.error} ${JSON.stringify(r.detail)}`);
    expect(r.preview.conflicts).toEqual([]);
    expect(r.preview.added).toEqual([]);
    expect(r.preview.unchanged).toHaveLength(rows.products?.length ?? 0);
    expect(await service.apply(r.token, 'keepNewest')).toEqual({ added: 0, updated: 0, skipped: rows.products?.length ?? 0 });
    expect(await readAll()).toEqual(before);
    db.close();
  });
});

describe('version 3 round trip', () => {
  it('export → delete all → import brings back every row exactly', async () => {
    const h = await setupData();
    await loadSample();
    const service = createExportImportService({ clock: h.clock, appVersion: '1.2.0', suspendBackup: (fn) => fn() });
    const tick = () => h.clock.advance(60_000);

    // A bag with its own people, a car kit, and stock moved in.
    await saveLocation({ id: 'loc_go_bag', targetHours: 48, people: { adults: 1, children: 1 }, keptIn: 'Hall', includePets: true });
    tick();
    const car = await saveLocation({ name: 'Car', isBag: true, bagType: 'car', checklist: 'none' });
    tick();
    // Three dates of one product, one of them merged away by an edit, one edit undone.
    const added = await addStock({
      kind: 'known', productId: 'p_atum', expiry: { type: 'none' }, quantity: 1, locationId: 'loc_pantry',
      lines: [
        { expiry: { type: 'month', month: '2030-01' }, quantity: 3 },
        { expiry: { type: 'day', date: '2030-06-15' }, quantity: 2 },
        { expiry: { type: 'none' }, quantity: 1 },
      ],
    });
    tick();
    const merged = await editBatch(added.lines[1]?.batchId as string, { expiry: { type: 'month', month: '2030-01' } });
    expect(merged.mergedInto).toBe(added.lines[0]?.batchId);
    tick();
    const moved = await moveUnits([{ batchId: added.lines[0]?.batchId as string, count: 2 }], car.id);
    tick();
    expect(await undo(moved)).toEqual({ ok: true });
    tick();
    await takeStock('p_atum', 1, { batchId: added.lines[2]?.batchId as string });
    tick();
    // Two corrections: one live, one forgotten again (a tombstone).
    await productsRepository.update('p_atum', { barcode: '5601029004014' });
    await productsRepository.update('p_leite', { barcode: '5601049115021' });
    tick();
    const tuna = (await productsRepository.get('p_atum')) as Product;
    await saveLabel('p_atum', { ...draftFromProduct(tuna), massG: 111, sizeSource: 'user', packCount: 3, dismissedFlags: ['sizeOutlier'] }, { confirm: true });
    const milk = (await productsRepository.get('p_leite')) as Product;
    await saveLabel('p_leite', { ...draftFromProduct(milk), volumeMl: 900, sizeSource: 'user' }, { confirm: true });
    tick();
    await restoreOffValues('p_leite');

    const before = await readAll();
    expect(before.labelCorrections.map((c) => [c.id, c.deletedAt === null])).toEqual([
      ['5601029004014', true],
      ['5601049115021', false],
    ]);
    expect(before.stockEvents.some((e) => e.deletedAt !== null)).toBe(true);
    expect(before.batches.some((b) => b.deletedAt !== null)).toBe(true);

    const { text } = await service.exportJson();
    const file = JSON.parse(text) as ExportFileV1;
    expect(file.schemaVersion).toBe(3);
    await deleteAllData();
    const r = await service.preview({ name: 'backup.json', text });
    if (!r.ok) throw new Error(`rejected: ${r.error} ${JSON.stringify(r.detail)}`);
    expect(r.preview.restoresSettings).toBe(true);
    await service.apply(r.token, 'keepNewest');
    expect(await readAll()).toEqual(before);

    // The same file again changes nothing and reports no conflict.
    const again = await service.preview({ name: 'backup.json', text });
    if (!again.ok) throw new Error(again.error);
    expect(again.preview.conflicts).toEqual([]);
    expect(again.preview.added).toEqual([]);
    await service.apply(again.token, 'keepNewest');
    expect(await readAll()).toEqual(before);
  });
});

describe('a correction in a file', () => {
  it.each(['keepNewest', 'keepBoth'] as const)('never changes the numbers typed on a product here (%s)', async (rule) => {
    const h = await setupData();
    await loadSample();
    const service = createExportImportService({ clock: h.clock, appVersion: '1.2.0', suspendBackup: (fn) => fn() });
    await productsRepository.update('p_atum', { barcode: '5601029004014' });
    const { text } = await service.exportJson();
    const here = await productsRepository.update('p_atum', { massG: 185, kcalPerUnit: 300 });

    // Another phone corrected the same barcode later, with other numbers.
    const file = JSON.parse(text) as ExportFileV1;
    const later = '2027-01-05T10:00:00.000Z';
    file.data.labelCorrections = [
      {
        id: '5601029004014', barcode: '5601029004014', createdAt: later, updatedAt: later, deletedAt: null,
        volumeMl: null, massG: 80, massKind: 'drained', kcalPer100: null, kcalBasis: null, kcalPerUnit: 99,
        sizeSource: 'user', energySource: 'user', packCount: null, dismissedFlags: [], checkedAt: later,
      },
    ];
    file.counts.labelCorrections = 1;
    h.clock.advance(3_600_000);
    const r = await service.preview({ name: 'other-phone.json', text: JSON.stringify(file) });
    if (!r.ok) throw new Error(`rejected: ${r.error} ${JSON.stringify(r.detail)}`);
    await service.apply(r.token, rule);
    expect(await productsRepository.get('p_atum')).toEqual(here);
  });
});
