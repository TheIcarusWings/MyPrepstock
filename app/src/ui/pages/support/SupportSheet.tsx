// SPDX-License-Identifier: GPL-3.0-only
// The Support sheet: the iOS tip jar (docs/architecture.md 10.7, 19 T21; artboard Support-Sheet).
// Three consumable tips with the prices StoreKit returns; a spinner in place of each price until
// they load; "The App Store cannot be reached right now" with the buttons disabled when they cannot
// (O5); "Waiting for approval" (Ask to Buy); E17 on a failed purchase; nothing on a cancel; and a
// thank-you once a tip is approved and finished.
//
// A tip unlocks nothing and stores nothing. The only memory is in this module, for this session:
// the sheet says "Thank you for your tip." if it is opened again before the app is closed.
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import {
  TIP_IDS,
  type PurchaseOutcome,
  type TipId,
  type TipProduct,
} from '../../../services/purchases/types';
import { useServices } from '../../hooks/useServices';
import './support.css';
import { useBackClose } from '../../hooks/useBackClose';

/** In memory only: forgotten when the app closes (§10.7 rule 4). */
let thankedThisSession = false;

/** Tests: forget the session's thank-you. */
export function resetSupportSession(): void {
  thankedThisSession = false;
}

type Products = 'loading' | 'unavailable' | readonly TipProduct[];
type Notice = 'failed' | 'pending' | null;

const TIER_KEYS = {
  small: { name: 'tier.small', detail: 'tier.smallDetail' },
  medium: { name: 'tier.medium', detail: 'tier.mediumDetail' },
  large: { name: 'tier.large', detail: 'tier.largeDetail' },
} as const;

function HeartGlyph({ size }: { size: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24">
      <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z" />
    </svg>
  );
}

export function SupportSheet({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('support');
  const { purchases } = useServices();
  useBackClose(true, onClose);
  const titleId = useId();
  const sheet = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(document.activeElement);
  const [products, setProducts] = useState<Products>('loading');
  const [busy, setBusy] = useState<TipId | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [thanks, setThanks] = useState(false);
  const [thankedBefore] = useState(thankedThisSession);

  useEffect(() => {
    let live = true;
    void purchases.loadProducts().then((result) => {
      if (live) setProducts(result.ok ? result.products : 'unavailable');
    });
    return () => {
      live = false;
    };
  }, [purchases]);

  useEffect(() => {
    sheet.current?.querySelector<HTMLElement>('button:not([disabled])')?.focus();
    const back = opener.current;
    return () => {
      if (back instanceof HTMLElement) back.focus();
    };
  }, []);

  useEffect(() => {
    if (thanks) sheet.current?.querySelector<HTMLElement>('[data-testid="support-done"]')?.focus();
  }, [thanks]);

  const buy = async (id: TipId) => {
    setBusy(id);
    setNotice(null);
    let outcome: PurchaseOutcome;
    try {
      outcome = await purchases.purchase(id);
    } catch {
      outcome = 'failed';
    }
    setBusy(null);
    if (outcome === 'purchased') {
      thankedThisSession = true;
      setThanks(true);
    } else if (outcome === 'pending' || outcome === 'failed') {
      setNotice(outcome);
    }
    // `cancelled` shows nothing (§10.7 rule 5).
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== 'Tab') return;
    const buttons = Array.from(
      sheet.current?.querySelectorAll<HTMLElement>('button:not([disabled])') ?? [],
    );
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    if (!first || !last) return;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const priceOf = (id: TipId) =>
    Array.isArray(products) ? products.find((p) => p.id === id) : undefined;

  const tierRow = (id: TipId) => {
    const keys = TIER_KEYS[id];
    const name = t(keys.name);
    const product = priceOf(id);
    const loading = products === 'loading';
    const disabled = !product || busy !== null;
    let label: string;
    if (product) label = t('buy', { tier: name, price: product.localizedPrice });
    else if (loading) label = t('loadingPrice', { tier: name });
    else label = t('tierUnavailable', { tier: name });
    return (
      <div key={id} className="mp-onb-row mp-onb-row--static" data-testid={`support-tier-${id}`}>
        <span className="mp-onb-g">
          <span className="mp-onb-t">{name}</span>
          <span className="mp-onb-d">{t(keys.detail)}</span>
        </span>
        <button
          type="button"
          className="mp-sup-tp"
          disabled={disabled}
          aria-label={label}
          aria-busy={loading || busy === id}
          data-testid={`support-buy-${id}`}
          onClick={() => void buy(id)}
        >
          <span data-testid={`support-price-${id}`}>
            {loading || busy === id ? (
              <span className="mp-sup-spin" aria-hidden="true" />
            ) : product ? (
              product.localizedPrice
            ) : products === 'unavailable' ? (
              '—'
            ) : (
              t('notAvailable')
            )}
          </span>
        </button>
      </div>
    );
  };

  return createPortal(
    <div className="mp-onb-sheetwrap" onKeyDown={onKeyDown}>
      <div className="mp-onb-dim" data-testid="support-dim" onClick={onClose} />
      <div
        ref={sheet}
        className="mp-onb-sheet mp-sup-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-testid="support-sheet"
      >
        <div className="mp-onb-grab" aria-hidden="true" />
        {thanks ? (
          <div className="mp-sup-thanks" data-testid="support-thanks">
            <span className="mp-sup-ic mp-sup-ic--big">
              <HeartGlyph size={30} />
            </span>
            <h2 id={titleId} className="mp-sup-title">
              {t('thanks.title')}
            </h2>
            <p className="mp-sup-intro">{t('thanks.body')}</p>
            <p className="mp-sup-honest">{t('honest')}</p>
            <button
              type="button"
              className="mp-onb-btn"
              data-testid="support-done"
              onClick={onClose}
            >
              <span>{t('done')}</span>
            </button>
          </div>
        ) : (
          <>
            <div className="mp-sup-head">
              <span className="mp-sup-ic">
                <HeartGlyph size={22} />
              </span>
              <h2 id={titleId} className="mp-sup-title">
                {t('title')}
              </h2>
            </div>
            <p className="mp-sup-intro">{t('intro')}</p>
            {thankedBefore && (
              <p className="mp-sup-note" data-testid="support-thanked">
                {t('thanks.note')}
              </p>
            )}
            {products === 'unavailable' && (
              <p className="mp-sup-alert" role="status" data-testid="support-unavailable">
                {t('unavailable')}
              </p>
            )}
            <div className="mp-onb-grp mp-sup-grp">{TIP_IDS.map(tierRow)}</div>
            <p
              className={notice === 'failed' ? 'mp-sup-alert' : 'mp-sup-note'}
              role="status"
              data-testid="support-notice"
              hidden={notice === null}
            >
              {notice === 'failed' ? t('failed') : notice === 'pending' ? t('pending') : ''}
            </p>
            <p className="mp-sup-honest">{t('honest')}</p>
            <button
              type="button"
              className="mp-sup-later"
              data-testid="support-close"
              onClick={onClose}
            >
              {t('notNow')}
            </button>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
