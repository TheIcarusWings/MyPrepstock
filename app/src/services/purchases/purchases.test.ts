// SPDX-License-Identifier: GPL-3.0-only
// PurchasesService (docs/architecture.md 10.7): the composition root's choice per platform, and the
// iOS adapter driven by a fake CdvPurchase store (the StoreKit side cannot run here): exact product
// ids registered as consumables, prices read from the store, finish on approval, cancel, failure,
// Ask to Buy, and the App Store unreachable (O5).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { NATIVE_CAPABILITIES } from '../platform/platform.native';
import { WEB_CAPABILITIES } from '../platform/platform.web';
import { createPurchasesService } from './index';
import { NO_PURCHASES } from './purchases.none';
import {
  createIosPurchases,
  type CdvError,
  type CdvProduct,
  type CdvPurchaseLike,
  type CdvTransaction,
} from './purchases.ios';
import { TIP_STORE_IDS } from './types';

describe('product ids (§10.7 rule 2)', () => {
  it('are exactly the three App Store consumables', () => {
    expect(TIP_STORE_IDS).toEqual({
      small: 'com.myprepstock.app.tip.small',
      medium: 'com.myprepstock.app.tip.medium',
      large: 'com.myprepstock.app.tip.large',
    });
  });
});

describe('Tips.storekit (local Xcode testing)', () => {
  it('declares the same three consumables', () => {
    const file = JSON.parse(
      readFileSync(join(process.cwd(), 'ios/App/App/Tips.storekit'), 'utf-8'),
    ) as { products: { productID: string; type: string; localizations: { locale: string }[] }[] };
    expect(file.products.map((p) => p.productID)).toEqual(Object.values(TIP_STORE_IDS));
    for (const product of file.products) {
      expect(product.type).toBe('Consumable');
      expect(product.localizations.map((l) => l.locale)).toEqual(['en_US', 'pt_PT']);
    }
  });
});

describe('createPurchasesService', () => {
  it('Android and the PWA get no purchases at all', async () => {
    expect(createPurchasesService({ platform: 'web', capabilities: WEB_CAPABILITIES })).toBe(
      NO_PURCHASES,
    );
    expect(
      createPurchasesService({ platform: 'android', capabilities: NATIVE_CAPABILITIES.android }),
    ).toBe(NO_PURCHASES);
    expect(NO_PURCHASES.available).toBe(false);
    expect(await NO_PURCHASES.loadProducts()).toEqual({ ok: false, error: 'storeUnavailable' });
  });

  it('iOS is available; a faked iOS platform uses the fake store', async () => {
    const ios = { platform: 'ios' as const, capabilities: NATIVE_CAPABILITIES.ios };
    expect(createPurchasesService(ios).available).toBe(true);
    const faked = createPurchasesService(ios, new Set(['platform']));
    const loaded = await faked.loadProducts();
    expect(loaded.ok && loaded.products.map((p) => p.storeId)).toEqual([
      'com.myprepstock.app.tip.small',
      'com.myprepstock.app.tip.medium',
      'com.myprepstock.app.tip.large',
    ]);
  });

  it('iOS without the plugin (not on a device) reports the store unavailable', async () => {
    vi.useFakeTimers();
    try {
      const service = createPurchasesService({
        platform: 'ios',
        capabilities: NATIVE_CAPABILITIES.ios,
      });
      const result = service.loadProducts();
      await vi.advanceTimersByTimeAsync(5_000);
      expect(await result).toEqual({ ok: false, error: 'storeUnavailable' });
    } finally {
      vi.useRealTimers();
    }
  });
});

/** A minimal stand-in for the plugin's store, with StoreKit's answers set by each test. */
function fakeCdv(
  options: {
    prices?: Partial<Record<string, string>>;
    initialize?: () => Promise<CdvError[]>;
  } = {},
) {
  const handlers = {
    approved: [] as ((tx: CdvTransaction) => void)[],
    pending: [] as ((tx: CdvTransaction) => void)[],
    finished: [] as ((tx: CdvTransaction) => void)[],
  };
  const registered: { id: string; type: string; platform: string }[] = [];
  const finished: string[] = [];
  let nextTx = 1;
  /** What the payment sheet does on the next order. */
  let answer: 'purchased' | 'deferred' | 'cancelled' | 'failed' = 'purchased';
  const prices = {
    'com.myprepstock.app.tip.small': '0,99 €',
    'com.myprepstock.app.tip.medium': '2,99 €',
    'com.myprepstock.app.tip.large': '5,99 €',
    ...options.prices,
  };
  const emit = (kind: keyof typeof handlers, tx: CdvTransaction) => {
    for (const cb of handlers[kind]) cb(tx);
  };
  const transaction = (productId: string, transactionId = `tx${nextTx++}`): CdvTransaction => {
    const tx: CdvTransaction = {
      transactionId,
      products: [{ id: productId }],
      finish: async () => {
        finished.push(productId);
        emit('finished', tx);
      },
    };
    return tx;
  };
  const product = (id: string): CdvProduct | undefined => {
    const price = prices[id as keyof typeof prices];
    if (!registered.some((p) => p.id === id) || !price) return undefined;
    return {
      id,
      canPurchase: true,
      pricing: { price },
      getOffer: () => ({
        order: async () => {
          if (answer === 'cancelled')
            return { isError: true, code: 6777006, message: 'The user cancelled the order.' };
          if (answer === 'failed') return { isError: true, code: 6777003, message: 'failed' };
          const tx = transaction(id);
          // StoreKit reports the transaction after the payment sheet closes.
          setTimeout(() => emit(answer === 'deferred' ? 'pending' : 'approved', tx), 0);
          return undefined;
        },
      }),
    };
  };
  const cdv: CdvPurchaseLike = {
    store: {
      verbosity: 0,
      register: (products) => registered.push(...products),
      initialize: options.initialize ?? (async () => []),
      update: async () => undefined,
      get: (id) => product(id),
      when() {
        const when = {
          approved: (cb: (tx: CdvTransaction) => void) => (handlers.approved.push(cb), when),
          pending: (cb: (tx: CdvTransaction) => void) => (handlers.pending.push(cb), when),
          finished: (cb: (tx: CdvTransaction) => void) => (handlers.finished.push(cb), when),
        };
        return when;
      },
    },
    ProductType: { CONSUMABLE: 'consumable' },
    Platform: { APPLE_APPSTORE: 'ios-appstore' },
    ErrorCode: { PAYMENT_CANCELLED: 6777006 },
    LogLevel: { WARNING: 2 },
  };
  return {
    cdv,
    registered,
    finished,
    emit,
    transaction,
    answer: (next: typeof answer) => {
      answer = next;
    },
  };
}

