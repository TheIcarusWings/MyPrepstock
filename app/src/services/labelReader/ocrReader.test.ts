// SPDX-License-Identifier: GPL-3.0-only
// LabelReaderService with mock parts: the files a reading needs and their download (progress, hash
// check, offline, resume), and Apple Vision through a mock of the iOS plugin, which never falls
// back to a download (a language Vision lacks ends as "could not read").
import { describe, expect, it, vi } from 'vitest';
import { downloadFiles, filesFor, servedSize, sha256Hex, type AssetStore, type FileOutcome } from './assets';
import { createCacheStore, OCR_CACHE } from './assets.web';
import { languagesFor, languagesForScript, visionLanguages } from '../../domain/labelLanguages';
import type { OcrEngine } from './reader';
import { createReaderService } from './ocrReader';
import { createVisionReaderService } from './visionReader';
import type { OcrAssets, OcrFile, ReaderImage } from './types';
import { createVisionBridge, visionPage, type LabelReaderPlugin, type VisionResult } from './vision.ios';

const file = (path: string, bytes: number, gz = Math.round(bytes / 2)): OcrFile => ({ path, bytes, gz, sha256: `sha-${path}` });

const ASSETS: OcrAssets = {
  versions: { tesseract: '7.0.0', core: '7.0.0', model: '4.0.0_best_int' },
  worker: file('e/worker.min.js', 100),
  cores: {
    relaxedsimd: [file('e/r.js', 10), file('e/r.wasm', 1000)],
    simd: [file('e/s.js', 10), file('e/s.wasm', 1000)],
    plain: [file('e/p.js', 10), file('e/p.wasm', 1000)],
  },
  langs: {
    eng: file('l/eng.traineddata.gz', 3000, 3000),
    por: file('l/por.traineddata.gz', 1400, 1400),
    spa: file('l/spa.traineddata.gz', 2100, 2100),
    fra: file('l/fra.traineddata.gz', 700, 700),
    deu: file('l/deu.traineddata.gz', 1300, 1300),
    ita: file('l/ita.traineddata.gz', 1600, 1600),
    pol: file('l/pol.traineddata.gz', 2600, 2600),
    rus: file('l/rus.traineddata.gz', 2700, 2700),
    jpn: file('l/jpn.traineddata.gz', 2000, 2000),
    chi_sim: file('l/chi_sim.traineddata.gz', 1700, 1700),
  },
  langDir: 'l',
  engineDir: 'e',
};

function memoryStore(options: { fail?: string; offlineAt?: string } = {}) {
  const kept = new Set<string>();
  const fetched: string[] = [];
  const store: AssetStore & { kept: Set<string>; fetched: string[] } = {
    kept,
    fetched,
    baseUrl: async () => 'https://app.test/ocr/',
    has: async (f) => kept.has(f.path),
    async fetchFile(f, onBytes): Promise<FileOutcome> {
      fetched.push(f.path);
      if (options.offlineAt === f.path) return 'offline';
      onBytes(f.bytes / 2);
      onBytes(f.bytes);
      if (options.fail === f.path) return 'failed';
      kept.add(f.path);
      return 'done';
    },
    clear: async () => kept.clear(),
  };
  return store;
}

const image = { width: 100, height: 50, toDataURL: () => 'data:image/jpeg;base64,QUJD' } as unknown as ReaderImage;

function wasmEngine(): OcrEngine & { calls: string[][] } {
  const calls: string[][] = [];
  return {
    calls,
    recognize: async (_img, langs) => {
      calls.push([...langs]);
      return { width: 100, height: 50, lines: [] };
    },
    terminate: async () => undefined,
  };
}

describe('languages', () => {
  it('the app language plus English (owner decision 4)', () => {
    expect(languagesFor('pt-PT')).toEqual(['por', 'eng']);
    expect(languagesFor('en')).toEqual(['eng']);
    expect(languagesFor('zh-Hans')).toEqual(['chi_sim', 'eng']);
  });

  it('another alphabet', () => {
    expect(languagesForScript('cyrillic', 'pt-PT')).toEqual(['rus', 'eng']);
    expect(languagesForScript('latin', 'pt-PT')).toEqual(['por', 'eng']);
    expect(languagesForScript('latin', 'ru')).toEqual(['eng']);
    expect(languagesForScript('japanese', 'en')).toEqual(['jpn', 'eng']);
  });

  it("Vision's codes, case-insensitive, base language accepted, Polish read with English", () => {
    expect(visionLanguages(['por', 'eng'], ['en-US', 'fr-FR', 'pt-BR'])).toEqual(['pt-BR', 'en-US']);
    expect(visionLanguages(['pol', 'eng'], ['en-US'])).toEqual(['en-US']);
    expect(visionLanguages(['rus', 'eng'], ['en-US', 'fr-FR'])).toBeNull();
    expect(visionLanguages(['deu'], ['DE-de'])).toEqual(['DE-de']);
    expect(visionLanguages(['chi_sim'], ['zh-Hant'])).toBeNull();
  });
});

