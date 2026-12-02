// SPDX-License-Identifier: GPL-3.0-only
// Picks the LabelReaderService (types.ts) for the platform, like the scanner (ADR-0003, ADR-0009).
// The implementation is a dynamic import made on the first call, so the initial JS carries none of
// it: the service chunk on the first "Read from label", the tesseract.js chunk on the first reading
// that needs it. `?fake=labelReader` (test-flag builds only) uses the deterministic fake.
import type { LabelCamera, LabelReaderService } from './types';
import type { FakeLabelReaderOptions } from './labelReader.fake';

export type { LabelReaderService, OcrLang, LabelScript, PackStatus, ReadOutcome, DownloadOutcome } from './types';
export type { LabelCamera, CameraSession } from './types';

/** Test hooks of the fake on `window` (only reachable when the `?fake=` flag is enabled). */
interface FakeReaderWindow {
  __mpFakeLabelReaderOptions?: FakeLabelReaderOptions;
  __mpFakeLabelReader?: LabelReaderService;
}

/** The PWA's cache of the reader (assets.web.ts `OCR_CACHE`, vite.config.ts runtimeCaching). */
const OCR_CACHE_NAME = 'mp-ocr';

function lazy(platform: 'ios' | 'android' | 'web', load: () => Promise<LabelReaderService>): LabelReaderService {
  let service: Promise<LabelReaderService> | null = null;
  const get = () => {
    service ??= load();
    service.catch(() => {
      service = null;
    });
    return service;
  };
  return {
    engine: platform === 'ios' ? 'vision' : 'wasm',
    status: async (langs) => (await get()).status(langs),
    download: async (langs, onProgress, signal) => {
      try {
        return await (await get()).download(langs, onProgress, signal);
      } catch {
        return 'failed';
      }
    },
    read: async (image, langs, signal) => {
      try {
        return await (await get()).read(image, langs, signal);
      } catch {
        return { ok: false, error: 'engineFailed' };
      }
    },
    clearData: async () => {
      // "Delete all data" must not depend on the reader's chunk (the PWA caches it with the data,
      // so it may be missing offline): on the web the cache is deleted directly.
      // Never load the reader's chunk just to clear it: without Cache Storage there is nothing to clear.
      // Nothing to remove is not a failure; a store that cannot be removed rejects, and the caller
      // says so (deleteEverything.ts).
      if (platform === 'web') {
        if (typeof caches !== 'undefined') await caches.delete(OCR_CACHE_NAME);
        return;
      }
      // Native: only the small file store, not the reader with its manifest and engine glue. On
      // iPhone this removes what an earlier build may have downloaded; current builds keep nothing.
      const { createFileStore } = await import('./assets.native');
      await createFileStore().clear();
    },
  };
}

export function createLabelReader(platform: 'ios' | 'android' | 'web', fake: ReadonlySet<string> = new Set()): LabelReaderService {
  if (fake.has('labelReader')) {
    const hooks = (typeof window === 'undefined' ? {} : window) as FakeReaderWindow;
    return lazy(platform, async () => {
      const { createFakeLabelReader } = await import('./labelReader.fake');
      const reader = createFakeLabelReader(hooks.__mpFakeLabelReaderOptions);
      hooks.__mpFakeLabelReader = reader;
      return reader;
    });
  }
  // iPhone: Apple Vision only; the WebAssembly reader and its manifest are never loaded there.
  if (platform === 'ios') return lazy(platform, async () => (await import('./visionReader')).createPlatformVisionReader());
  return lazy(platform, async () => (await import('./ocrReader')).createPlatformReader(platform));
}

/** The capture camera, loaded on first use; `?fake=labelCamera` is the test-flag stub. */
export function createLabelCameraService(fake: ReadonlySet<string> = new Set()): LabelCamera {
  let camera: Promise<LabelCamera> | null = null;
  const get = () =>
    (camera ??= fake.has('labelCamera')
      ? import('./labelCamera.fake').then((m) => m.createFakeLabelCamera())
      : import('./labelCamera').then((m) => m.createLabelCamera()));
  return {
    checkPermission: async () => (await get()).checkPermission(),
    start: async (video) => (await get()).start(video),
    fromFile: async (file) => (await get()).fromFile(file),
  };
}
