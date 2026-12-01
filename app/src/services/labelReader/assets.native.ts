// SPDX-License-Identifier: GPL-3.0-only
// The label reader's files on Android (the iPhone reads with Apple Vision and downloads nothing,
// owner decision of 1 Dec 2026): downloaded once from app.myprepstock.com (owner decisions 3 and 5)
// into the app's private data folder, `Directory.Data/ocr/`, and kept for offline use. The WebView
// loads them back from its own origin through Capacitor's file URL
// (`https://localhost/_capacitor_file_/…`), so the CSP (`'self'`) does not change.
//
// How the native app finds the origin: the files are the PWA's own `dist/ocr/` files, so they are
// fetched from the web app's origin, `OCR_ORIGIN` (https://app.myprepstock.com; a build may set
// VITE_OCR_ORIGIN for a staging host). The paths carry the engine and model versions, so a native
// build keeps asking for exactly the files it was built and hashed with. The download runs in the
// native `@capacitor/file-transfer` plugin (Filesystem's `downloadFile` is deprecated; the plugin
// and its library link no Google-only code, checked by scripts/check-android-deps.mjs), is not
// subject to the WebView's `connect-src`, and sends nothing about the user. @capacitor/* is
// imported dynamically: the PWA bundle never carries the bridge.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { matchesFile, type AssetStore, type FileOutcome } from './assets';

// A self-hosted build (`VITE_SELF_HOSTED=1`, ADR-0012) names no MyPrepstock host: its files come
// from the page's own origin. The condition is resolved at build time.
export const OCR_ORIGIN: string =
  import.meta.env.VITE_SELF_HOSTED === '1'
    ? (globalThis.location?.origin ?? '')
    : import.meta.env['VITE_OCR_ORIGIN'] || 'https://app.myprepstock.com';
const DIR = 'ocr';

type FilesystemModule = typeof import('@capacitor/filesystem');
type CoreModule = typeof import('@capacitor/core');
type FileTransferModule = typeof import('@capacitor/file-transfer');

export interface FileStoreDeps {
  filesystem?: () => Promise<FilesystemModule>;
  fileTransfer?: () => Promise<FileTransferModule>;
  core?: () => Promise<CoreModule>;
  fetchImpl?: typeof fetch;
  isOnline?: () => boolean;
  origin?: string;
}

export function createFileStore(deps: FileStoreDeps = {}): AssetStore {
  const fs = deps.filesystem ?? (() => import('@capacitor/filesystem'));
  const core = deps.core ?? (() => import('@capacitor/core'));
  const transfer = deps.fileTransfer ?? (() => import('@capacitor/file-transfer'));
  const fetchImpl = deps.fetchImpl ?? ((input: RequestInfo | URL, init?: RequestInit) => fetch(input, init));
  const isOnline = deps.isOnline ?? (() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  const origin = deps.origin ?? OCR_ORIGIN;

  const webUrl = async (path: string): Promise<string> => {
    const { Filesystem, Directory } = await fs();
    const { Capacitor } = await core();
    const { uri } = await Filesystem.getUri({ path, directory: Directory.Data });
    return Capacitor.convertFileSrc(uri);
  };

  return {
    async baseUrl() {
      return `${(await webUrl(DIR)).replace(/\/$/, '')}/`;
    },
    async has(file) {
      const { Filesystem, Directory } = await fs();
      try {
        const stat = await Filesystem.stat({ path: `${DIR}/${file.path}`, directory: Directory.Data });
        return stat.size === file.bytes || stat.size === file.raw?.bytes;
      } catch {
        return false;
      }
    },
    async fetchFile(file, onBytes, signal): Promise<FileOutcome> {
      const { Filesystem, Directory } = await fs();
      const { FileTransfer } = await transfer();
      const url = `${origin}/ocr/${file.path}`;
      const part = `${DIR}/${file.path}.part`;
      const target = `${DIR}/${file.path}`;
      const handle = await FileTransfer.addListener('progress', (p) => {
        if (p.type === 'download' && p.url === url) onBytes(p.bytes);
      });
      const drop = () => Filesystem.deleteFile({ path: part, directory: Directory.Data }).catch(() => undefined);
      try {
        // The folder is made first, so the download never depends on the plugin creating it; it
        // may exist already.
        await Filesystem.mkdir({ path: part.slice(0, part.lastIndexOf('/')), directory: Directory.Data, recursive: true }).catch(() => undefined);
        // FileTransfer takes a full file URI.
        const { uri } = await Filesystem.getUri({ path: part, directory: Directory.Data });
        const result = await FileTransfer.downloadFile({ url, path: uri, progress: true });
        if (signal?.aborted) {
          await drop();
          return 'cancelled';
        }
        // Check the file as the WebView will read it.
        const response = await fetchImpl(await webUrl(part));
        const bytes = new Uint8Array(await response.arrayBuffer());
        if (!result.path || !(await matchesFile(file, bytes))) {
          await drop();
          return 'failed';
        }
        // A leftover of another size under the same name (`has` said it is missing) would block the move.
        await Filesystem.deleteFile({ path: target, directory: Directory.Data }).catch(() => undefined);
        await Filesystem.rename({ from: part, to: target, directory: Directory.Data, toDirectory: Directory.Data });
        return 'done';
      } catch {
        await drop();
        if (signal?.aborted) return 'cancelled';
        return isOnline() ? 'failed' : 'offline';
      } finally {
        await handle.remove().catch(() => undefined);
      }
    },
    async prune(keep) {
      const { Filesystem, Directory } = await fs();
      const list = async (path: string) => {
        try {
          return (await Filesystem.readdir({ path, directory: Directory.Data })).files;
        } catch {
          return [];
        }
      };
      // The folders of this version (`engine-…`, `lang-…`); anything else under `ocr/` is old.
      const folders = new Set([...keep].map((p) => p.slice(0, p.indexOf('/'))));
      let removed = 0;
      for (const entry of await list(DIR)) {
        const path = `${DIR}/${entry.name}`;
        if (entry.type === 'directory' && folders.has(entry.name)) {
          // A current folder: drop only what this version does not list (a `.part` left behind).
          for (const file of await list(path)) {
            if (keep.has(`${entry.name}/${file.name}`)) continue;
            const gone = file.type === 'directory'
              ? Filesystem.rmdir({ path: `${path}/${file.name}`, directory: Directory.Data, recursive: true })
              : Filesystem.deleteFile({ path: `${path}/${file.name}`, directory: Directory.Data });
            if (await gone.then(() => true, () => false)) removed += 1;
          }
          continue;
        }
        const gone = entry.type === 'directory'
          ? Filesystem.rmdir({ path, directory: Directory.Data, recursive: true })
          : Filesystem.deleteFile({ path, directory: Directory.Data });
        if (await gone.then(() => true, () => false)) removed += 1;
      }
      return removed;
    },
    async clear() {
      const { Filesystem, Directory } = await fs();
      try {
        await Filesystem.rmdir({ path: DIR, directory: Directory.Data, recursive: true });
      } catch (error) {
        // A folder that is not there is already clear; one that is still there could not be removed.
        const left = await Filesystem.stat({ path: DIR, directory: Directory.Data }).then(
          () => true,
          () => false,
        );
        if (left) throw error;
      }
    },
  };
}
