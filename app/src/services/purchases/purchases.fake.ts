// SPDX-License-Identifier: GPL-3.0-only
// Deterministic in-memory PurchasesService for tests, screenshots and `?fake=purchases` (or a faked
// iOS platform) (docs/architecture.md 3.2 rule 4, 17). It plays the StoreKit lifecycle of a
// consumable: an approved transaction is finished before `purchase` resolves, and every call is
// recorded so tests can assert it. The prices below exist only in this fake: the real app shows
// what StoreKit returns.
import {
  TIP_IDS,
  TIP_STORE_IDS,
  type LoadProductsResult,
  type PurchaseOutcome,
  type PurchasesService,
  type TipId,
} from './types';

export const FAKE_PRICES: Readonly<Record<TipId, string>> = {
  small: '€0.99',
  medium: '€2.99',
  large: '€5.99',
};

export interface FakePurchasesOptions {
  /** Default true (an iOS target). */
  available?: boolean;
  /** `unavailable`: products cannot load (O5). Default `ok`. */
  load?: 'ok' | 'unavailable';
  /** Tiers StoreKit returns; default all three. */
  tiers?: readonly TipId[];
  prices?: Partial<Record<TipId, string>>;
  /** What the purchase sheet answers. Default `purchased`. */
  outcome?: PurchaseOutcome;
  /** Milliseconds before products load (to see the loading state). Default 0. */
  loadDelayMs?: number;
}

export interface FakePurchases extends PurchasesService {
  readonly calls: {
    loads: number;
    /** Every `purchase(id)` call. */
    purchases: TipId[];
    /** Transactions finished (acknowledged) after approval. */
    finished: TipId[];
  };
  setLoad(load: 'ok' | 'unavailable'): void;
  setOutcome(outcome: PurchaseOutcome): void;
}

export function createFakePurchases(options: FakePurchasesOptions = {}): FakePurchases {
  let load = options.load ?? 'ok';
  let outcome: PurchaseOutcome = options.outcome ?? 'purchased';
  const tiers = options.tiers ?? TIP_IDS;
  const prices = { ...FAKE_PRICES, ...options.prices };
  const calls: FakePurchases['calls'] = { loads: 0, purchases: [], finished: [] };
  const delay = options.loadDelayMs ?? 0;

  return {
    available: options.available ?? true,
    calls,
    setLoad(next) {
      load = next;
    },
    setOutcome(next) {
      outcome = next;
    },
    async loadProducts(): Promise<LoadProductsResult> {
      calls.loads += 1;
      if (delay > 0) await new Promise((r) => setTimeout(r, delay));
      if (load === 'unavailable') return { ok: false, error: 'storeUnavailable' };
      return {
        ok: true,
        products: tiers.map((id) => ({
          id,
          storeId: TIP_STORE_IDS[id],
          localizedPrice: prices[id],
        })),
      };
    },
    async purchase(id) {
      calls.purchases.push(id);
      if (load === 'unavailable' || !tiers.includes(id)) return 'failed';
      // Approved → finished at once (rule 4) → the caller thanks the user.
      if (outcome === 'purchased') calls.finished.push(id);
      return outcome;
    },
  };
}
