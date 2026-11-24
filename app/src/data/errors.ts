// SPDX-License-Identifier: GPL-3.0-only
// Errors the data layer reports. `ValidationError` (domain/validation.ts) is a programming error;
// these are refusals the UI turns into a message (docs/architecture.md 16.4).
export type DataErrorCode =
  | 'notFound'
  | 'notSeeded'
  /** E7: a location with live batches cannot be deleted. */
  | 'locationInUse'
  /** Built-in categories can be renamed, never deleted (§4.4). */
  | 'builtInCategory'
  /** The operation does not apply to this row (e.g. refill on a batch that is not self-filled). */
  | 'invalidOperation';

export class DataError extends Error {
  constructor(
    readonly code: DataErrorCode,
    message?: string,
  ) {
    super(message ?? code);
    // Not 'DataError': Dexie would wrap an error with that IndexedDB name in its own DataError.
    this.name = 'PrepDataError';
  }
}

/** E11: the device is out of space (or IndexedDB refused the write for that reason). */
export function isStorageFullError(error: unknown): boolean {
  const names = new Set<string>();
  let e: unknown = error;
  for (let i = 0; i < 4 && e && typeof e === 'object'; i += 1) {
    const name = (e as { name?: unknown }).name;
    if (typeof name === 'string') names.add(name);
    e = (e as { inner?: unknown }).inner;
  }
  return names.has('QuotaExceededError');
}
