// SPDX-License-Identifier: GPL-3.0-only
// Apple Vision on iPhone (ADR-0009 owner decision 6): the app's own iOS-only plugin "LabelReader"
// (ios/App/App/LabelReaderPlugin.swift, registered in MainViewController like AppSettings) runs
// `VNRecognizeTextRequest` at the accurate level on the device. Nothing is downloaded and nothing
// leaves the phone. Its languages differ by iOS version, so they are read at run time; a language
// Vision lacks ends as "could not read" (visionReader.ts), never in a download.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import type { OcrBox, OcrLine, OcrPage } from '../../domain/labelRead';
import type { OcrEngine } from './reader';

/** A box as the plugin returns it: fractions of the image, origin top left. */
export interface VisionBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface VisionResult {
  lines: Array<{
    text: string;
    confidence: number;
    box: VisionBox;
    words: Array<{ text: string; confidence: number; box: VisionBox }>;
  }>;
}

/** The JS face of LabelReaderPlugin.swift. */
export interface LabelReaderPlugin {
  supportedLanguages(): Promise<{ languages: string[] }>;
  /** `image`: a JPEG, base64 without the data-URL prefix. */
  recognize(options: { image: string; languages: string[] }): Promise<VisionResult>;
}

export async function loadVisionPlugin(): Promise<LabelReaderPlugin> {
  const { registerPlugin } = await import('@capacitor/core');
  const plugin = registerPlugin<LabelReaderPlugin>('LabelReader');
  // Never resolve a promise with the plugin itself: Capacitor's proxy answers every property,
  // `then` included, so awaiting it calls a native "then" that never settles and the sheet hangs.
  return {
    supportedLanguages: () => plugin.supportedLanguages(),
    recognize: (options) => plugin.recognize(options),
  };
}

export function toPixels(b: VisionBox, width: number, height: number): OcrBox {
  return { x: b.x * width, y: b.y * height, w: b.w * width, h: b.h * height };
}

/** The plugin's result as a page in the photo's pixels. */
export function visionPage(result: VisionResult, width: number, height: number): OcrPage {
  const lines: OcrLine[] = (result.lines ?? [])
    .filter((l) => typeof l.text === 'string' && l.text.trim() !== '')
    .map((l) => ({
      text: l.text,
      confidence: Math.max(0, Math.min(1, Number(l.confidence) || 0)),
      box: toPixels(l.box, width, height),
      words: (l.words ?? []).map((w) => ({
        text: w.text,
        confidence: Math.max(0, Math.min(1, Number(w.confidence) || 0)),
        box: toPixels(w.box, width, height),
      })),
    }));
  return { width, height, lines };
}

export interface VisionBridge {
  /** Vision's recognition languages on this iPhone (read once). */
  supported(): Promise<string[]>;
  /** An engine reading in Vision's `languages` (already mapped and checked). */
  engine(languages: string[]): OcrEngine;
}

export function createVisionBridge(load: () => Promise<LabelReaderPlugin> = loadVisionPlugin): VisionBridge {
  let plugin: Promise<LabelReaderPlugin> | null = null;
  let languages: Promise<string[]> | null = null;
  const get = () => (plugin ??= load());
  return {
    supported() {
      languages ??= get()
        .then((p) => p.supportedLanguages())
        .then((r) => (Array.isArray(r.languages) ? r.languages : []))
        .catch(() => {
          languages = null;
          return [];
        });
      return languages;
    },
    engine(visionLangs) {
      return {
        async recognize(image) {
          const jpeg = image.toDataURL('image/jpeg', 0.92);
          const result = await (await get()).recognize({ image: jpeg.slice(jpeg.indexOf(',') + 1), languages: visionLangs });
          return visionPage(result, image.width, image.height);
        },
        async terminate() {
          // Vision keeps no worker: the request ends with the call.
        },
      };
    },
  };
}
