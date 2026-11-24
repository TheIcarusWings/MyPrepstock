// SPDX-License-Identifier: GPL-3.0-only
// The decoding engine (docs/architecture.md 10.1 rules 2 and 3, ADR-0003). This module is only
// ever loaded with a dynamic import, so the ponyfill and its ~1 MB .wasm stay out of the initial
// bundle. The .wasm is an asset of the app (Vite `?url`), precached by the service worker; the
// library's default of fetching it from jsDelivr is overridden before the first detector exists.
//
// Always the ponyfill: the browser's own BarcodeDetector is never used (it is backed by Play
// Services on Android and missing on iOS).
import { BarcodeDetector, prepareZXingModule } from 'barcode-detector/ponyfill';
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';
import { SCAN_FORMATS } from './types';

export interface RawDetection {
  rawValue: string;
  format: string;
}

export interface Engine {
  detect(image: ImageData | HTMLCanvasElement | OffscreenCanvas | Blob): Promise<RawDetection[]>;
}

/** The URL the engine loads its .wasm from: always the app's own origin. */
export const ZXING_WASM_URL: string = wasmUrl;

let ready: Promise<Engine> | null = null;

/** Instantiates the wasm module once and returns a detector for the four retail formats. */
export function loadEngine(): Promise<Engine> {
  ready ??= (async () => {
    await prepareZXingModule({
      overrides: {
        locateFile: (path: string, prefix: string) =>
          path.endsWith('.wasm') ? ZXING_WASM_URL : prefix + path,
      },
      fireImmediately: true,
    });
    const detector = new BarcodeDetector({ formats: [...SCAN_FORMATS] });
    return {
      async detect(image) {
        const found = await detector.detect(image);
        return found.map((b) => ({ rawValue: b.rawValue, format: b.format }));
      },
    };
  })();
  // A failed load may be retried (for example after the service worker finished installing).
  ready.catch(() => {
    ready = null;
  });
  return ready;
}
