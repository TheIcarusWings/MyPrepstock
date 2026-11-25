// SPDX-License-Identifier: GPL-3.0-only
// The iOS tip jar on StoreKit through cordova-plugin-purchase (docs/architecture.md 10.7). This
// module is loaded with a dynamic import, and only on iOS native (services/purchases/index.ts); the
// plugin is listed only in `ios.includePlugins`, so Android and the PWA never carry it.
//
// The plugin's JavaScript (`CdvPurchase`) is injected by Capacitor's Cordova bridge on iOS, as a
// global, the way every Cordova plugin is; nothing of it is bundled into the web app. The few
// members used here are typed structurally below, which also lets the tests drive this adapter
// with a fake store.
//
// Rules (10.7): three consumables; prices only from StoreKit (`pricing.price`, already formatted
// for the storefront); an approved transaction is finished at once and the user is thanked; no
// receipt validation server, no restore, no stored state, nothing unlocked.
import {
  TIP_IDS,
  TIP_STORE_IDS,
  type LoadProductsResult,
  type PurchaseOutcome,
  type PurchasesService,
  type TipId,
  type TipProduct,
} from './types';

// ---- The part of the CdvPurchase API this adapter uses (cordova-plugin-purchase 13.x). ----

export interface CdvError {
  isError: true;
  code: number;
  message: string;
}
export interface CdvTransaction {
  transactionId: string;
  products: { id: string }[];
  finish(): Promise<void>;
}
export interface CdvOffer {
  order(): Promise<CdvError | undefined>;
}
export interface CdvProduct {
  id: string;
  canPurchase: boolean;
  pricing?: { price: string };
  getOffer(): CdvOffer | undefined;
}
type Cb<T> = (value: T) => void;
export interface CdvWhen {
  approved(cb: Cb<CdvTransaction>): CdvWhen;
  pending(cb: Cb<CdvTransaction>): CdvWhen;
  finished(cb: Cb<CdvTransaction>): CdvWhen;
}
export interface CdvStore {
  verbosity: number | boolean;
  register(products: { id: string; type: string; platform: string }[]): void;
  initialize(platforms: string[]): Promise<CdvError[]>;
  update(): Promise<void>;
  get(id: string, platform?: string): CdvProduct | undefined;
  when(): CdvWhen;
}
export interface CdvPurchaseLike {
  store: CdvStore;
  ProductType: { CONSUMABLE: string };
  Platform: { APPLE_APPSTORE: string };
  ErrorCode: { PAYMENT_CANCELLED: number };
  LogLevel: { WARNING: number };
}

export interface IosPurchasesOptions {
  /** How long to wait for StoreKit before saying it cannot be reached (O5). */
  loadTimeoutMs?: number;
  /**
   * After the payment sheet closes with "purchased" or "deferred", how long to wait for the
   * transaction to be reported before treating it as waiting for approval.
   */
  settleTimeoutMs?: number;
}

const TIMED_OUT = Symbol('timeout');

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | typeof TIMED_OUT> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(TIMED_OUT), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}

const tipOf = (storeId: string): TipId | undefined =>
  TIP_IDS.find((id) => TIP_STORE_IDS[id] === storeId);

