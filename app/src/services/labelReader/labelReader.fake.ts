// SPDX-License-Identifier: GPL-3.0-only
// Deterministic LabelReaderService for component tests and the `?fake=labelReader` flag: no engine,
// no download. It answers with the page it was given (or none: "could not read").
import type { OcrPage } from '../../domain/labelRead';
import type { DownloadOutcome, LabelReaderService, OcrLang, ReadError } from './types';

export interface FakeLabelReaderOptions {
  engine?: 'vision' | 'wasm';
  /** Bytes the first reading still needs; 0 = ready. */
  downloadBytes?: number;
  downloadOutcome?: DownloadOutcome;
  /** Text lines the reading finds (one word per space-separated token), or an error. */
  lines?: string[];
  error?: ReadError;
  /** Milliseconds the reading takes. */
  delayMs?: number;
}

export interface FakeLabelReader extends LabelReaderService {
  readonly calls: { status: OcrLang[][]; download: OcrLang[][]; read: OcrLang[][]; clear: number };
}

/** A page from text lines, laid out on a 24 px grid. */
export function fakePage(lines: readonly string[], width = 600, height = 400): OcrPage {
  return {
    width,
    height,
    lines: lines.map((text, row) => {
      let x = 16;
      const words = text
        .split(/\s+/)
        .filter(Boolean)
        .map((w) => {
          const word = { text: w, confidence: 0.96, box: { x, y: 16 + row * 24, w: w.length * 9, h: 18 } };
          x += w.length * 9 + 9;
          return word;
        });
      return { text, confidence: 0.96, box: { x: 16, y: 16 + row * 24, w: x - 16, h: 18 }, words };
    }),
  };
}

export function createFakeLabelReader(options: FakeLabelReaderOptions = {}): FakeLabelReader {
  let missing = options.downloadBytes ?? 0;
  const calls: FakeLabelReader['calls'] = { status: [], download: [], read: [], clear: 0 };
  const wait = (signal?: AbortSignal) =>
    new Promise<boolean>((resolve) => {
      if (!options.delayMs) return resolve(true);
      const t = setTimeout(() => resolve(true), options.delayMs);
      signal?.addEventListener('abort', () => {
        clearTimeout(t);
        resolve(false);
      });
    });
  return {
    calls,
    engine: options.engine ?? 'wasm',
    async status(langs) {
      calls.status.push([...langs]);
      return { ready: missing === 0, downloadBytes: missing };
    },
    async download(langs, onProgress, signal) {
      calls.download.push([...langs]);
      const outcome = options.downloadOutcome ?? 'done';
      onProgress({ done: 0, total: missing });
      if (outcome !== 'done') return outcome;
      if (!(await wait(signal))) return 'cancelled';
      onProgress({ done: missing, total: missing });
      missing = 0;
      return 'done';
    },
    async read(_image, langs, signal) {
      calls.read.push([...langs]);
      if (missing > 0) return { ok: false, error: 'needsDownload' };
      if (!(await wait(signal))) return { ok: false, error: 'cancelled' };
      if (options.error) return { ok: false, error: options.error };
      return { ok: true, page: fakePage(options.lines ?? []), engine: options.engine ?? 'wasm' };
    },
    async clearData() {
      calls.clear += 1;
    },
  };
}
