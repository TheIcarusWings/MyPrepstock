// SPDX-License-Identifier: GPL-3.0-only
// The ports the two e2e servers listen on (playwright.config.ts). CI keeps the defaults; parallel
// local runs set E2E_PORT / E2E_TESTFLAG_PORT so they don't collide.
function port(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0 || value > 65535) {
    throw new Error(`${name} must be a TCP port, got "${raw}"`);
  }
  return value;
}

/** The production build (`vite preview` of dist/). */
export const PROD_PORT = port('E2E_PORT', 4173);
/** The test-flag build (VITE_TEST_FLAGS=1: `?seed=`, `?fake=`, `?mode=`). */
export const FLAGS_PORT = port('E2E_TESTFLAG_PORT', 4174);

export const PROD_HOST = `localhost:${PROD_PORT}`;
export const FLAGS_HOST = `localhost:${FLAGS_PORT}`;
export const PROD = `http://${PROD_HOST}`;
export const FLAGS = `http://${FLAGS_HOST}`;
export const LOCAL_HOSTS = new Set([PROD_HOST, FLAGS_HOST]);
