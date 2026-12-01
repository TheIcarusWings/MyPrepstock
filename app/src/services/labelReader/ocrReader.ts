// SPDX-License-Identifier: GPL-3.0-only
// LabelReaderService (types.ts) on Android and the PWA: the WebAssembly engine with its downloadable
// files. The iPhone uses Apple Vision only (visionReader.ts) and never loads this module. Loaded
// with a dynamic import by index.ts on the first use of "Read from label", so none of it is in the
// initial JS; on the PWA it is not precached either: it is cached with the engine files
// (vite.config.ts, ADR-0009).
import { OCR_ASSETS } from 'virtual:mp-ocr-assets';
import { relaxedSimd, simd } from 'wasm-feature-detect';
import { downloadFiles, filesFor, missingFiles, servedSize, type AssetStore } from './assets';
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

export function createReaderService(deps: ReaderDeps): LabelReaderService {
  let variant: Promise<CoreVariant> | null = null;
  const variantOf = () => (variant ??= deps.detectVariant().catch(() => 'plain' as const));
  const needed = async (langs: readonly OcrLang[]) => missingFiles(deps.store, filesFor(deps.assets, langs, await variantOf()));
  const wasmCore = createReaderCore({
    kind: 'wasm',
    timeoutMs: deps.timeoutMs,
    createEngine: async (langs) => deps.createWasmEngine(deps.assets, await deps.store.baseUrl(), langs, await variantOf()),
  });

  return {
    engine: 'wasm',
    async status(langs) {
      const missing = await needed(langs);
      return { ready: missing.length === 0, downloadBytes: servedSize(missing) };
    },
    async download(langs, onProgress, signal) {
      const outcome = await downloadFiles(deps.store, await needed(langs), onProgress, { signal, isOnline: deps.isOnline });
      if (outcome === 'done') await deps.warm?.().catch(() => undefined);
      return outcome;
    },
    async read(image, langs, signal) {
      if ((await needed(langs)).length > 0) return { ok: false, error: 'needsDownload' };
      return wasmCore.read(image, langs, signal);
    },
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
