// SPDX-License-Identifier: GPL-3.0-only
// The WebAssembly OCR engine (ADR-0009): tesseract.js 7 in a Web Worker, LSTM only. This module is
// the lazy chunk `ocrEngine-*.js`, loaded on the first label read; with the worker and core files it
// stays within the §18.1 budget of 1.3 MB gzip (scripts/check-budget.mjs).
//
// Every path is on our own origin or the app's own files (`base`): `workerPath`, `corePath` and
// `langPath` are always set, so tesseract.js never falls back to its jsDelivr defaults, and its own
// IndexedDB cache is off (`cacheMethod: 'none'`): the files live in the `mp-ocr` cache or the app's
// data folder (assets.web.ts, assets.native.ts). The worker is started per reading and terminated
// after it (reader.ts).
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { createWorker, type Page } from 'tesseract.js';
import type { OcrLine, OcrPage, OcrWord } from '../../domain/labelRead';
import { prepareForOcr } from './preprocess.canvas';
import type { OcrEngine } from './reader';
import type { CoreVariant, OcrAssets, OcrLang } from './types';

const box = (b: { x0: number; y0: number; x1: number; y1: number }) => ({ x: b.x0, y: b.y0, w: b.x1 - b.x0, h: b.y1 - b.y0 });

/** Tesseract's blocks → the reader's page, boxes mapped onto the photo. */
export function pageOf(data: Page, size: { width: number; height: number }, toPhoto: (b: OcrWord['box']) => OcrWord['box']): OcrPage {
  const lines: OcrLine[] = [];
  for (const block of data.blocks ?? []) {
    for (const paragraph of block.paragraphs) {
      for (const line of paragraph.lines) {
        const words: OcrWord[] = line.words
          .filter((w) => w.text.trim() !== '')
          .map((w) => ({ text: w.text, confidence: w.confidence / 100, box: toPhoto(box(w.bbox)) }));
        const text = line.text.replace(/\s+$/, '');
        if (text.trim() === '') continue;
        lines.push({ text, confidence: line.confidence / 100, box: toPhoto(box(line.bbox)), words });
      }
    }
  }
  return { width: size.width, height: size.height, lines };
}

/** Starts one tesseract.js worker for `langs`, loading every file from `base` (ends in `ocr/`). */
export async function createTesseractEngine(assets: OcrAssets, base: string, langs: readonly OcrLang[], variant: CoreVariant): Promise<OcrEngine> {
  const [glue] = assets.cores[variant];
  const worker = await createWorker([...langs], 1 /* OEM.LSTM_ONLY */, {
    workerPath: `${base}${assets.worker.path}`,
    corePath: `${base}${glue.path}`,
    langPath: `${base}${assets.langDir}`,
    cacheMethod: 'none',
    gzip: true,
    workerBlobURL: false,
    legacyCore: false,
    legacyLang: false,
  });
  await worker.setParameters({
    // A single uniform block (ADR-0009 prototype: the biggest gain after deskew).
    tessedit_pageseg_mode: '6' as never,
    preserve_interword_spaces: '1',
  });
  return {
    async recognize(image) {
      const prepared = prepareForOcr(image);
      try {
        const { data } = await worker.recognize(prepared.canvas, {}, { text: true, blocks: true });
        return pageOf(data, { width: image.width, height: image.height }, prepared.toPhoto);
      } finally {
        // The processed copy of the photo is dropped at once.
        prepared.canvas.width = 0;
        prepared.canvas.height = 0;
      }
    },
    async terminate() {
      await worker.terminate();
    },
  };
}
