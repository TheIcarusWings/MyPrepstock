// SPDX-License-Identifier: GPL-3.0-only
// Field-test harness (scripts/field-test.mjs; ADR-0009 "Risks: real-world accuracy"): the app's own
// reader, the WebAssembly engine with its preprocessing, and the extractor, run on one photo at a
// time. Dev server only; never part of a build.
import { readLabel } from '../../src/domain/labelRead';
import type { OcrLang } from '../../src/domain/labelLanguages';
import { createPlatformReader } from '../../src/services/labelReader/ocrReader';

declare global {
  interface Window {
    runFieldTest(dataUrl: string, langs: OcrLang[]): Promise<unknown>;
  }
}

const reader = createPlatformReader('web');

async function canvasOf(dataUrl: string): Promise<HTMLCanvasElement> {
  const blob = await (await fetch(dataUrl)).blob();
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0);
  bitmap.close();
  return canvas;
}

window.runFieldTest = async (dataUrl, langs) => {
  const service = await reader;
  const status = await service.status(langs);
  if (!status.ready) {
    const outcome = await service.download(langs, () => undefined);
    if (outcome !== 'done') return { error: `download ${outcome}` };
  }
  const started = performance.now();
  const out = await service.read(await canvasOf(dataUrl), langs);
  const ms = Math.round(performance.now() - started);
  if (!out.ok) return { error: out.error, ms };
  const read = readLabel(out.page);
  return { ms, text: read.text, energy: read.energy, size: read.size };
};

const state = document.getElementById('state');
if (state) state.textContent = 'ready';
