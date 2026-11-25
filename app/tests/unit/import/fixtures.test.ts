// SPDX-License-Identifier: GPL-3.0-only
// @vitest-environment node
// The committed files of tests/fixtures/import are exactly what the builders write, and the JSON
// schema published in docs/ is exactly the one the validator uses. Regenerate with
// `UPDATE_FIXTURES=1 npm test -- fixtures` and `npm run gen:schema`.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import enLocations from '../../../src/i18n/locales/en/locations.json';
import { buildInventoryCsv } from '../../../src/services/exportImport/csvInventory';
import { EXPORT_SCHEMA } from '../../../src/services/exportImport/schema';
import { fixtureDeviceData, fixtureFiles } from '../../fixtures/import/build';

const folder = join(import.meta.dirname, '..', '..', 'fixtures', 'import');
const schemaFile = join(import.meta.dirname, '..', '..', '..', '..', 'docs', 'export-format.schema.json');

const csv = buildInventoryCsv(fixtureDeviceData(), (l) =>
  l.name ?? (enLocations as Record<string, string>)[l.nameKey ?? ''] ?? '',
);

describe('import fixtures', () => {
  for (const file of fixtureFiles(csv)) {
    it(`${file.name} is up to date`, () => {
      if (process.env.UPDATE_FIXTURES) writeFileSync(join(folder, file.name), file.text);
      expect(readFileSync(join(folder, file.name), 'utf-8')).toBe(file.text);
    });
  }

  it('docs/export-format.schema.json is the schema the validator uses', () => {
    expect(readFileSync(schemaFile, 'utf-8')).toBe(`${JSON.stringify(EXPORT_SCHEMA, null, 2)}\n`);
  });
});
