// SPDX-License-Identifier: GPL-3.0-only
// The answers of the `?fake=off` transport (test-flag builds only; runtime.ts imports this module
// dynamically behind the flag): every barcode is "not found" except the label-check fixtures of
// docs/design/label-check.md §14 and tests/fixtures/off/README.md:
//   5601045399991  a water pack listed as "6 x 1,5 l" (9 L): rule R3;
//   5601312178866  "Tostas de trigo", Continente: no size and no nutrition (the owner's report);
//   5601312109990  not on Open Food Facts (the owner's report): left "not found";
//   5601045399984  the water pack again, named in the request's language (`lc`): the store
//                  screenshots (tests/fixtures/store/names.json).
// No request leaves the device.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import multipack from '../../../tests/fixtures/off/found-water-multipack.json';
import tostas from '../../../tests/fixtures/off/found-tostas-continente.json';
import { STORE_NAMES, STORE_WATER_PACK } from '../../../tests/fixtures/store/store-household';
import { LANGUAGE_CODES } from '../../domain/languages';
import { lcFor } from './config';
import { createFakeHttp, type FakeHttp } from './off.fake';

export const FIXTURE_BARCODES = {
  waterPack: '5601045399991',
  tostas: '5601312178866',
  notOnOff: '5601312109990',
  storeWaterPack: STORE_WATER_PACK,
} as const;

export function createFixtureHttp(): FakeHttp {
  const http = createFakeHttp();
  http.replies.set(FIXTURE_BARCODES.waterPack, { status: 200, body: multipack });
  http.replies.set(FIXTURE_BARCODES.tostas, { status: 200, body: tostas });
  const get = http.get.bind(http);
  http.get = (url, headers, timeoutMs) => {
    if (url.includes(`/product/${STORE_WATER_PACK}.json`)) {
      const lc = new URL(url).searchParams.get('lc');
      const text = STORE_NAMES[LANGUAGE_CODES.find((code) => lcFor(code) === lc) ?? 'en'];
      http.replies.set(STORE_WATER_PACK, {
        status: 200,
        body: {
          ...multipack,
          code: STORE_WATER_PACK,
          product: {
            ...multipack.product,
            code: STORE_WATER_PACK,
            product_name: text.scannedName,
            quantity: text.scannedQuantity,
          },
        },
      });
    }
    return get(url, headers, timeoutMs);
  };
  return http;
}
