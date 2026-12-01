// SPDX-License-Identifier: GPL-3.0-only
// The native file store against a fake of @capacitor/filesystem that behaves like the Android
// plugin: `downloadFile` (LegacyFilesystemImplementation.kt) opens the target file directly and
// ignores `recursive`, so it fails when the parent folder does not exist yet; `mkdir` fails for a
// folder that is already there. The WebView's read-back of the file is a fake `fetch`.
import { describe, expect, it } from 'vitest';
import { sha256Hex } from './assets';
import { createFileStore, type FileStoreDeps } from './assets.native';
import type { OcrFile } from './types';

const BASE = '/data/user/0/app/files';
const text = (s: string) => new TextEncoder().encode(s);

function androidLike(served: Record<string, Uint8Array>) {
  const dirs = new Set<string>([BASE]);
  const files = new Map<string, Uint8Array>();
  const calls: string[] = [];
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
    async addListener() {
      return { remove: async () => undefined };
    },
    async downloadFile({ url, path }: { url: string; path: string }) {
      calls.push(`download ${url}`);
      const target = abs(path);
      if (!dirs.has(parent(target))) throw new Error('ENOENT (No such file or directory)');
      const data = served[url];
      if (!data) throw new Error('404');
      files.set(target, data);
      return { path: target };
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
    async rmdir({ path }: { path: string }) {
      const target = abs(path);
      for (const f of [...files.keys()]) if (f.startsWith(`${target}/`)) files.delete(f);
      for (const d of [...dirs]) if (d === target || d.startsWith(`${target}/`)) dirs.delete(d);
    },
  };
  const deps: FileStoreDeps = {
    filesystem: async () => ({ Filesystem, Directory: { Data: 'DATA' } }) as never,
    core: async () => ({ Capacitor: { convertFileSrc: (uri: string) => uri.replace('file://', 'https://localhost/_capacitor_file_') } }) as never,
    fetchImpl: (async (url: string) => {
      const data = files.get(url.replace('https://localhost/_capacitor_file_', ''));
      return data ? new Response(data as Uint8Array<ArrayBuffer>) : new Response('', { status: 404 });
    }) as unknown as typeof fetch,
    isOnline: () => true,
    origin: 'https://app.test',
  };
  return { deps, files, dirs, calls };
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
});
