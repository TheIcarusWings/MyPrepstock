// SPDX-License-Identifier: GPL-3.0-only
// LabelReaderService contract (ADR-0009; docs/design/label-check.md §4): reads the energy and the
// net quantity of a label photo on the device. The same shape on every platform:
//   - iPhone: Apple Vision through the app's own plugin (ios/App/App/LabelReaderPlugin.swift),
//     nothing ever downloaded; a language Vision lacks on this iOS ends as "could not read";
//   - Android and the PWA: tesseract.js in a Web Worker, its files downloaded once from our own
//     origin (the size shown first) and kept for offline use.
// One engine at a time, terminated after each reading; a reading that takes more than 15 s ends
// as "could not read". The photo is never stored or sent: callers drop it after reading.
import type { LabelScript, OcrLang } from '../../domain/labelLanguages';
import type { OcrBox, OcrPage } from '../../domain/labelRead';
import type { CameraPermission, ScannerError } from '../scanner/types';

export type { LabelScript, OcrLang };

export type CoreVariant = 'relaxedsimd' | 'simd' | 'plain';

export interface OcrFile {
  /** Path under `ocr/`. */
  path: string;
  bytes: number;
  /** Size as served (gzip): what the download screen shows. */
  gz: number;
  sha256: string;
  /** A `.gz` file unpacked (scripts/ocr-assets.ts): a host may send it with Content-Encoding. */
  raw?: { bytes: number; sha256: string };
}

/** The manifest of `virtual:mp-ocr-assets` (scripts/ocr-assets.ts). */
export interface OcrAssets {
  versions: { tesseract: string; core: string; model: string };
  worker: OcrFile;
  cores: Record<CoreVariant, [OcrFile, OcrFile]>;
  langs: Record<OcrLang, OcrFile>;
  langDir: string;
  engineDir: string;
}

/** What a reading in some languages still needs on this device. */
export interface PackStatus {
  /** True when nothing has to be downloaded (always on iPhone). */
  ready: boolean;
  /** Bytes still to download, as served (gzip); 0 when ready. */
  downloadBytes: number;
}

export type DownloadOutcome = 'done' | 'offline' | 'failed' | 'cancelled';

export interface DownloadProgress {
  /** Bytes received so far, scaled to the served size. */
  done: number;
  total: number;
}

export type ReadError =
  /** More than 15 s: "could not read", typing offered. */
  | 'timeout'
  /** The engine could not start or failed while reading. */
  | 'engineFailed'
  | 'cancelled'
  /** The language data is not on the device yet (download first). */
  | 'needsDownload'
  /** iPhone: Apple Vision on this iOS lacks a language of the label (nothing is downloaded instead). */
  | 'unsupported';

export type ReadOutcome = { ok: true; page: OcrPage; engine: 'vision' | 'wasm' } | { ok: false; error: ReadError };

/** A photo to read: the frame-guide crop of a camera still, or a picked image. */
export type ReaderImage = HTMLCanvasElement;

export interface LabelReaderService {
  /** `vision` on iPhone; `wasm` (tesseract.js) on Android and the web. */
  readonly engine: 'vision' | 'wasm';
  /** What a reading in `langs` still needs; resolves quickly (no download). */
  status(langs: readonly OcrLang[]): Promise<PackStatus>;
  /** Downloads what `langs` need, with progress. Files already on the device are kept. */
  download(
    langs: readonly OcrLang[],
    onProgress: (p: DownloadProgress) => void,
    signal?: AbortSignal,
  ): Promise<DownloadOutcome>;
  /** Reads one photo. Box coordinates in the result are in the photo's own pixels. */
  read(image: ReaderImage, langs: readonly OcrLang[], signal?: AbortSignal): Promise<ReadOutcome>;
  /** "Delete all data": removes the downloaded engine and language data; rejects if it cannot. */
  clearData(): Promise<void>;
}

/* ------------------------------------------------------------------ the capture camera */

export interface CameraSession {
  readonly torchAvailable: boolean;
  setTorch(on: boolean): Promise<boolean>;
  /**
   * The current frame under the guide (`guide` and `view` in the video element's CSS pixels), or
   * `null` when no frame is available yet.
   */
  capture(guide: OcrBox, view: { width: number; height: number }): HTMLCanvasElement | null;
  /** A still image the screen shows instead of the live video (the test-flag camera stub). */
  readonly previewUrl?: string;
  stop(): void;
}

export type CameraStart = { ok: true; session: CameraSession } | { ok: false; error: ScannerError };

/** The still camera of "Read from label" (labelCamera.ts). */
export interface LabelCamera {
  checkPermission(): Promise<CameraPermission>;
  start(video: HTMLVideoElement): Promise<CameraStart>;
  /** A picked image file as a canvas (the photo picker, and the desktop without a camera). */
  fromFile(file: Blob): Promise<HTMLCanvasElement | null>;
}
