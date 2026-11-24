// SPDX-License-Identifier: GPL-3.0-only
// @vitest-environment node
// The engine reads the retail symbologies from images (docs/architecture.md 19 T14): barcodes are
// drawn with bwip-js (dev dependency), decoded by the same barcode-detector ponyfill and .wasm the
// app ships, and mapped to what the app stores by normaliseDetected.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import bwipjs from 'bwip-js/node';
import { BarcodeDetector, prepareZXingModule } from 'barcode-detector/ponyfill';
import { beforeAll, describe, expect, it } from 'vitest';
import { isAcceptableScan } from '../../domain/barcode';
import { normaliseDetected } from './accept';
import { SCAN_FORMATS } from './types';

const require = createRequire(import.meta.url);

let detector: BarcodeDetector;

beforeAll(async () => {
  // Node has no DOMRectReadOnly; the ponyfill only uses it to build the bounding box.
  globalThis.DOMRectReadOnly ??= class {
    constructor(
      public x = 0,
      public y = 0,
      public width = 0,
      public height = 0,
    ) {}
  } as unknown as typeof DOMRectReadOnly;
  // The same file Vite bundles; read from disk here instead of fetched.
  const wasmBinary = readFileSync(require.resolve('zxing-wasm/reader/zxing_reader.wasm'));
  await prepareZXingModule({
    overrides: { wasmBinary: new Uint8Array(wasmBinary).buffer },
    fireImmediately: true,
  });
  detector = new BarcodeDetector({ formats: [...SCAN_FORMATS] });
});

async function image(bcid: string, text: string): Promise<Blob> {
  const png = await bwipjs.toBuffer({
    bcid,
    text,
    scale: 3,
    height: 15,
    includetext: false,
    paddingwidth: 12,
    paddingheight: 12,
    backgroundcolor: 'FFFFFF',
  });
  return new Blob([new Uint8Array(png)], { type: 'image/png' });
}

async function decode(bcid: string, text: string) {
  const found = await detector.detect(await image(bcid, text));
  expect(found).toHaveLength(1);
  const [first] = found;
  return normaliseDetected(first!.rawValue, first!.format);
}

describe('zxing-wasm decodes test images', { timeout: 30_000 }, () => {
  it('EAN-13 (Portuguese prefix 560)', async () => {
    expect(await decode('ean13', '5600000000106')).toEqual({
      barcode: '5600000000106',
      format: 'ean_13',
    });
  });

  it('EAN-13 (4006381333931)', async () => {
    expect(await decode('ean13', '4006381333931')).toEqual({
      barcode: '4006381333931',
      format: 'ean_13',
    });
  });

  it('EAN-8', async () => {
    expect(await decode('ean8', '96385074')).toEqual({ barcode: '96385074', format: 'ean_8' });
  });

  it('UPC-A, kept as the 12 printed digits', async () => {
    expect(await decode('upca', '036000291452')).toEqual({
      barcode: '036000291452',
      format: 'upc_a',
    });
  });

  it('UPC-E, expanded to its UPC-A digits', async () => {
    const result = await decode('upce', '01234565');
    expect(result).toEqual({ barcode: '012345000065', format: 'upc_e' });
    expect(isAcceptableScan(result!.barcode)).toBe(true);
  });

  it('ignores a QR code (not a retail format)', async () => {
    const found = await detector.detect(await image('qrcode', 'https://example.org'));
    expect(found).toEqual([]);
  });
});
