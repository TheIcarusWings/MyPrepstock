// SPDX-License-Identifier: GPL-3.0-only
// The native file store against fakes of @capacitor/filesystem and @capacitor/file-transfer that
// behave like the Android plugins: the download takes a full file URI and is assumed not to create
// its folder (the store makes it first); `mkdir` fails for a folder that is already there. The
// download reports progress on the plugin's `progress` event. The WebView's read-back of the file
// is a fake `fetch`.
import { describe, expect, it } from 'vitest';
import { currentPaths, sha256Hex } from './assets';
import { createFileStore, type FileStoreDeps } from './assets.native';
import type { OcrAssets, OcrFile } from './types';

const BASE = '/data/user/0/app/files';
const text = (s: string) => new TextEncoder().encode(s);

type Progress = { type: 'download' | 'upload'; url: string; bytes: number; contentLength: number; lengthComputable: boolean };

function androidLike(served: Record<string, Uint8Array>, options: { online?: boolean; noise?: boolean } = {}) {
  const dirs = new Set<string>([BASE]);
  const files = new Map<string, Uint8Array>();
  const calls: string[] = [];
  const listeners = new Set<(p: Progress) => void>();
  const abs = (path: string) => `${BASE}/${path}`;
  const parent = (path: string) => path.slice(0, path.lastIndexOf('/'));
  const Filesystem = {
    async getUri({ path }: { path: string }) {
      return { uri: `file://${abs(path)}` };
    },
    async stat({ path }: { path: string }) {
      const data = files.get(abs(path));
      if (!data) throw new Error('File does not exist');
      return { size: data.length };
    },
    async mkdir({ path, recursive }: { path: string; recursive?: boolean }) {
      calls.push(`mkdir ${path}`);
      const target = abs(path);
      if (dirs.has(target)) throw new Error('Directory already exists');
      if (!recursive && !dirs.has(parent(target))) throw new Error('Missing parent directory');
      for (let d = target; !dirs.has(d); d = parent(d)) dirs.add(d);
    },
    async downloadFile() {
      calls.push('Filesystem.downloadFile');
      throw new Error('deprecated: use FileTransfer');
    },
    async rename({ from, to }: { from: string; to: string }) {
      const data = files.get(abs(from));
      if (!data) throw new Error('File does not exist');
      files.delete(abs(from));
      files.set(abs(to), data);
    },
    async deleteFile({ path }: { path: string }) {
      if (!files.delete(abs(path))) throw new Error('File does not exist');
    },
    async readdir({ path }: { path: string }) {
      const target = abs(path);
      if (!dirs.has(target)) throw new Error('Folder does not exist');
      const entries: Array<{ name: string; type: 'file' | 'directory' }> = [];
      for (const d of dirs) if (parent(d) === target) entries.push({ name: d.slice(target.length + 1), type: 'directory' });
      for (const f of files.keys()) if (parent(f) === target) entries.push({ name: f.slice(target.length + 1), type: 'file' });
      return { files: entries };
    },
    async rmdir({ path }: { path: string }) {
      const target = abs(path);
      for (const f of [...files.keys()]) if (f.startsWith(`${target}/`)) files.delete(f);
      for (const d of [...dirs]) if (d === target || d.startsWith(`${target}/`)) dirs.delete(d);
    },
  };
  const FileTransfer = {
    async addListener(event: string, fn: (p: Progress) => void) {
      expect(event).toBe('progress');
      listeners.add(fn);
      return { remove: async () => void listeners.delete(fn) };
    },
    async downloadFile({ url, path, progress }: { url: string; path: string; progress?: boolean }) {
      calls.push(`download ${url}`);
      expect(path.startsWith('file://')).toBe(true);
      const target = path.replace('file://', '');
      if (!dirs.has(parent(target))) throw new Error('ENOENT (No such file or directory)');
      if (options.online === false) throw new Error('Unable to resolve host');
      const data = served[url];
      if (!data) throw new Error('404');
      if (progress) {
        const half = Math.floor(data.length / 2);
        for (const fn of listeners) {
          if (options.noise) fn({ type: 'download', url: 'https://other/file', bytes: 999, contentLength: 999, lengthComputable: true });
          fn({ type: 'download', url, bytes: half, contentLength: data.length, lengthComputable: true });
          fn({ type: 'download', url, bytes: data.length, contentLength: data.length, lengthComputable: true });
        }
      }
      files.set(target, data);
      return { path: target };
    },
  };
  const deps: FileStoreDeps = {
    filesystem: async () => ({ Filesystem, Directory: { Data: 'DATA' } }) as never,
    fileTransfer: async () => ({ FileTransfer }) as never,
    core: async () => ({ Capacitor: { convertFileSrc: (uri: string) => uri.replace('file://', 'https://localhost/_capacitor_file_') } }) as never,
    fetchImpl: (async (url: string) => {
      const data = files.get(url.replace('https://localhost/_capacitor_file_', ''));
      return data ? new Response(data as Uint8Array<ArrayBuffer>) : new Response('', { status: 404 });
    }) as unknown as typeof fetch,
    isOnline: () => options.online !== false,
    origin: 'https://app.test',
  };
  return { deps, files, dirs, calls, listeners };
}

