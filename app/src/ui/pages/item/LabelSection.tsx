// SPDX-License-Identifier: GPL-3.0-only
// The size and energy of the item screen (docs/design/label-check.md §3.6, §3.7; canvas artboard
// 55): the check card with where each number came from, inline edits that apply at once, "Looks
// right" while the product is not checked, "Read from label" (§4.1), "Checked by you on …" afterwards, "Use the Open Food
// Facts values" when a correction replaced them, and a plain "Fix this on Open Food Facts" link
// that opens the product page in the browser (owner decision 11: nothing is uploaded).
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { contextOf, correctionDiffers, draftFromProduct, type CheckRole, type LabelField } from '../../../domain/labelCheck';
import type { LabelDraft, Product, UnitSystem } from '../../../domain/types';
import { formatDate } from '../../../i18n/format';
import { CheckCard, type CheckChange } from '../../components/LabelCheck/CheckCard';
import { ReadFromLabel } from '../../components/LabelCheck/ReadFromLabel';
import { useOperations, useRepositories } from '../../hooks/useOperations';
import { useLabelSources } from '../../hooks/useProduct';
import { localDateOfInstant } from './format';

export const OFF_PRODUCT_URL = 'https://world.openfoodfacts.org/product/';

export function LabelSection({
  product,
  role,
  system,
  onOpenExternal,
  onFailed,
}: {
  product: Product;
  role: CheckRole;
  system: UnitSystem;
  onOpenExternal(url: string): void;
  onFailed(): void;
}) {
  const { t } = useTranslation('item');
  const { t: ta } = useTranslation('add');
  const ops = useOperations();
  const repositories = useRepositories();
  const sources = useLabelSources(product.barcode);
  const [busy, setBusy] = useState(false);
  const [editRequest, setEditRequest] = useState<{ field: LabelField; seq: number } | null>(null);
  const draft = draftFromProduct(product, contextOf(sources?.cache));

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await work();
    } catch {
      onFailed();
    } finally {
      setBusy(false);
    }
  };
  const change = (next: LabelDraft, reason: CheckChange) =>
    void run(() => ops.saveLabel(product.id, next, { confirm: reason === 'fix' }));

  const cache = sources?.cache ?? null;
  const offFound = cache?.status === 'found';
  const hasNumbers = product.massG !== null || product.volumeMl !== null || product.kcalPer100 !== null || product.kcalPerUnit !== null;
  const typedHere = product.sizeSource === 'user' || product.energySource === 'user';
  const canRestore = product.barcode !== null && offFound && sources?.correction != null && correctionDiffers(product, cache);

  let foot: string | null = null;
  if (product.checkedAt !== null) foot = t('details.checkedOn', { date: formatDate(localDateOfInstant(product.checkedAt)) });
  else if (product.barcode !== null && !offFound && hasNumbers && typedHere) {
    foot = t('details.noOff', { barcode: product.barcode });
  }

  return (
    <div className="mp-item__label" data-testid="label-section">
      <CheckCard
        draft={draft}
        role={role}
        mode="item"
        system={system}
        unit={product}
        disabled={busy}
        onChange={change}
        requestEdit={editRequest}
        readSlot={
          // §3.6: "Read from label" sits with the card; the values read apply at once, like an edit.
          <ReadFromLabel
            draft={draft}
            role={role}
            system={system}
            disabled={busy}
            onUse={(next) => change(next, 'edit')}
            onTypeInstead={(field) => setEditRequest((r) => ({ field, seq: (r?.seq ?? 0) + 1 }))}
          />
        }
        onEffect={(effect) => {
          // R7 "Move to Food": the drink belongs under Food, with its energy.
          if (effect.kind === 'moveToFood') void run(() => repositories.products.update(product.id, { categoryId: 'cat_food' }));
        }}
      />
      {(product.checkedAt === null || canRestore || product.barcode !== null) && (
        <div className="mp-item__label-actions">
          {product.checkedAt === null && (
            <button
              type="button"
              className="mp-item__btn mp-item__btn--tonal"
              disabled={busy}
              onClick={() => void run(() => ops.saveLabel(product.id, draft, { confirm: true }))}
              data-testid="label-looks-right"
            >
              {ta('chk.looksRight')}
            </button>
          )}
          {canRestore && (
            <button
              type="button"
              className="mp-item__btn mp-item__btn--text"
              disabled={busy}
              onClick={() => void run(() => ops.restoreOffValues(product.id))}
              data-testid="label-use-off"
            >
              {t('details.useOff')}
            </button>
          )}
          {product.barcode !== null && (
            <button
              type="button"
              className="mp-item__link mp-item__label-off"
              onClick={() => onOpenExternal(`${OFF_PRODUCT_URL}${encodeURIComponent(product.barcode as string)}`)}
              data-testid="label-fix-on-off"
            >
              {t('details.fixOnOff')}
            </button>
          )}
        </div>
      )}
      {foot && (
        <p className="mp-item__foot" data-testid="label-foot">
          {foot}
        </p>
      )}
    </div>
  );
}
