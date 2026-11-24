// SPDX-License-Identifier: GPL-3.0-only
// Dexie data layer: the only place that imports dexie (docs/architecture.md 3.3).
export * from './schema';
export { systemClock, type Clock } from './clock';
export { newId, type IdGenerator } from './ids';
export { configureData, dataContext, getDb, getClock, type DataContext } from './context';
export { createDb, openDatabase, storedSchemaVersion, PrepDb, VERSIONS, type OpenResult, type OpenOptions, type SchemaVersionDef } from './db';
export { startData, type StartDataOptions, type StartDataResult } from './startup';
export { seedIfNew, type SeedOptions } from './seed';
export { latestChangeSeq, pruneChangeLog } from './changeLog';
export { write, runWrite, deviceIdOf, type Writable, type WriteOp } from './write';
export { readAll, replaceAll, buildExportFile, countsOf, type ExportData } from './dump';
export { liftExportData, ROW_MIGRATIONS, NewerVersionError } from './migrations/rows';
export { observe } from './live';
export { DataError, isStorageFullError } from './errors';
export * from './repositories';
