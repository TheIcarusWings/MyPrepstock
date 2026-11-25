// SPDX-License-Identifier: GPL-3.0-only
// Entry point of the export/import service (docs/architecture.md 10.5). The implementation, with the
// JSON Schema and the CSV code, is its own chunk, loaded on first use, so it is not in the initial JS
// (§18.1). The file picker is eager: it has to run inside the tap that opens it.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import type { ExportImportDeps } from './service';
import { pickFile } from './picker';
import type { ExportImportService } from './types';

export function createLazyExportImport(deps: ExportImportDeps): ExportImportService {
  let loaded: Promise<ExportImportService> | null = null;
  const get = (): Promise<ExportImportService> => {
    loaded ??= import('./service').then((m) => m.createExportImportService(deps));
    // A failed chunk load may be retried on the next call.
    loaded.catch(() => {
      loaded = null;
    });
    return loaded;
  };
  return {
    exportJson: () => get().then((s) => s.exportJson()),
    exportCsv: () => get().then((s) => s.exportCsv()),
    preview: (file) => get().then((s) => s.preview(file)),
    apply: (token, rule) => get().then((s) => s.apply(token, rule)),
    pickFile,
    lastExportAt: () => get().then((s) => s.lastExportAt()),
    markExported: () => get().then((s) => s.markExported()),
  };
}

export type { ExportImportDeps } from './service';
