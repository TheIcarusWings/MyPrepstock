// SPDX-License-Identifier: GPL-3.0-only
// Transports: what fetch and CapacitorHttp receive (docs/architecture.md 10.2 rule 1).
import type { HttpOptions } from '@capacitor/core';
import { describe, expect, it } from 'vitest';
import tuna from '../../../tests/fixtures/off/found-tuna-pt.json';
import { buildRequest, offEndpoint, PRODUCTION_BASE } from './config';
import { createNativeHttp } from './http.native';
import { createWebHttp } from './http.web';

const URL_ =
  'https://world.openfoodfacts.org/api/v3.6/product/5601029004014.json?fields=code&lc=en';

describe('web transport', () => {
  it('sends no cookies, no referrer, no custom User-Agent', async () => {
    let seen: RequestInit | undefined;
    const http = createWebHttp(async (_url, init) => {
      seen = init;
      return new Response(JSON.stringify(tuna), { status: 200 });
    });
    const r = await http.get(URL_, { Accept: 'application/json' }, 10_000);
    expect(r).toEqual({ status: 200, body: tuna });
    expect(seen).toMatchObject({
      method: 'GET',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
  });

  it('a failed fetch is a network error; a non-JSON body is null', async () => {
    const failing = createWebHttp(async () => {
      throw new TypeError('Failed to fetch');
    });
    expect(await failing.get(URL_, {}, 10_000)).toEqual({ networkError: true });
    const html = createWebHttp(async () => new Response('<html>', { status: 503 }));
    expect(await html.get(URL_, {}, 10_000)).toEqual({ status: 503, body: null });
  });

  it('times out', async () => {
    const hanging = createWebHttp(
      (_url, init) =>
        new Promise((_resolve, reject) =>
          init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))),
        ),
    );
    expect(await hanging.get(URL_, {}, 5)).toEqual({ networkError: true, timedOut: true });
  });
});

describe('native transport', () => {
  it('passes the User-Agent through CapacitorHttp.get', async () => {
    let seen: HttpOptions | undefined;
    const http = createNativeHttp(async () => async (opts) => {
      seen = opts;
      return { status: 200, data: JSON.stringify(tuna), headers: {}, url: opts.url };
    });
    const { url, headers } = buildRequest(
      { base: PRODUCTION_BASE, authorization: null },
      'ios',
      '1.0.0',
      '5601029004014',
      'en',
    );
    expect(await http.get(url, headers, 10_000)).toEqual({ status: 200, body: tuna });
    expect(seen?.headers?.['User-Agent']).toBe('MyPrepstock/1.0.0 (hello@myprepstock.com)');
    expect(seen).toMatchObject({ url, connectTimeout: 10_000, readTimeout: 10_000 });
  });

  it('a bridge failure is a network error', async () => {
    const http = createNativeHttp(async () => async () => {
      throw new Error('The request timed out.');
    });
    expect(await http.get(URL_, {}, 10_000)).toEqual({ networkError: true, timedOut: true });
  });
});

describe('endpoint', () => {
  it('development and tests use staging with its public basic auth', () => {
    const ep = offEndpoint();
    expect(ep.base).toBe('https://world.openfoodfacts.net');
    expect(ep.authorization).toBe(`Basic ${btoa('off:off')}`);
  });

  it('never builds a URL for something that is not a barcode', () => {
    expect(() =>
      buildRequest({ base: PRODUCTION_BASE, authorization: null }, 'web', '1', '1/../x', 'en'),
    ).toThrow();
  });
});
