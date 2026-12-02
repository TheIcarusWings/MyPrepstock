// SPDX-License-Identifier: GPL-3.0-only
// LabelReaderService on iPhone (owner decision of 1 Dec 2026, ADR-0009 "Implementation"): Apple
// Vision only. The iPhone never downloads the reading engine and never runs WebAssembly for it:
// Vision covers all ten app languages on iOS 16 and later (Polish is read with the English model).
// Its languages are checked at run time with `supportedRecognitionLanguages`; when Vision on this
// iPhone lacks one (iOS 15 has no ja, ru or zh), the reading ends as "could not read" with "Type it
// instead" (`unsupported`). Loaded with a dynamic import by index.ts on iPhone only, so it carries
// none of the tesseract.js manifest or glue.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { visionLanguages } from '../../domain/labelLanguages';
import { createReaderCore } from './reader';
import type { LabelReaderService, OcrLang } from './types';
import { createVisionBridge, type VisionBridge } from './vision.ios';

export interface VisionReaderDeps {
  vision: VisionBridge;
  timeoutMs?: number;
}

export function createVisionReaderService(deps: VisionReaderDeps): LabelReaderService {
  /** Vision's codes for `langs`; `null` when Vision lacks one; `[]` when it lists none at all. */
  const mapped = async (langs: readonly OcrLang[]): Promise<string[] | null> => {
    const supported = await deps.vision.supported();
    if (supported.length === 0) return [];
    return visionLanguages(langs, supported);
  };
  const core = createReaderCore({
    kind: 'vision',
    timeoutMs: deps.timeoutMs,
    createEngine: async (langs) => {
      const codes = await mapped(langs);
      if (!codes || codes.length === 0) throw new Error('Vision lacks a language');
      return deps.vision.engine(codes);
    },
  });

  return {
    engine: 'vision',
    // Nothing is ever downloaded on iPhone.
    async status() {
      return { ready: true, downloadBytes: 0 };
    },
    async download(_langs, onProgress) {
      onProgress({ done: 0, total: 0 });
      return 'done';
    },
    async read(image, langs, signal) {
      const codes = await mapped(langs);
      // A plugin that lists no language at all could not start: "could not read" as an engine failure.
      if (codes && codes.length === 0) return { ok: false, error: 'engineFailed' };
      if (!codes) return { ok: false, error: 'unsupported' };
      return core.read(image, langs, signal);
    },
    async clearData() {
      // Nothing of the reader's is kept on iPhone. index.ts still removes an `ocr/` folder an
      // earlier build may have left.
    },
  };
}

/** The iPhone service with the real plugin. */
export async function createPlatformVisionReader(): Promise<LabelReaderService> {
  return createVisionReaderService({ vision: createVisionBridge() });
}
