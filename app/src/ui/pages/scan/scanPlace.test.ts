// SPDX-License-Identifier: GPL-3.0-only
// "Scan into <bag>" counts for the scan it opened only (scanPlace.ts; the end to end test is in
// tests/e2e/add-essentials.spec.ts).
import { afterEach, describe, expect, it } from 'vitest';
import { noteScanPath, scanPlaceIs, setScanPlace } from './scanPlace';

afterEach(() => setScanPlace(null));

describe('the place a scan goes into', () => {
  it('a scan path with a bag sets it; the same address later counts only while it is set', () => {
    noteScanPath('/tabs/scan?location=loc_go_bag');
    expect(scanPlaceIs('loc_go_bag')).toBe(true);
    expect(scanPlaceIs('loc_car')).toBe(false);
    setScanPlace(null);
    expect(scanPlaceIs('loc_go_bag')).toBe(false);
  });

  it('a plain scan path clears it; other paths leave it alone', () => {
    noteScanPath('/scan?location=loc_car');
    noteScanPath('/tabs/inventory?scope=bag:loc_car');
    expect(scanPlaceIs('loc_car')).toBe(true);
    noteScanPath('/scan');
    expect(scanPlaceIs('loc_car')).toBe(false);
  });

  it('no place in the address is never a place', () => {
    setScanPlace(null);
    expect(scanPlaceIs(null)).toBe(false);
  });
});
