// SPDX-License-Identifier: GPL-3.0-only
// LabelReaderService (types.ts) on Android and the PWA: the WebAssembly engine with its downloadable
// files. The iPhone uses Apple Vision only (visionReader.ts) and never loads this module. Loaded
// with a dynamic import by index.ts on the first use of "Read from label", so none of it is in the
// initial JS; on the PWA it is not precached either: it is cached with the engine files
// (vite.config.ts, ADR-0009).
import { OCR_ASSETS } from 'virtual:mp-ocr-assets';
import { relaxedSimd, simd } from 'wasm-feature-detect';
import { currentPaths, downloadFiles, filesFor, missingFiles, servedSize, type AssetStore } from './assets';
import { createFileStore } from './assets.native';
import { createCacheStore } from './assets.web';
import { createReaderCore, type OcrEngine } from './reader';
import type { CoreVariant, LabelReaderService, OcrAssets, OcrLang } from './types';

export interface ReaderDeps {
  assets: OcrAssets;
  store: AssetStore;
  /** Starts a tesseract.js worker (ocrEngine.ts, its own lazy chunk). */
  createWasmEngine(assets: OcrAssets, base: string, langs: readonly OcrLang[], variant: CoreVariant): Promise<OcrEngine>;
  detectVariant(): Promise<CoreVariant>;
  isOnline(): boolean;
  timeoutMs?: number;
  /** Loads the engine's code once the files are in, so the PWA has it offline too. */
  warm?(): Promise<void>;
}

export interface WasmReaderService extends LabelReaderService {
  /** Removes an earlier version's files now, unless a reading or download is running (tests). */
  prune(): Promise<void>;
}

export function createReaderService(deps: ReaderDeps): WasmReaderService {
  let variant: Promise<CoreVariant> | null = null;
  const variantOf = () => (variant ??= deps.detectVariant().catch(() => 'plain' as const));
  const needed = async (langs: readonly OcrLang[]) => missingFiles(deps.store, filesFor(deps.assets, langs, await variantOf()));

  // After an app update, the engine and language files of the earlier version are removed: once per
  // session, lazily (after the first status check, so nothing extra runs at start-up), and never
  // while a reading or a download is running. A reading or download that starts meanwhile waits for
  // it; pruning only touches files this version does not use.
  let active = 0;
  let pruning: Promise<void> | null = null;
  let pruneDone = false;
  /** Asked for while a reading or download ran: done as soon as the last one ends. */
  let pruneWanted = false;
  const prune = (): Promise<void> => {
    if (pruneDone) return Promise.resolve();
    if (pruning) return pruning;
    if (active > 0) {
      pruneWanted = true;
      return Promise.resolve();
    }
    pruneWanted = false;
    pruning = deps.store
      .prune(currentPaths(deps.assets))
      .then(
        () => {
          pruneDone = true;
        },
        () => undefined,
      )
      .finally(() => {
        pruning = null;
      });
    return pruning;
  };
  const exclusive = async <T>(work: () => Promise<T>): Promise<T> => {
    // Waits for a prune already running; a prune never starts while `active` > 0.
    while (pruning) await pruning;
    active += 1;
    try {
      return await work();
    } finally {
      active -= 1;
      if (active === 0 && pruneWanted) void prune();
    }
  };

  const wasmCore = createReaderCore({
    kind: 'wasm',
    timeoutMs: deps.timeoutMs,
    createEngine: async (langs) => deps.createWasmEngine(deps.assets, await deps.store.baseUrl(), langs, await variantOf()),
  });

  return {
    engine: 'wasm',
    async status(langs) {
      const missing = await needed(langs);
      void prune();
      return { ready: missing.length === 0, downloadBytes: servedSize(missing) };
    },
    download: (langs, onProgress, signal) =>
      exclusive(async () => {
        const outcome = await downloadFiles(deps.store, await needed(langs), onProgress, { signal, isOnline: deps.isOnline });
        if (outcome === 'done') await deps.warm?.().catch(() => undefined);
        return outcome;
      }),
    read: (image, langs, signal) =>
      exclusive(async () => {
        if ((await needed(langs)).length > 0) return { ok: false, error: 'needsDownload' } as const;
        return wasmCore.read(image, langs, signal);
      }),
    prune,
    async clearData() {
      await deps.store.clear();
    },
  };
}

export async function detectVariant(): Promise<CoreVariant> {
  if (await relaxedSimd().catch(() => false)) return 'relaxedsimd';
  if (await simd().catch(() => false)) return 'simd';
  return 'plain';
}

/** The service of Android or the PWA with its real parts. */
export async function createPlatformReader(platform: 'android' | 'web'): Promise<LabelReaderService> {
  const store = platform === 'web' ? createCacheStore() : createFileStore();
  return createReaderService({
    assets: OCR_ASSETS,
    store,
    createWasmEngine: async (assets, base, langs, v) => (await import('./ocrEngine')).createTesseractEngine(assets, base, langs, v),
    detectVariant,
    warm: async () => {
      await import('./ocrEngine');
    },
    isOnline: () => (typeof navigator === 'undefined' ? true : navigator.onLine),
  });
}