describe('the native file store (Android-like filesystem)', () => {
  it('creates the folder first: the first download into a new install is kept', async () => {
    const body = text('worker code');
    const f: OcrFile = { path: 'engine-7/worker.min.js', bytes: body.length, gz: 5, sha256: await sha256Hex(body) };
    const { deps, files } = androidLike({ 'https://app.test/ocr/engine-7/worker.min.js': body });
    const store = createFileStore(deps);
    expect(await store.has(f)).toBe(false);
    await expect(store.fetchFile(f, () => undefined)).resolves.toBe('done');
    expect(await store.has(f)).toBe(true);
    expect([...files.keys()]).toEqual([`${BASE}/ocr/engine-7/worker.min.js`]);
    expect(await store.baseUrl()).toBe(`https://localhost/_capacitor_file_${BASE}/ocr/`);
  });

  it('a second file in the same folder downloads too (the folder already exists)', async () => {
    const a = text('glue');
    const b = text('wasm bytes');
    const fa: OcrFile = { path: 'engine-7/core.js', bytes: a.length, gz: 2, sha256: await sha256Hex(a) };
    const fb: OcrFile = { path: 'engine-7/core.wasm', bytes: b.length, gz: 5, sha256: await sha256Hex(b) };
    const { deps } = androidLike({ 'https://app.test/ocr/engine-7/core.js': a, 'https://app.test/ocr/engine-7/core.wasm': b });
    const store = createFileStore(deps);
    await expect(store.fetchFile(fa, () => undefined)).resolves.toBe('done');
    await expect(store.fetchFile(fb, () => undefined)).resolves.toBe('done');
  });

  it('a file that fails its hash check is removed, and the retry is kept', async () => {
    const good = text('traineddata');
    const f: OcrFile = { path: 'lang/eng.traineddata.gz', bytes: good.length, gz: good.length, sha256: await sha256Hex(good) };
    const served: Record<string, Uint8Array> = { 'https://app.test/ocr/lang/eng.traineddata.gz': text('trainedXata') };
    const { deps, files } = androidLike(served);
    const store = createFileStore(deps);
    await expect(store.fetchFile(f, () => undefined)).resolves.toBe('failed');
    expect(files.size).toBe(0);
    expect(await store.has(f)).toBe(false);
    served['https://app.test/ocr/lang/eng.traineddata.gz'] = good;
    await expect(store.fetchFile(f, () => undefined)).resolves.toBe('done');
    expect(await store.has(f)).toBe(true);
  });

  it('"Delete all data" removes the folder; the next download starts again', async () => {
    const body = text('worker code');
    const f: OcrFile = { path: 'engine-7/worker.min.js', bytes: body.length, gz: 5, sha256: await sha256Hex(body) };
    const { deps, files, dirs } = androidLike({ 'https://app.test/ocr/engine-7/worker.min.js': body });
    const store = createFileStore(deps);
    await store.fetchFile(f, () => undefined);
    await store.clear();
    expect(files.size).toBe(0);
    expect([...dirs]).toEqual([BASE]);
    await expect(store.fetchFile(f, () => undefined)).resolves.toBe('done');
  });

  it('downloads through FileTransfer with progress, never the deprecated Filesystem.downloadFile', async () => {
    const body = text('a language file of some length');
    const f: OcrFile = { path: 'lang/por.traineddata.gz', bytes: body.length, gz: 7, sha256: await sha256Hex(body) };
    const { deps, calls, listeners } = androidLike({ 'https://app.test/ocr/lang/por.traineddata.gz': body }, { noise: true });
    const seen: number[] = [];
    await expect(createFileStore(deps).fetchFile(f, (n) => seen.push(n))).resolves.toBe('done');
    expect(seen).toEqual([Math.floor(body.length / 2), body.length]);
    expect(calls).not.toContain('Filesystem.downloadFile');
    expect(calls).toContain('download https://app.test/ocr/lang/por.traineddata.gz');
    // The listener is removed once the file is done.
    expect(listeners.size).toBe(0);
  });

  it('offline: the outcome is "offline", no part file is left and the listener is gone', async () => {
    const body = text('worker code');
    const f: OcrFile = { path: 'engine-7/worker.min.js', bytes: body.length, gz: 5, sha256: await sha256Hex(body) };
    const { deps, files, listeners } = androidLike({ 'https://app.test/ocr/engine-7/worker.min.js': body }, { online: false });
    await expect(createFileStore(deps).fetchFile(f, () => undefined)).resolves.toBe('offline');
    expect(files.size).toBe(0);
    expect(listeners.size).toBe(0);
  });

  it('a download cancelled while it ran is dropped', async () => {
    const body = text('worker code');
    const f: OcrFile = { path: 'engine-7/worker.min.js', bytes: body.length, gz: 5, sha256: await sha256Hex(body) };
    const { deps, files } = androidLike({ 'https://app.test/ocr/engine-7/worker.min.js': body });
    const stop = new AbortController();
    const outcome = createFileStore(deps).fetchFile(f, () => stop.abort(), stop.signal);
    await expect(outcome).resolves.toBe('cancelled');
    expect(files.size).toBe(0);
  });

  it("after an app update, prunes the earlier version's folders and a stale .part, keeping this version's files", async () => {
    const { deps, files, dirs } = androidLike({});
    const put = (path: string) => {
      const full = `${BASE}/ocr/${path}`;
      for (let d = full.slice(0, full.lastIndexOf('/')); !dirs.has(d); d = d.slice(0, d.lastIndexOf('/'))) dirs.add(d);
      files.set(full, text(path));
    };
    const f = (path: string): OcrFile => ({ path, bytes: 1, gz: 1, sha256: 'x' });
    const assets: OcrAssets = {
      versions: { tesseract: '7.0.0', core: '7.0.0', model: 'm' },
      worker: f('engine-7/worker.min.js'),
      cores: { relaxedsimd: [f('engine-7/r.js'), f('engine-7/r.wasm')], simd: [f('engine-7/s.js'), f('engine-7/s.wasm')], plain: [f('engine-7/p.js'), f('engine-7/p.wasm')] },
      langs: Object.fromEntries(['eng', 'por', 'spa', 'fra', 'deu', 'ita', 'pol', 'rus', 'jpn', 'chi_sim'].map((l) => [l, f(`lang-4/${l}.traineddata.gz`)])) as OcrAssets['langs'],
      langDir: 'lang-4',
      engineDir: 'engine-7',
    };
    for (const p of ['engine-7/worker.min.js', 'engine-7/s.wasm', 'engine-7/s.wasm.part', 'lang-4/eng.traineddata.gz', 'engine-6/worker.min.js', 'engine-6/s.wasm', 'lang-3/eng.traineddata.gz']) put(p);
    await expect(createFileStore(deps).prune(currentPaths(assets))).resolves.toBe(3);
    expect([...files.keys()].sort()).toEqual([
      `${BASE}/ocr/engine-7/s.wasm`,
      `${BASE}/ocr/engine-7/worker.min.js`,
      `${BASE}/ocr/lang-4/eng.traineddata.gz`,
    ]);
    expect(dirs.has(`${BASE}/ocr/engine-6`)).toBe(false);
    expect(dirs.has(`${BASE}/ocr/lang-3`)).toBe(false);
  });

  it('pruning with no ocr folder yet removes nothing', async () => {
    const { deps } = androidLike({});
    await expect(createFileStore(deps).prune(new Set(['engine-7/worker.min.js']))).resolves.toBe(0);
  });
});
