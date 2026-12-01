// SPDX-License-Identifier: GPL-3.0-only
// The order of "Delete all data" (E19, docs/architecture.md 10.4 rule 7, 15.3 item 9; final review
// M4). Success is reported only when every step has run and checked its own result:
//   1. the backup writer is stopped and a write in flight is awaited; every snapshot file is removed
//      and the folder listed again; only then the database is cleared and re-seeded (backup.wipe);
//   2. every pending notification is cancelled and every delivered one removed from the tray;
//   3. the share cache (the last exported backup or PDF) is emptied;
//   4. the label reader's downloaded engine and language data are removed (ADR-0009, §4.6).
// A failure of steps 1 to 3 rejects; the page says so and "Yes, delete" runs everything again (each
// step is safe to repeat). Step 4 runs after the rest has finished, and its failure does not undo
// the wipe: it is reported in the result, and a short notice says so after the wipe (owner
// decision, 1 Dec 2026), instead of being swallowed. The appearance and language mirrors are reset
// by the page from the new settings.
import type { BackupService } from '../../../services/backup/types';
import type { LabelReaderService } from '../../../services/labelReader/types';
import type { NotificationScheduler } from '../../../services/notifications/types';
import type { PlatformService } from '../../../services/platform/types';

export interface DeleteEverythingDeps {
  backup: Pick<BackupService, 'wipe'>;
  notifications: Pick<NotificationScheduler, 'cancelAll'>;
  platform: Pick<PlatformService, 'clearShareCache'>;
  /** operations/deleteAllData: clears every store (caches and settings included) and re-seeds. */
  deleteData: () => Promise<void>;
  labelReader?: Pick<LabelReaderService, 'clearData'>;
}

export interface DeleteEverythingResult {
  /** The label reader's files: removed (or none), or still there. */
  labelReader: 'cleared' | 'failed';
}

export async function deleteEverything(deps: DeleteEverythingDeps): Promise<DeleteEverythingResult> {
  await deps.backup.wipe(deps.deleteData);
  await deps.notifications.cancelAll();
  await deps.platform.clearShareCache();
  try {
    await deps.labelReader?.clearData();
    return { labelReader: 'cleared' };
  } catch {
    return { labelReader: 'failed' };
  }
}
