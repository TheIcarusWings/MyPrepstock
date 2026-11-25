// SPDX-License-Identifier: GPL-3.0-only
// Export and import contract (docs/architecture.md 10.5, 16.4 E8–E10).
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import type { ConflictRule, ImportPreview, IsoInstant } from '../../domain/types';

export type ImportError =
  | 'notJsonOrCsv'
  | 'notMyPrepstock'
  | 'newerVersion'
  | 'invalid'
  | 'empty'
  | 'tooLarge';

/** Where the first problem of an `invalid` file is, for "Row 14 of batches: expiryDate is not a date" (§10.5.4). */
export interface ImportErrorDetail {
  /** A store name for JSON files, `csv` for spreadsheets. */
  table: string;
  /** 1-based: the position in the store's array, or the spreadsheet row (the header is row 1). */
  row: number;
  field: string | null;
  problem: 'date' | 'number' | 'missing' | 'reference' | 'other';
}

export type PreviewResult =
  | { ok: true; preview: ImportPreview; token: string }
  | { ok: false; error: ImportError; detail?: ImportErrorDetail };

export interface PickedFile {
  name: string;
  /** Empty when the file was over the size limit and was not read. */
  text: string;
  size: number;
}

export interface ImportOutcome {
  added: number;
  updated: number;
  skipped: number;
}

export interface ExportImportService {
  exportJson(): Promise<{ fileName: string; text: string }>;
  exportCsv(): Promise<{ fileName: string; text: string }>;
  /** Parse + validate + classify. Changes nothing. */
  preview(file: { name: string; text: string; size?: number }): Promise<PreviewResult>;
  /** Apply a previewed file in one transaction. Rejects when nothing could be imported (E9). */
  apply(token: string, rule: ConflictRule): Promise<ImportOutcome>;
  /** The system file picker for `.json` and `.csv`; `null` when it is cancelled. */
  pickFile(): Promise<PickedFile | null>;
  /** `meta.lastExportAt`: when a backup file last reached the share sheet. */
  lastExportAt(): Promise<IsoInstant | null>;
  /** Records that a JSON export was handed to the share sheet (§10.5). */
  markExported(): Promise<void>;
}

/** Files larger than this are refused before they are parsed (§10.5.3 I1). */
export const MAX_IMPORT_BYTES = 20 * 1024 * 1024;
