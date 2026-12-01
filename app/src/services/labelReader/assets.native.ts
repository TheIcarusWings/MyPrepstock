// SPDX-License-Identifier: GPL-3.0-only
// The label reader's files on Android (and on an iPhone whose Vision lacks a label's language):
// downloaded once from app.myprepstock.com (owner decisions 3 and 5) into the app's private data
// folder, `Directory.Data/ocr/`, and kept for offline use. The WebView loads them back from its own
// origin through Capacitor's file URL (`https://localhost/_capacitor_file_/…` on Android,
// `capacitor://localhost/_capacitor_file_/…` on iOS), so the CSP (`'self'`) does not change.
//
// How the native app finds the origin: the files are the PWA's own `dist/ocr/` files, so they are
// fetched from the web app's origin, `OCR_ORIGIN` (https://app.myprepstock.com; a build may set
// VITE_OCR_ORIGIN for a staging host). The paths carry the engine and model versions, so a native
// build keeps asking for exactly the files it was built and hashed with. The download runs in the
// native Filesystem plugin (not subject to the WebView's `connect-src`) and sends nothing about the
// user. @capacitor/* is imported dynamically: the PWA bundle never carries the bridge.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { matchesFile, type AssetStore, type FileOutcome } from './assets';

export const OCR_ORIGIN: string = import.meta.env['VITE_OCR_ORIGIN'] || 'https://app.myprepstock.com';
const DIR = 'ocr';

type FilesystemModule = typeof import('@capacitor/filesystem');
type CoreModule = typeof import('@capacitor/core');

export interface FileStoreDeps {
  filesystem?: () => Promise<FilesystemModule>;
  core?: () => Promise<CoreModule>;
  fetchImpl?: typeof fetch;
  isOnline?: () => boolean;
  origin?: string;
}

export function createFileStore(deps: FileStoreDeps = {}): AssetStore {
  const fs = deps.filesystem ?? (() => import('@capacitor/filesystem'));
  const core = deps.core ?? (() => import('@capacitor/core'));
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
      const url = `${origin}/ocr/${file.path}`;
      const part = `${DIR}/${file.path}.part`;
      const target = `${DIR}/${file.path}`;
      const handle = await Filesystem.addListener('progress', (p) => {
        if (p.url === url) onBytes(p.bytes);
      });
      const drop = () => Filesystem.deleteFile({ path: part, directory: Directory.Data }).catch(() => undefined);
      try {
        // Android's downloadFile opens the file as it is and does not create its folder
        // (`recursive` is honoured on iOS only), so the folder is made first; it may exist already.
        await Filesystem.mkdir({ path: part.slice(0, part.lastIndexOf('/')), directory: Directory.Data, recursive: true }).catch(() => undefined);
        const result = await Filesystem.downloadFile({ url, path: part, directory: Directory.Data, recursive: true, progress: true });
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
    async clear() {
      const { Filesystem, Directory } = await fs();
      await Filesystem.rmdir({ path: DIR, directory: Directory.Data, recursive: true }).catch(() => undefined);
    },
  };
}
