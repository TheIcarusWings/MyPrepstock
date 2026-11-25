// SPDX-License-Identifier: GPL-3.0-only
// Pets (docs/architecture.md 4.2). A new pet gets the next sortOrder and the type's defaults.
import { PET_DEFAULTS, type Pet, type PetType } from '../../domain/types';
import { runWrite } from '../write';
import { syncedRepository, type NewRow } from './synced';

const repo = syncedRepository('pets');

export const petsRepository = {
  ...repo,
  /** Adds a pet card; amounts default to `PET_DEFAULTS[type]`, sortOrder to the next one. */
  add(type: PetType, over: Partial<NewRow<'pets'>> = {}): Promise<Pet> {
    return runWrite(async () => {
      const all = await repo.listAll();
      const sortOrder = all.reduce((m, p) => Math.max(m, p.sortOrder + 1), 0);
      return repo.put({ type, name: null, ...PET_DEFAULTS[type], sortOrder, ...over });
    });
  },
  async listSorted(): Promise<Pet[]> {
    return (await repo.list()).sort((a, b) => a.sortOrder - b.sortOrder || (a.id < b.id ? -1 : 1));
  },
};
