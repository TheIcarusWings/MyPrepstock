// SPDX-License-Identifier: GPL-3.0-only
// Export and import with label corrections (docs/design/label-check.md §5.2, owner decision 4):
// schema version 3 carries `labelCorrections` and the number sources; export → delete all → import
// restores them; a version 2 file (main before the label check) still imports and is lifted; in a
// merge the later updatedAt wins per barcode, a tombstone included; the CSV has no corrections.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { readAll } from '../../data/dump';
import { deleteAllData, saveLabel } from '../../data/operations';
import { labelCorrectionsRepository, productsRepository } from '../../data/repositories';
import { draftFromProduct } from '../../domain/labelCheck';
import { initI18n } from '../../i18n';
import { type Harness, loadSample, setupData } from '../../test/dataHarness';
import { createExportImportService } from './service';
import { parseJsonBackup } from './validate';
import type { ExportImportService } from './types';

const fixture = (name: string) =>
  readFileSync(join(import.meta.dirname, '..', '..', '..', 'tests', 'fixtures', 'import', name), 'utf-8');

let h: Harness;
let service: ExportImportService;
beforeAll(() => initI18n('en'));
beforeEach(async () => {
  h = await setupData();
  await loadSample();
  service = createExportImportService({ clock: h.clock, appVersion: '1.0.0', suspendBackup: (fn) => fn() });
});

async function preview(name: string, text: string) {
  const result = await service.preview({ name, text });
  if (!result.ok) throw new Error(`rejected: ${result.error} ${JSON.stringify(result.detail)}`);
  return result;
}

/** The sample's Água with the owner's correction: 1 L typed on this phone and confirmed. */
async function correctAgua() {
  const p = (await productsRepository.get('p_agua15'))!;
  return saveLabel(p.id, { ...draftFromProduct(p), volumeMl: 1000, sizeSource: 'user' }, { confirm: true });
}

describe('label corrections in the JSON backup (§5.2)', () => {
  it('export carries the current schemaVersion, the corrections and the sources; a restore brings them back', async () => {
    await correctAgua();
    const before = await readAll();
    const { text } = await service.exportJson();
    const file = JSON.parse(text) as { schemaVersion: number; counts: Record<string, number>; data: { labelCorrections: unknown[]; products: Array<Record<string, unknown>> } };
    expect(file.schemaVersion).toBe(4);
    expect(file.counts.labelCorrections).toBe(1);
    expect(file.data.labelCorrections).toEqual([expect.objectContaining({ id: '5601045300150', volumeMl: 1000, sizeSource: 'user' })]);
    expect(file.data.products.find((p) => p.id === 'p_agua15')).toMatchObject({ sizeSource: 'user', checkedAt: h.clock.now() });

    await deleteAllData({ language: 'en', countryPresetId: 'custom' });
    expect(await labelCorrectionsRepository.list()).toEqual([]);
    const { token, preview: p } = await preview('backup.json', text);
    expect(p.restoresSettings).toBe(true);
    await service.apply(token, 'keepNewest');
    const after = await readAll();
    expect(after.labelCorrections).toEqual(before.labelCorrections);
    expect(after.products).toEqual(before.products);
  });

  it('a version 2 file (before the label check) still imports: sources lifted, no corrections', async () => {
    const parsed = parseJsonBackup(fixture('v2-backup.json'));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.file.schemaVersion).toBe(4);
    expect(parsed.file.data.labelCorrections).toEqual([]);
    const sal = parsed.file.data.products.find((p) => p.id === 'p_sal');
    expect(sal).toMatchObject({ sizeSource: 'user', energySource: 'user', checkedAt: null, dismissedFlags: [] });
    await deleteAllData({ language: 'en', countryPresetId: 'custom' });
    const { token } = await preview('v2-backup.json', fixture('v2-backup.json'));
    const done = await service.apply(token, 'keepNewest');
    expect(done.added).toBe(22);
    expect(await h.db.products.count()).toBe(22);
  });

  it('merge: a correction new to this phone is added; the later updatedAt wins; an older one is left alone', async () => {
    const { text } = await (async () => {
      await correctAgua();
      return service.exportJson();
    })();
    const file = JSON.parse(text) as { data: { labelCorrections: Array<Record<string, unknown>> } };
    const row = file.data.labelCorrections[0] as Record<string, unknown>;

    // This phone forgot it (Use the Open Food Facts values): a file row edited later wins back.
    await labelCorrectionsRepository.getLive('5601045300150');
    const { forgetLabelCorrection } = await import('../../data/operations');
    h.clock.advance(60_000);
    await forgetLabelCorrection('5601045300150');
    const later = { ...row, volumeMl: 750, updatedAt: '2030-01-01T00:00:00.000Z' };
    const newer = { ...file, data: { ...file.data, labelCorrections: [later] } };
    const a = await preview('later.json', JSON.stringify(newer));
    await service.apply(a.token, 'keepNewest');
    expect(await labelCorrectionsRepository.getLive('5601045300150')).toMatchObject({ volumeMl: 750 });

    // An older file row does not replace the newer local one.
    const older = { ...file, data: { ...file.data, labelCorrections: [{ ...row, volumeMl: 500, updatedAt: '2020-01-01T00:00:00.000Z' }] } };
    const b = await preview('older.json', JSON.stringify(older));
    await service.apply(b.token, 'keepBoth');
    expect(await labelCorrectionsRepository.getLive('5601045300150')).toMatchObject({ volumeMl: 750 });

    // A barcode this phone never saw comes in.
    const other = { ...row, id: '5601312109990', barcode: '5601312109990', volumeMl: null, massG: 490, kcalPer100: 59, kcalBasis: 'g', energySource: 'user' };
    const c = await preview('other.json', JSON.stringify({ ...file, data: { ...file.data, labelCorrections: [other] } }));
    await service.apply(c.token, 'keepNewest');
    expect(await labelCorrectionsRepository.getLive('5601312109990')).toMatchObject({ massG: 490, kcalPer100: 59 });
  });

  it('a correction whose id is not its barcode is rejected', async () => {
    await correctAgua();
    const { text } = await service.exportJson();
    const file = JSON.parse(text) as { data: { labelCorrections: Array<Record<string, unknown>> } };
    (file.data.labelCorrections[0] as Record<string, unknown>).id = '1234567890123';
    expect(parseJsonBackup(JSON.stringify(file))).toMatchObject({ ok: false, error: 'invalid' });
  });

  it('the CSV has no corrections', async () => {
    await correctAgua();
    const { text } = await service.exportCsv();
    expect(text.split('\r\n')[0]).not.toMatch(/correction|source/i);
  });
});
