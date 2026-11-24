// SPDX-License-Identifier: GPL-3.0-only
// Household: one row, id `household` (docs/architecture.md 4.1).
import { HOUSEHOLD_ID, type Household } from '../../domain/types';
import { DataError } from '../errors';
import { syncedRepository, type Patch } from './synced';

const repo = syncedRepository('household');

export const householdRepository = {
  async get(): Promise<Household> {
    const row = await repo.getLive(HOUSEHOLD_ID);
    if (!row) throw new DataError('notSeeded', 'household row missing');
    return row;
  },
  update: (patch: Patch<'household'>): Promise<Household> => repo.update(HOUSEHOLD_ID, patch),
};
