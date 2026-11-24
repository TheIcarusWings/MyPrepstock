// SPDX-License-Identifier: GPL-3.0-only
// A throw-away PrepDb (data/db.ts) on fake-indexeddb with every declared version, for data-layer tests.
import { PrepDb, VERSIONS, type SchemaVersionDef } from '../data/db';

let counter = 0;

export function makeDb(versions: readonly SchemaVersionDef[] = VERSIONS, name?: string): PrepDb {
  counter += 1;
  return new PrepDb(name ?? `myprepstock-test-${counter}-${Date.now()}`, versions);
}