describe('the files a reading needs and their download', () => {
  it('worker, one core build and each language once', () => {
    expect(filesFor(ASSETS, ['por', 'eng', 'eng'], 'simd').map((f) => f.path)).toEqual([
      'e/worker.min.js',
      'e/s.js',
      'e/s.wasm',
      'l/por.traineddata.gz',
      'l/eng.traineddata.gz',
    ]);
  });

  it('progress in served bytes, ending at the total', async () => {
    const store = memoryStore();
    const files = filesFor(ASSETS, ['eng'], 'simd');
    const progress: number[] = [];
    await expect(downloadFiles(store, files, (p) => progress.push(p.done))).resolves.toBe('done');
    expect(progress.at(-1)).toBe(servedSize(files));
    expect(progress).toEqual([...progress].sort((a, b) => a - b));
  });

  it('offline before the start', async () => {
    const store = memoryStore();
    await expect(downloadFiles(store, filesFor(ASSETS, ['eng'], 'simd'), () => undefined, { isOnline: () => false })).resolves.toBe('offline');
    expect(store.fetched).toEqual([]);
  });

  it('a failed file stops the download; the next attempt fetches only what is missing', async () => {
    const store = memoryStore({ fail: 'e/s.wasm' });
    const service = createReaderService({
      assets: ASSETS,
      store,
      createWasmEngine: async () => wasmEngine(),
      detectVariant: async () => 'simd',
      isOnline: () => true,
    });
    await expect(service.download(['eng'], () => undefined)).resolves.toBe('failed');
    expect(store.kept).toEqual(new Set(['e/worker.min.js', 'e/s.js']));
    const status = await service.status(['eng']);
    expect(status).toEqual({ ready: false, downloadBytes: 500 + 3000 });
  });

  it('a reading before the download says so; after it the engine reads with its files', async () => {
    const store = memoryStore();
    const engine = wasmEngine();
    const createWasmEngine = vi.fn(async () => engine);
    const service = createReaderService({ assets: ASSETS, store, createWasmEngine, detectVariant: async () => 'relaxedsimd', isOnline: () => true });
    expect(service.engine).toBe('wasm');
    await expect(service.read(image, ['por', 'eng'])).resolves.toEqual({ ok: false, error: 'needsDownload' });
    expect(await service.status(['por', 'eng'])).toEqual({ ready: false, downloadBytes: 50 + 5 + 500 + 1400 + 3000 });
    await service.download(['por', 'eng'], () => undefined);
    expect(await service.status(['por', 'eng'])).toEqual({ ready: true, downloadBytes: 0 });
    await expect(service.read(image, ['por', 'eng'])).resolves.toMatchObject({ ok: true, engine: 'wasm' });
    expect(createWasmEngine).toHaveBeenCalledWith(ASSETS, 'https://app.test/ocr/', ['por', 'eng'], 'relaxedsimd');
    await service.clearData();
    expect(store.kept.size).toBe(0);
  });
});