export function createIosPurchases(
  cdv: CdvPurchaseLike,
  options: IosPurchasesOptions = {},
): PurchasesService {
  const loadTimeout = options.loadTimeoutMs ?? 15_000;
  const settleTimeout = options.settleTimeoutMs ?? 30_000;
  const { store } = cdv;
  const platform = cdv.Platform.APPLE_APPSTORE;

  /** One waiter per product while its purchase is in flight. */
  const waiters = new Map<string, { resolve: Cb<PurchaseOutcome>; before: ReadonlySet<string> }>();
  /** Every transaction reported so far. One known before an order never settles that order. */
  const known = new Set<string>();
  let initialized: Promise<unknown> | null = null;
  let firstLoad = true;

  const settle = (tx: CdvTransaction, outcome: PurchaseOutcome | null) => {
    if (outcome) {
      for (const { id } of tx.products) {
        const waiter = waiters.get(id);
        if (waiter && !waiter.before.has(tx.transactionId)) {
          waiters.delete(id);
          waiter.resolve(outcome);
        }
      }
    }
    known.add(tx.transactionId);
  };

  const initialize = () => {
    initialized ??= (async () => {
      store.verbosity = cdv.LogLevel.WARNING;
      store.register(
        TIP_IDS.map((id) => ({
          id: TIP_STORE_IDS[id],
          type: cdv.ProductType.CONSUMABLE,
          platform,
        })),
      );
      store
        .when()
        // Rule 4: finish (acknowledge) every approved tip at once, including one approved while
        // the app was closed (Ask to Buy) or left unfinished by an interrupted session.
        .approved((tx) => {
          settle(tx, null);
          void tx.finish().catch(() => undefined);
        })
        .finished((tx) => settle(tx, 'purchased'))
        .pending((tx) => settle(tx, 'pending'));
      // Setup errors are not fatal on their own: what matters is whether products have prices.
      await store.initialize([platform]);
    })();
    return initialized;
  };

  return {
    available: true,

    async loadProducts(): Promise<LoadProductsResult> {
      try {
        if ((await withTimeout(initialize(), loadTimeout)) === TIMED_OUT)
          return { ok: false, error: 'storeUnavailable' };
        // Opening the sheet again (for example back online) asks StoreKit again.
        if (!firstLoad && (await withTimeout(store.update(), loadTimeout)) === TIMED_OUT)
          return { ok: false, error: 'storeUnavailable' };
        firstLoad = false;
      } catch {
        return { ok: false, error: 'storeUnavailable' };
      }
      const products: TipProduct[] = [];
      for (const id of TIP_IDS) {
        const product = store.get(TIP_STORE_IDS[id], platform);
        const price = product?.pricing?.price;
        if (product?.canPurchase && price)
          products.push({ id, storeId: TIP_STORE_IDS[id], localizedPrice: price });
      }
      // E17 / O5: no product with a price means the App Store cannot be reached (or has none).
      if (products.length === 0) return { ok: false, error: 'storeUnavailable' };
      return { ok: true, products };
    },

    async purchase(id): Promise<PurchaseOutcome> {
      const storeId = TIP_STORE_IDS[id];
      if (tipOf(storeId) === undefined || waiters.has(storeId)) return 'failed';
      const offer = store.get(storeId, platform)?.getOffer();
      if (!offer) return 'failed';
      const before = new Set(known);
      const settled = new Promise<PurchaseOutcome>((resolve) =>
        waiters.set(storeId, { resolve, before }),
      );
      let error: CdvError | undefined;
      try {
        error = await offer.order();
      } catch {
        waiters.delete(storeId);
        return 'failed';
      }
      if (error) {
        waiters.delete(storeId);
        return error.code === cdv.ErrorCode.PAYMENT_CANCELLED ? 'cancelled' : 'failed';
      }
      // The sheet closed with "purchased" or "deferred": the transaction says which.
      const outcome = await withTimeout(settled, settleTimeout);
      waiters.delete(storeId);
      return outcome === TIMED_OUT ? 'pending' : outcome;
    },
  };
}

interface CdvWindow {
  CdvPurchase?: CdvPurchaseLike;
}

/** The plugin's global, once Cordova has loaded it (`deviceready`). Null when it never appears. */
function waitForCdv(timeoutMs: number): Promise<CdvPurchaseLike | null> {
  const w = window as unknown as CdvWindow;
  if (w.CdvPurchase) return Promise.resolve(w.CdvPurchase);
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      document.removeEventListener('deviceready', done);
      resolve(w.CdvPurchase ?? null);
    };
    const timer = setTimeout(done, timeoutMs);
    document.addEventListener('deviceready', done);
  });
}

/** The service on a real iPhone; StoreKit unavailable when the plugin is missing. */
export async function createNativeIosPurchases(): Promise<PurchasesService> {
  const cdv = await waitForCdv(3_000);
  if (!cdv)
    return {
      available: true,
      loadProducts: () => Promise.resolve({ ok: false, error: 'storeUnavailable' }),
      purchase: () => Promise.resolve('failed'),
    };
  return createIosPurchases(cdv);
}
