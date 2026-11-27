// SPDX-License-Identifier: GPL-3.0-only
// The answers of the `?fake=off` transport (test-flag builds only; runtime.ts imports this module
// dynamically behind the flag): every barcode is "not found" except the label-check fixtures of
// docs/design/label-check.md §14 and tests/fixtures/off/README.md:
//   5601045399991  a water pack listed as "6 x 1,5 l" (9 L): rule R3;
//   5601312178866  "Tostas de trigo", Continente: no size and no nutrition (the owner's report);
//   5601312109990  not on Open Food Facts (the owner's report): left "not found".
// No request leaves the device.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import multipack from '../../../tests/fixtures/off/found-water-multipack.json';
import tostas from '../../../tests/fixtures/off/found-tostas-continente.json';
import { createFakeHttp, type FakeHttp } from './off.fake';

export const FIXTURE_BARCODES = {
  waterPack: '5601045399991',
  tostas: '5601312178866',
  notOnOff: '5601312109990',
} as const;

export function createFixtureHttp(): FakeHttp {
  const http = createFakeHttp();
  http.replies.set(FIXTURE_BARCODES.waterPack, { status: 200, body: multipack });
  http.replies.set(FIXTURE_BARCODES.tostas, { status: 200, body: tostas });
  return http;
}
