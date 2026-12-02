// SPDX-License-Identifier: GPL-3.0-only
// Export and import with go-bags (docs/design/go-bag.md G 6): schema version 2 on export, export →
// delete all → import restores the bags, a version 1 file (no bag fields) imports and is lifted like
// a database upgrade, a version 3 file is refused, a v2 row without a bag field is invalid, and Keep
// newest takes a matched bag's settings from the file with the preview footer line.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { readAll, replaceAll } from '../../data/dump';
import { deleteAllData } from '../../data/operations';
import { initI18n } from '../../i18n';
import { type Harness, setupData } from '../../test/dataHarness';
import { sampleBagExportData } from '../../../tests/fixtures/sample-household-bag';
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
  await replaceAll(sampleBagExportData());
  service = createExportImportService({ clock: h.clock, appVersion: '1.0.0', suspendBackup: (fn) => fn() });
});

async function preview(name: string, text: string) {
  const result = await service.preview({ name, text });
  if (!result.ok) throw new Error(`rejected: ${result.error} ${JSON.stringify(result.detail)}`);
  return result;
}

describe('export and import with go-bags (G 6)', () => {
  it('export carries the current schemaVersion and the bag fields; export → delete all → import restores the bags', async () => {
    const before = await readAll();
    const { text } = await service.exportJson();
    const file = JSON.parse(text) as { schemaVersion: number; data: { locations: Array<Record<string, unknown>> } };
    expect(file.schemaVersion).toBe(4);
    expect(file.data.locations.find((l) => l.id === 'loc_go_bag')).toMatchObject({ isBag: true, keptIn: 'Hall, by the front door', targetHours: 72 });
    await deleteAllData({ language: 'en', countryPresetId: 'custom' });
    expect((await h.db.locations.get('loc_go_bag'))?.isBag).toBe(false);
    const { token, preview: p } = await preview('backup.json', text);
    expect(p.restoresSettings).toBe(true);
    await service.apply(token, 'keepNewest');
    const after = await readAll();
    expect(after.locations).toEqual(before.locations);
    expect(after.batches).toEqual(before.batches);
  });

  it('a version 1 export imports: the seeded Go bag is lifted to a bag, like a database upgrade', async () => {
    await deleteAllData({ language: 'en', countryPresetId: 'custom' });
    const parsed = parseJsonBackup(fixture('v1-backup.json'));
    expect(parsed.ok).toBe(true);
    const { token } = await preview('v1-backup.json', fixture('v1-backup.json'));
    await service.apply(token, 'keepNewest');
    const bag = await h.db.locations.get('loc_go_bag');
    expect(bag).toMatchObject({ isBag: true, bagType: 'home', targetHours: 72, countsTowardHome: true, checklist: 'preset' });
    expect((await h.db.locations.get('loc_pantry'))?.isBag).toBe(false);
  });

  it('a version 1 snapshot parses too; a version 5 file is refused; a row without a bag field is invalid', () => {
    const v1 = JSON.parse(fixture('v1-backup.json')) as Record<string, unknown>;
    expect(parseJsonBackup(JSON.stringify({ ...v1, kind: 'snapshot' })).ok).toBe(true);
    expect(parseJsonBackup(JSON.stringify({ ...v1, schemaVersion: 5 }))).toMatchObject({ ok: false, error: 'newerVersion' });
    const v2 = JSON.parse(fixture('fixture-backup.json')) as { data: { locations: Array<Record<string, unknown>> } };
    delete v2.data.locations[0]?.countsTowardHome;
    expect(parseJsonBackup(JSON.stringify(v2))).toMatchObject({ ok: false, error: 'invalid' });
  });

  it('Keep newest takes a matched bag’s settings from the file, and the preview says so', async () => {
    const { text } = await service.exportJson();
    const file = JSON.parse(text) as { data: { locations: Array<Record<string, unknown>> } };
    const bag = file.data.locations.find((l) => l.id === 'loc_go_bag') as Record<string, unknown>;
    Object.assign(bag, { targetHours: 168, updatedAt: '2030-01-01T00:00:00.000Z' });
    const { token, preview: p } = await preview('newer.json', JSON.stringify(file));
    expect(p.bagSettings).toEqual([{ locationId: 'loc_go_bag', name: null, nameKey: 'goBag' }]);
    await service.apply(token, 'keepNewest');
    expect((await h.db.locations.get('loc_go_bag'))?.targetHours).toBe(168);
  });
});
