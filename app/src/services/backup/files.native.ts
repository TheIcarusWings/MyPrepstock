// SPDX-License-Identifier: GPL-3.0-only
// Native SnapshotFiles: @capacitor/filesystem, Directory.Data, folder `snapshots/`
// (docs/architecture.md 10.4 rule 2). The plugin is imported dynamically (§3.2 rule 3) so the PWA
// bundle never carries it. Writes are atomic: `<name>.tmp` first, then a rename over `<name>`.
import type { SnapshotFileInfo, SnapshotFiles } from './types';

const DIR = 'snapshots';

type FilesystemModule = typeof import('@capacitor/filesystem');

export async function createNativeSnapshotFiles(): Promise<SnapshotFiles> {
  const { Filesystem, Directory, Encoding }: FilesystemModule = await import('@capacitor/filesystem');
  const path = (name: string) => `${DIR}/${name}`;
  let ready: Promise<void> | null = null;
  const ensureDir = () =>
    (ready ??= Filesystem.mkdir({ path: DIR, directory: Directory.Data, recursive: true }).catch(() => undefined));

  return {
    supported: true,
    async list(): Promise<SnapshotFileInfo[]> {
      await ensureDir();
      const { files } = await Filesystem.readdir({ path: DIR, directory: Directory.Data });
      return files
        .filter((f) => f.type === 'file')
        .map((f) => ({ name: f.name, size: f.size, modifiedAt: new Date(f.mtime).toISOString() }));
    },
    async read(name) {
      const { data } = await Filesystem.readFile({ path: path(name), directory: Directory.Data, encoding: Encoding.UTF8 });
      return typeof data === 'string' ? data : await data.text();
    },
    async writeAtomic(name, text) {
      await ensureDir();
      const tmp = path(`${name}.tmp`);
      await Filesystem.writeFile({ path: tmp, data: text, directory: Directory.Data, encoding: Encoding.UTF8 });
      await Filesystem.rename({ from: tmp, to: path(name), directory: Directory.Data, toDirectory: Directory.Data });
    },
    async remove(name) {
      try {
        await Filesystem.deleteFile({ path: path(name), directory: Directory.Data });
      } catch (error) {
        // Only "it is not there" is fine; any other failure is reported (Delete all data, M4).
        const gone = await Filesystem.stat({ path: path(name), directory: Directory.Data }).then(
          () => false,
          () => true,
        );
        if (!gone) throw error;
      }
    },
  };
}
