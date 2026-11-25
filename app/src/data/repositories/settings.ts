// SPDX-License-Identifier: GPL-3.0-only
// Settings: one row, id `settings` (docs/architecture.md 4.3).
import { SETTINGS_ID, type Settings } from '../../domain/types';
import { DataError } from '../errors';
import { syncedRepository, type Patch } from './synced';

const repo = syncedRepository('settings');

export const settingsRepository = {
  async get(): Promise<Settings> {
    const row = await repo.getLive(SETTINGS_ID);
    if (!row) throw new DataError('notSeeded', 'settings row missing');
    return row;
  },
  update: (patch: Patch<'settings'>): Promise<Settings> => repo.update(SETTINGS_ID, patch),
};