describe('iOS adapter (cordova-plugin-purchase)', () => {
  it('registers the three consumables and reads the prices StoreKit formats', async () => {
    const store = fakeCdv();
    const service = createIosPurchases(store.cdv);
    expect(await service.loadProducts()).toEqual({
      ok: true,
      products: [
        { id: 'small', storeId: 'com.myprepstock.app.tip.small', localizedPrice: '0,99 €' },
        { id: 'medium', storeId: 'com.myprepstock.app.tip.medium', localizedPrice: '2,99 €' },
        { id: 'large', storeId: 'com.myprepstock.app.tip.large', localizedPrice: '5,99 €' },
      ],
    });
    expect(store.registered).toEqual([
      { id: 'com.myprepstock.app.tip.small', type: 'consumable', platform: 'ios-appstore' },
      { id: 'com.myprepstock.app.tip.medium', type: 'consumable', platform: 'ios-appstore' },
      { id: 'com.myprepstock.app.tip.large', type: 'consumable', platform: 'ios-appstore' },
    ]);
    // Opening the sheet again does not register twice.
    await service.loadProducts();
    expect(store.registered).toHaveLength(3);
  });

  it('buy: the approved transaction is finished, then "purchased"', async () => {
    const store = fakeCdv();
    const service = createIosPurchases(store.cdv);
    await service.loadProducts();
    expect(await service.purchase('medium')).toBe('purchased');
    expect(store.finished).toEqual(['com.myprepstock.app.tip.medium']);
  });

  it('cancel and failure', async () => {
    const store = fakeCdv();
    const service = createIosPurchases(store.cdv);
    await service.loadProducts();
    store.answer('cancelled');
    expect(await service.purchase('small')).toBe('cancelled');
    store.answer('failed');
    expect(await service.purchase('small')).toBe('failed');
    expect(store.finished).toEqual([]);
  });

  it('Ask to Buy: "pending"; approval later is finished without any purchase in flight', async () => {
    const store = fakeCdv();
    const service = createIosPurchases(store.cdv);
    await service.loadProducts();
    store.answer('deferred');
    expect(await service.purchase('large')).toBe('pending');
    store.emit('approved', store.transaction('com.myprepstock.app.tip.large'));
    await Promise.resolve();
    expect(store.finished).toEqual(['com.myprepstock.app.tip.large']);
  });

  it('an old transaction reported during an order does not count as the new purchase', async () => {
    const store = fakeCdv();
    const service = createIosPurchases(store.cdv, { settleTimeoutMs: 50 });
    await service.loadProducts();
    const old = store.transaction('com.myprepstock.app.tip.small', 'old');
    store.emit('approved', old);
    await Promise.resolve();
    store.answer('deferred');
    const result = service.purchase('small');
    store.emit('finished', old);
    expect(await result).toBe('pending');
  });

  it('O5: the store never answers, or has no products → storeUnavailable', async () => {
    const hanging = fakeCdv({ initialize: () => new Promise(() => undefined) });
    expect(await createIosPurchases(hanging.cdv, { loadTimeoutMs: 20 }).loadProducts()).toEqual({
      ok: false,
      error: 'storeUnavailable',
    });

    const empty = fakeCdv({
      prices: {
        'com.myprepstock.app.tip.small': '',
        'com.myprepstock.app.tip.medium': '',
        'com.myprepstock.app.tip.large': '',
      },
    });
    expect(await createIosPurchases(empty.cdv).loadProducts()).toEqual({
      ok: false,
      error: 'storeUnavailable',
    });
  });

  it('a purchase of a product the store does not have fails', async () => {
    const store = fakeCdv({ prices: { 'com.myprepstock.app.tip.large': '' } });
    const service = createIosPurchases(store.cdv);
    const loaded = await service.loadProducts();
    expect(loaded.ok && loaded.products.map((p) => p.id)).toEqual(['small', 'medium']);
    expect(await service.purchase('large')).toBe('failed');
  });
});