describe('Apple Vision (iPhone) with a mock of the plugin', () => {
  const RESULT: VisionResult = {
    lines: [
      {
        text: 'Energia 412 kJ / 98 kcal',
        confidence: 1,
        box: { x: 0.1, y: 0.2, w: 0.5, h: 0.1 },
        words: [{ text: '98', confidence: 1, box: { x: 0.4, y: 0.2, w: 0.05, h: 0.1 } }],
      },
    ],
  };

  function plugin(languages: string[]): LabelReaderPlugin & { recognize: ReturnType<typeof vi.fn> } {
    return {
      supportedLanguages: vi.fn(async () => ({ languages })),
      recognize: vi.fn(async () => RESULT),
    };
  }

  it('maps the plugin result to the photo pixels', () => {
    const page = visionPage(RESULT, 1000, 500);
    expect(page.lines[0]).toMatchObject({ text: 'Energia 412 kJ / 98 kcal', confidence: 1, box: { x: 100, y: 100, w: 500, h: 50 } });
    expect(page.lines[0]?.words[0]?.box).toEqual({ x: 400, y: 100, w: 50, h: 50 });
  });

  it('reads on the device with Vision, nothing to download', async () => {
    const p = plugin(['en-US', 'pt-BR', 'fr-FR']);
    const service = createVisionReaderService({ vision: createVisionBridge(async () => p) });
    expect(service.engine).toBe('vision');
    expect(await service.status(['por', 'eng'])).toEqual({ ready: true, downloadBytes: 0 });
    const out = await service.read(image, ['por', 'eng']);
    expect(out).toMatchObject({ ok: true, engine: 'vision' });
    expect(p.recognize).toHaveBeenCalledWith({ image: 'QUJD', languages: ['pt-BR', 'en-US'] });
  });

  it('Polish reads with the English model', async () => {
    const p = plugin(['en-US', 'de-DE']);
    const service = createVisionReaderService({ vision: createVisionBridge(async () => p) });
    await expect(service.read(image, ['pol', 'eng'])).resolves.toMatchObject({ ok: true, engine: 'vision' });
    expect(p.recognize).toHaveBeenCalledWith({ image: 'QUJD', languages: ['en-US'] });
  });

  it('a language Vision lacks on this iOS: "could not read", never a download', async () => {
    // iOS 15: no Russian, Japanese or Chinese.
    const p = plugin(['en-US', 'fr-FR', 'it-IT', 'de-DE', 'es-ES', 'pt-BR']);
    const service = createVisionReaderService({ vision: createVisionBridge(async () => p) });
    expect(await service.status(['rus', 'eng'])).toEqual({ ready: true, downloadBytes: 0 });
    const progress: unknown[] = [];
    await expect(service.download(['rus', 'eng'], (x) => progress.push(x))).resolves.toBe('done');
    expect(progress).toEqual([{ done: 0, total: 0 }]);
    await expect(service.read(image, ['rus', 'eng'])).resolves.toEqual({ ok: false, error: 'unsupported' });
    await expect(service.read(image, ['jpn', 'eng'])).resolves.toEqual({ ok: false, error: 'unsupported' });
    expect(p.recognize).not.toHaveBeenCalled();
  });

  it('a plugin that cannot list its languages: the reader could not start', async () => {
    const p: LabelReaderPlugin = {
      supportedLanguages: async () => Promise.reject(new Error('not implemented')),
      recognize: async () => RESULT,
    };
    const service = createVisionReaderService({ vision: createVisionBridge(async () => p) });
    expect((await service.status(['eng'])).ready).toBe(true);
    await expect(service.read(image, ['eng'])).resolves.toEqual({ ok: false, error: 'engineFailed' });
  });

  it('the iPhone module carries no WebAssembly reader', async () => {
    const source: string = (await import('./visionReader.ts?raw')).default;
    const imports = source.split('\n').filter((l) => /^import|import\(/.test(l)).join('\n');
    expect(imports).toMatch(/vision\.ios/);
    expect(imports).not.toMatch(/ocrReader|ocrEngine|tesseract|mp-ocr-assets|assets\.native|wasm-feature-detect/);
  });
});

describe('the PWA cache store', () => {
  function fakeCaches() {
    const entries = new Map<string, Response>();
    const cache = {
      match: async (url: string) => entries.get(url)?.clone(),
      put: async (url: string, res: Response) => void entries.set(url, res),
      delete: async (url: string) => entries.delete(url),
    } as unknown as Cache;
    const deleted: string[] = [];
    const storage = {
      open: async () => cache,
      delete: async (name: string) => {
        deleted.push(name);
        entries.clear();
        return true;
      },
    } as unknown as CacheStorage;
    return { storage, entries, deleted };
  }

  it('fetches from our own origin, checks the SHA-256 and keeps the file', async () => {
    const body = new TextEncoder().encode('worker code');
    const f: OcrFile = { path: 'e/worker.min.js', bytes: body.length, gz: 5, sha256: await sha256Hex(body) };
    const { storage, entries, deleted } = fakeCaches();
    const fetchImpl = vi.fn(async () => new Response(body));
    const store = createCacheStore({ origin: 'https://app.test', fetchImpl: fetchImpl as unknown as typeof fetch, cachesImpl: storage });
    expect(await store.baseUrl()).toBe('https://app.test/ocr/');
    expect(await store.has(f)).toBe(false);
    const seen: number[] = [];
    await expect(store.fetchFile(f, (n) => seen.push(n))).resolves.toBe('done');
    expect(fetchImpl).toHaveBeenCalledWith('https://app.test/ocr/e/worker.min.js', expect.objectContaining({ credentials: 'omit' }));
    expect(seen.at(-1)).toBe(body.length);
    expect(await store.has(f)).toBe(true);
    expect(entries.get('https://app.test/ocr/e/worker.min.js')?.headers.get('Content-Type')).toBe('text/javascript');
    await store.clear();
    expect(deleted).toEqual([OCR_CACHE]);
  });

  it('a file that does not match its hash is not kept', async () => {
    const f: OcrFile = { path: 'e/s.wasm', bytes: 3, gz: 3, sha256: 'not-the-hash' };
    const { storage } = fakeCaches();
    const store = createCacheStore({ origin: 'https://app.test', fetchImpl: (async () => new Response('abc')) as unknown as typeof fetch, cachesImpl: storage });
    await expect(store.fetchFile(f, () => undefined)).resolves.toBe('failed');
    expect(await store.has(f)).toBe(false);
  });

  it('an entry the service worker kept unchecked counts only if it matches its hash', async () => {
    // The `mp-ocr` route (CacheFirst) keeps every 200 it fetched, before the hash check here.
    const good = new TextEncoder().encode('worker code');
    const f: OcrFile = { path: 'e/worker.min.js', bytes: good.length, gz: 5, sha256: await sha256Hex(good) };
    const url = 'https://app.test/ocr/e/worker.min.js';
    const { storage, entries } = fakeCaches();
    const fetchImpl = vi.fn(async () => new Response('<!doctype html>'));
    const store = createCacheStore({ origin: 'https://app.test', fetchImpl: fetchImpl as unknown as typeof fetch, cachesImpl: storage });
    entries.set(url, new Response('<!doctype html>'));
    expect(await store.has(f)).toBe(false);
    // The bad copy is gone, so the next download asks the network again.
    expect(entries.has(url)).toBe(false);
    entries.set(url, new Response(good));
    expect(await store.has(f)).toBe(true);
  });

  it('a download that fails its hash check removes the copy the service worker kept', async () => {
    const f: OcrFile = { path: 'e/s.wasm', bytes: 3, gz: 3, sha256: 'not-the-hash' };
    const url = 'https://app.test/ocr/e/s.wasm';
    const { storage, entries } = fakeCaches();
    const fetchImpl = async () => {
      entries.set(url, new Response('abc'));
      return new Response('abc');
    };
    const store = createCacheStore({ origin: 'https://app.test', fetchImpl: fetchImpl as unknown as typeof fetch, cachesImpl: storage });
    await expect(store.fetchFile(f, () => undefined)).resolves.toBe('failed');
    expect(entries.has(url)).toBe(false);
  });

  it('a network error while offline is offline', async () => {
    const { storage } = fakeCaches();
    const store = createCacheStore({
      origin: 'https://app.test',
      fetchImpl: (async () => Promise.reject(new TypeError('Failed to fetch'))) as unknown as typeof fetch,
      cachesImpl: storage,
      isOnline: () => false,
    });
    await expect(store.fetchFile(ASSETS.worker, () => undefined)).resolves.toBe('offline');
  });

  it('a .gz file the host sent with Content-Encoding arrives unpacked and is accepted', async () => {
    const raw = new TextEncoder().encode('traineddata, unpacked by the browser');
    const f: OcrFile = { path: 'l/eng.traineddata.gz', bytes: 10, gz: 10, sha256: 'packed-hash', raw: { bytes: raw.length, sha256: await sha256Hex(raw) } };
    const { storage } = fakeCaches();
    const fetchImpl = async () => new Response(raw, { headers: { 'Content-Encoding': 'gzip' } });
    const store = createCacheStore({ origin: 'https://app.test', fetchImpl: fetchImpl as unknown as typeof fetch, cachesImpl: storage });
    const seen: number[] = [];
    await expect(store.fetchFile(f, (n) => seen.push(n))).resolves.toBe('done');
    // Progress stays in packed bytes, so it matches the size shown.
    expect(seen.at(-1)).toBe(10);
  });
});

