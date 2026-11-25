// SPDX-License-Identifier: GPL-3.0-only
// ScannerService contract: docs/architecture.md section 10.1 (ADR-0003). One implementation for
// iOS, Android and the PWA: barcode-detector/ponyfill (zxing-wasm) on getUserMedia frames.
import type { Barcode } from '../../domain/types';

export type CameraPermission = 'granted' | 'denied' | 'prompt' | 'unavailable';
export type ScannerError = 'permissionDenied' | 'noCamera' | 'cameraInUse' | 'engineFailed';

/** The only symbologies the app reads (section 10.1 rule 1). */
export const SCAN_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'] as const;
export type ScanFormat = (typeof SCAN_FORMATS)[number];

export interface ScanSession {
  /** Emits each newly decoded barcode once (debounced, see rule 6). */
  onDetect(cb: (barcode: Barcode, format: string) => void): () => void;
  /** True when the active track supports the torch constraint. */
  readonly torchAvailable: boolean;
  setTorch(on: boolean): Promise<boolean>;
  /** Keep the stream, stop decoding (a sheet is open). */
  pause(): void;
  resume(): void;
  /** Stop tracks and release the camera. */
  stop(): void;
}

export type StartResult = { ok: true; session: ScanSession } | { ok: false; error: ScannerError };

export interface ScannerService {
  checkPermission(): Promise<CameraPermission>;
  /** Loads the wasm engine without opening the camera. Safe to call repeatedly. */
  preload(): Promise<void>;
  start(video: HTMLVideoElement): Promise<StartResult>;
}
