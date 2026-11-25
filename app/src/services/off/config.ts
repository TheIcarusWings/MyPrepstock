// SPDX-License-Identifier: GPL-3.0-only
// Endpoint and request building for Open Food Facts (docs/architecture.md 10.2 rule 1).
// The staging host only exists inside the `import.meta.env.DEV` branch, which Vite replaces with
// `false` in a production build so the minifier drops it; `config.build.test.ts` proves it.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import type { Barcode, Language } from '../../domain/types';
import type { Platform } from '../platform/types';

export const PRODUCTION_BASE = 'https://world.openfoodfacts.org';
export const CONTACT_EMAIL = 'hello@myprepstock.com';
export const APP_NAME = 'MyPrepstock';
export const API_VERSION = 'v3.6';
export const REQUEST_TIMEOUT_MS = 10_000;

/**
 * Fields requested. v3.5 replaced the old `nutriments` object with `nutrition` (product schema
 * 1003); v3.6 no longer fills `nutriments`, so the kcal come from `nutrition.aggregated_set`.
 * See tests/fixtures/off/README.md.
 */
export const FIELDS = [
  'code',
  'product_name',
  'brands',
  'quantity',
  'product_quantity',
  'product_quantity_unit',
  'nutrition',
  'categories_tags',
  'lang',
].join(',');

export interface OffEndpoint {
  base: string;
  /** `Authorization` header value; only ever set for the staging server in development. */
  authorization: string | null;
}

/**
 * Production builds always use world.openfoodfacts.org. Development (`vite serve`) and Vitest use
 * `VITE_OFF_BASE` when set, else the staging server with its public `off:off` basic auth.
 */
export function offEndpoint(): OffEndpoint {
  if (import.meta.env.DEV) {
    const base = import.meta.env['VITE_OFF_BASE'] || 'https://world.openfoodfacts.net';
    const staging = /\.openfoodfacts\.net$/.test(new URL(base).host);
    return {
      base: base.replace(/\/$/, ''),
      authorization: staging ? `Basic ${btoa('off:off')}` : null,
    };
  }
  return { base: PRODUCTION_BASE, authorization: null };
}

export function userAgent(appVersion: string): string {
  return `${APP_NAME}/${appVersion} (${CONTACT_EMAIL})`;
}

/** `lc` is the only language hint sent: the app language's ISO 639-1 code (`pt`, `en`, `de`, `zh`). */
export function lcFor(language: Language): string {
  return language.split('-')[0] ?? 'en';
}

/**
 * The full request: URL and headers. Nothing else is ever sent: the barcode (digits only, already
 * normalised), the documented parameters, and on the PWA `app_name` / `app_version` because a
 * browser cannot set a User-Agent.
 */
export function buildRequest(
  endpoint: OffEndpoint,
  platform: Platform,
  appVersion: string,
  barcode: Barcode,
  language: Language,
): { url: string; headers: Record<string, string> } {
  if (!/^\d{8,14}$/.test(barcode)) throw new Error(`not a barcode: ${barcode}`);
  const params = new URLSearchParams({ fields: FIELDS, lc: lcFor(language) });
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (platform === 'web') {
    params.set('app_name', APP_NAME);
    params.set('app_version', appVersion);
  } else {
    headers['User-Agent'] = userAgent(appVersion);
  }
  if (endpoint.authorization) headers['Authorization'] = endpoint.authorization;
  const url = `${endpoint.base}/api/${API_VERSION}/product/${barcode}.json?${params.toString()}`;
  return { url, headers };
}
