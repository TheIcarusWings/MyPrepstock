// SPDX-License-Identifier: GPL-3.0-only
// ExportImportService (docs/architecture.md 10.5): the two exports, the preview that changes nothing,
// and the apply that does everything in one transaction through data/operations/applyImport.
// Loaded lazily by ./index.ts, so none of this is in the initial JS.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import type { Clock } from '../../data/clock';
import { nextId } from '../../data/context';
import { buildExportFile, readAll } from '../../data/dump';
import { applyImport, type ImportPlan } from '../../data/operations';
import { metaRepository } from '../../data/repositories/local';
import i18n from '../../i18n';
import { buildImportPlan, classifyImport, type ImportSource } from '../../domain/importMerge';
import type { Category, ConflictRule, Location } from '../../domain/types';
import { buildInventoryCsv, parseInventoryCsv } from './csvInventory';
import { pickFile } from './picker';
import { parseJsonBackup } from './validate';
import { MAX_IMPORT_BYTES, type ExportImportService, type PreviewResult } from './types';

export interface ExportImportDeps {
  clock: Clock;
  appVersion: string;
  /** Runs `fn` with automatic snapshot writes held back (BackupService.suspendWhile). */
  suspendBackup<T>(fn: () => Promise<T>): Promise<T>;
}

/**
 * Lets the UI paint and handle input between the steps of a large import (m6). Each step is linear
 * in the file size; a 20 MB file is still several of them.
 */
const yieldToUi = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/** How many previewed files wait for their Import tap. */
const KEPT_PREVIEWS = 3;

function translation(language: string, namespace: string, key: string | null): string[] {
  if (key === null) return [];
  const value: unknown = i18n.getResource(language, namespace, key);
  return typeof value === 'string' ? [value] : [];
}

/** The name a seeded category or location is shown with in the current language, else its own name. */
function shown(namespace: string, row: { name: string | null; nameKey: string | null }): string {
  if (row.name !== null) return row.name;
  return translation(i18n.language, namespace, row.nameKey)[0] ?? row.nameKey ?? '';
}

/** Every name a row answers to when a CSV is read back: its own text and its translations. */
function labels(namespace: string, row: { name: string | null; nameKey: string | null }): string[] {
  return [
    ...(row.name === null ? [] : [row.name]),
    ...translation('en', namespace, row.nameKey),
    ...translation('pt-PT', namespace, row.nameKey),
  ];
}

function fileKindOf(name: string, text: string): 'json' | 'csv' | null {
  const lower = name.toLowerCase();
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.csv')) return 'csv';
  const head = text.replace(/^\uFEFF/, '').trimStart();
  if (head.startsWith('{')) return 'json';
  return /^product_name\b/i.test(head) ? 'csv' : null;
}

export function createExportImportService(deps: ExportImportDeps): ExportImportService {
  const previews = new Map<string, { source: ImportSource }>();

  return {
    async exportJson() {
      const { file } = await buildExportFile('export', deps.appVersion);
      return { fileName: `MyPrepstock-backup-${deps.clock.today()}.json`, text: JSON.stringify(file, null, 2) };
    },

    async exportCsv() {
      const data = await readAll();
      const text = buildInventoryCsv(data, (l: Location) => shown('locations', l));
      return { fileName: `MyPrepstock-inventory-${deps.clock.today()}.csv`, text };
    },

    async preview(file): Promise<PreviewResult> {
      const size = file.size ?? file.text.length;
      if (size > MAX_IMPORT_BYTES) return { ok: false, error: 'tooLarge' };
      if (file.text.trim() === '') return { ok: false, error: 'empty' };
      const kind = fileKindOf(file.name, file.text);
      if (kind === null) return { ok: false, error: 'notJsonOrCsv' };

      await yieldToUi();
      const local = await readAll();
      let source: ImportSource;
      let createdAt: string | null = null;
      if (kind === 'json') {
        const parsed = parseJsonBackup(file.text);
        if (!parsed.ok) return parsed;
        await yieldToUi();
        source = { kind: 'json', data: parsed.file.data, schemaVersion: parsed.fromSchemaVersion };
        createdAt = parsed.file.exportedAt;
      } else {
        const parsed = parseInventoryCsv(file.text, {
          local,
          now: deps.clock.now(),
          newId: nextId,
          categoryLabels: (c: Category) => labels('categories', c),
          locationLabels: (l: Location) => labels('locations', l),
        });
        if (!parsed.ok) return parsed;
        source = { kind: 'csv', data: parsed.data };
      }

      await yieldToUi();
      const preview = classifyImport(source, local, { fileName: file.name, createdAt });
      const token = nextId();
      previews.set(token, { source });
      for (const old of [...previews.keys()].slice(0, Math.max(0, previews.size - KEPT_PREVIEWS))) previews.delete(old);
      return { ok: true, preview, token };
    },

    async apply(token: string, rule: ConflictRule) {
      const entry = previews.get(token);
      if (!entry) throw new Error('This preview is no longer available');
      // Read again: the plan is built from what is on the phone now, and applied in one transaction.
      await yieldToUi();
      const local = await readAll();
      const plan = buildImportPlan(entry.source, local, rule, nextId);
      const done = await deps.suspendBackup(() => applyImport(plan as ImportPlan));
      previews.delete(token);
      return { added: done.added, updated: done.updated, skipped: done.skipped };
    },

    pickFile,

    async lastExportAt() {
      return (await metaRepository.get('lastExportAt')) ?? null;
    },

    async markExported() {
      await metaRepository.set('lastExportAt', deps.clock.now());
    },
  };
}
