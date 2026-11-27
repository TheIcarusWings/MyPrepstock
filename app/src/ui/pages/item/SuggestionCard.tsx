// SPDX-License-Identifier: GPL-3.0-only
// "Details found for this barcode" (docs/architecture.md 10.2 rule 5, 10.2.5): shown while
// `suggestionState = 'available'`. The suggestion is read from the local cache, never the network.
// "Use these" fills only the fields the user ticks (the name is unticked by default); "Dismiss"
// keeps everything as it is. Cached data never overwrites a product on its own.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatNumber, unitSymbol } from '../../../i18n/format';
import type { Product, ScanCacheEntry, UnitSystem } from '../../../domain/types';
import { useRepositories } from '../../hooks/useOperations';
import { useServices } from '../../hooks/useServices';
import { massText, volumeText } from './format';

type FieldKey = 'name' | 'brand' | 'size' | 'energy';

interface Suggested {
  key: FieldKey;
  text: string;
  /** Ticked when the card opens: everything except the name. */
  initial: boolean;
}

/** label-check.md §3.5: a number the user typed or read from the label is not replaced by default. */
const theirs = (source: Product['sizeSource']) => source === 'user' || source === 'label';

function suggestedFields(
  product: Product,
  entry: ScanCacheEntry,
  system: UnitSystem,
  energyText: (kcal: number, basis: 'g' | 'ml') => string,
  entered: (text: string, value: string) => string,
): Suggested[] {
  const out: Suggested[] = [];
  if (entry.name !== null && entry.name !== product.name)
    out.push({ key: 'name', text: entry.name, initial: false });
  if (entry.brand !== null && entry.brand !== product.brand)
    out.push({ key: 'brand', text: entry.brand, initial: true });
  const size = [
    entry.volumeMl !== null && entry.volumeMl !== product.volumeMl ? volumeText(entry.volumeMl, system) : null,
    entry.massG !== null && entry.massG !== product.massG ? massText(entry.massG, system) : null,
  ].filter((s): s is string => s !== null);
  if (size.length > 0) {
    const mine = theirs(product.sizeSource);
    const yours = [
      product.volumeMl !== null ? volumeText(product.volumeMl, system) : null,
      product.massG !== null ? massText(product.massG, system) : null,
    ].filter((s): s is string => s !== null).join(' · ');
    out.push({ key: 'size', text: mine && yours ? entered(size.join(' · '), yours) : size.join(' · '), initial: !mine });
  }
  if (
    entry.kcalPer100 !== null &&
    entry.kcalBasis !== null &&
    (entry.kcalPer100 !== product.kcalPer100 || entry.kcalBasis !== product.kcalBasis)
  )
  {
    const mine = theirs(product.energySource);
    const text = energyText(entry.kcalPer100, entry.kcalBasis);
    const yours =
      product.kcalPer100 !== null && product.kcalBasis !== null ? energyText(product.kcalPer100, product.kcalBasis) : null;
    out.push({ key: 'energy', text: mine && yours ? entered(text, yours) : text, initial: !mine });
  }
  return out;
}

export function SuggestionCard({ product, system }: { product: Product; system: UnitSystem }) {
  const { t } = useTranslation('item');
  const { off } = useServices();
  const repositories = useRepositories();
  const [entry, setEntry] = useState<ScanCacheEntry | null>(null);
  const [ticked, setTicked] = useState<Record<string, boolean>>({});
  const barcode = product.barcode;
  const active = product.suggestionState === 'available' && barcode !== null;

  useEffect(() => {
    if (!active || barcode === null) return undefined;
    let cancelled = false;
    void off.lookup(barcode, { cacheOnly: true }).then((result) => {
      if (!cancelled) setEntry(result.status === 'found' ? result.entry : null);
    });
    return () => {
      cancelled = true;
    };
  }, [active, barcode, off]);

  if (!active || entry === null) return null;

  const energyText = (kcal: number, basis: 'g' | 'ml') =>
    t('details.energyValue', {
      kcal: formatNumber(kcal, { maximumFractionDigits: 1 }),
      basis: unitSymbol(basis),
    });
  const fields = suggestedFields(product, entry, system, energyText, (text, value) =>
    t('suggestion.youEntered', { text, value }),
  );
  const isTicked = (f: Suggested) => ticked[f.key] ?? f.initial;

  const use = async () => {
    const chosen = new Set(fields.filter(isTicked).map((f) => f.key));
    const patch: Partial<Product> = { suggestionState: 'applied' };
    if (chosen.has('name') && entry.name !== null) {
      patch.name = entry.name;
      patch.source = 'off';
    }
    if (chosen.has('brand')) patch.brand = entry.brand;
    if (chosen.has('size')) {
      if (entry.volumeMl !== null) patch.volumeMl = entry.volumeMl;
      if (entry.massG !== null) patch.massG = entry.massG;
      patch.sizeSource = 'off';
    }
    if (chosen.has('energy')) {
      patch.kcalPer100 = entry.kcalPer100;
      patch.kcalBasis = entry.kcalBasis;
      if (product.kcalPerUnit === null) patch.energySource = 'off';
    }
    await repositories.products.update(product.id, patch);
  };
  const dismiss = () => repositories.products.update(product.id, { suggestionState: 'dismissed' });

  return (
    <section className="mp-item__grp mp-item__suggestion" data-testid="suggestion-card" aria-label={t('suggestion.title')}>
      <h2 className="mp-item__suggestion-title">{t('suggestion.title')}</h2>
      <p className="mp-item__d">{t('suggestion.body')}</p>
      <ul className="mp-item__suggestion-list">
        {fields.map((f) => (
          <li key={f.key}>
            <label className="mp-item__check">
              <input
                type="checkbox"
                checked={isTicked(f)}
                onChange={(e) => setTicked((s) => ({ ...s, [f.key]: e.target.checked }))}
              />
              <span className="mp-item__g">
                <span className="mp-item__d">{t(`suggestion.${f.key}`)}</span>
                <span className="mp-item__t">{f.text}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <div className="mp-item__suggestion-actions">
        <button type="button" className="mp-item__btn mp-item__btn--tonal" onClick={() => void dismiss()}>
          {t('suggestion.dismiss')}
        </button>
        <button type="button" className="mp-item__btn" onClick={() => void use()}>
          {t('suggestion.use')}
        </button>
      </div>
    </section>
  );
}
