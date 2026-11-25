// SPDX-License-Identifier: GPL-3.0-only
// Writes docs/export-format.schema.json from src/services/exportImport/schema.ts (docs/architecture.md
// 10.5.1). A unit test fails when the two differ; run `npm run gen:schema` after changing the schema.
// Needs Node 22.18+ (it loads the TypeScript file directly).
import { writeFileSync } from 'node:fs';

const { EXPORT_SCHEMA } = await import('../src/services/exportImport/schema.ts');
const target = new URL('../../docs/export-format.schema.json', import.meta.url);
writeFileSync(target, `${JSON.stringify(EXPORT_SCHEMA, null, 2)}\n`);
console.log(`Wrote ${target.pathname}`);
