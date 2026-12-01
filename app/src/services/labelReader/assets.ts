// SPDX-License-Identifier: GPL-3.0-only
// The label reader's downloadable files (ADR-0009 "First-use download design"): which files a
// reading needs, which are missing on this device, and the download itself with progress. Every
// file is checked against the SHA-256 the build recorded before it is kept; a file that is already
// there is never fetched again, so an interrupted download resumes with the files it lacks.
// Storage is a port: Cache Storage on the PWA (assets.web.ts), the app's data folder on native
// (assets.native.ts).
import type { CoreVariant, DownloadOutcome, DownloadProgress, OcrAssets, OcrFile, OcrLang } from './types';

export type FileOutcome = 'done' | 'offline' | 'failed' | 'cancelled';

export interface AssetStore {
  /** The URL the engine loads `ocr/…` from, ending in `/`. */
  baseUrl(): Promise<string>;
  has(file: OcrFile): Promise<boolean>;
  /** Fetches one file, calls `onBytes` with the bytes received so far, verifies and keeps it. */
  fetchFile(file: OcrFile, onBytes: (received: number) => void, signal?: AbortSignal): Promise<FileOutcome>;
  /** Removes every kept file ("Delete all data"). */
  clear(): Promise<void>;
  /**
   * Removes the kept files whose path (under `ocr/`) is not in `keep`: the engine and language files
   * of an earlier app version after an update. Returns how many entries were removed. The caller
   * never runs it while a reading or a download is running.
   */
  prune(keep: ReadonlySet<string>): Promise<number>;
}

/** Every file path of this build's manifest: the files an app update keeps (all variants, all languages). */
export function currentPaths(assets: OcrAssets): Set<string> {
  const all = [assets.worker, ...Object.values(assets.cores).flat(), ...Object.values(assets.langs)];
  return new Set(all.map((f) => f.path));
}

/** The files a reading in `langs` loads: the worker, the core build and each language. */
export function filesFor(assets: OcrAssets, langs: readonly OcrLang[], variant: CoreVariant): OcrFile[] {
  return [assets.worker, ...assets.cores[variant], ...[...new Set(langs)].map((l) => assets.langs[l])];
}

export async function missingFiles(store: AssetStore, files: readonly OcrFile[]): Promise<OcrFile[]> {
  const present = await Promise.all(files.map((f) => store.has(f).catch(() => false)));
  return files.filter((_, i) => !present[i]);
}

/** Bytes to download, as served. */
export const servedSize = (files: readonly OcrFile[]) => files.reduce((sum, f) => sum + f.gz, 0);

/**
 * Downloads `files` one after the other. Progress is in served (gzip) bytes so it matches the size
 * the screen showed. Offline before the first byte is `offline`; a failed check or a server error
 * is `failed`; the files already kept stay for the next attempt.
 */
export async function downloadFiles(
  store: AssetStore,
  files: readonly OcrFile[],
  onProgress: (p: DownloadProgress) => void,
  options: { signal?: AbortSignal; isOnline?: () => boolean } = {},
): Promise<DownloadOutcome> {
  const total = servedSize(files);
  let completed = 0;
  onProgress({ done: 0, total });
  if (files.length > 0 && options.isOnline && !options.isOnline()) return 'offline';
  for (const file of files) {
    if (options.signal?.aborted) return 'cancelled';
    const outcome = await store.fetchFile(
      file,
      (received) => {
        const share = file.bytes > 0 ? Math.min(1, received / file.bytes) : 1;
        onProgress({ done: Math.round(completed + share * file.gz), total });
      },
      options.signal,
    );
    if (outcome !== 'done') return outcome;
    completed += file.gz;
    onProgress({ done: completed, total });
  }
  return 'done';
}

/** Lower-case hex SHA-256 of `data` (Web Crypto). */
export async function sha256Hex(data: ArrayBuffer | Uint8Array): Promise<string> {
  const view = data instanceof Uint8Array ? data : new Uint8Array(data);
  const digest = await crypto.subtle.digest('SHA-256', view as Uint8Array<ArrayBuffer>);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** True when `data` is the file, as packed or (for a `.gz` file) unpacked by the transport. */
export async function matchesFile(file: OcrFile, data: Uint8Array): Promise<boolean> {
  if (data.length !== file.bytes && data.length !== file.raw?.bytes) return false;
  const hash = await sha256Hex(data);
  return hash === file.sha256 || hash === file.raw?.sha256;
}

/** The content type a kept file is served with. */
export function contentTypeOf(path: string): string {
  if (path.endsWith('.wasm')) return 'application/wasm';
  if (path.endsWith('.js')) return 'text/javascript';
  return 'application/octet-stream';
}
