// SPDX-License-Identifier: GPL-3.0-only
// "Add an item" (docs/design/shopping-list.md SL 6, artboard 135): the name is required (1 to 120
// characters); matching inventory items are offered as the user types (no accents, no capitals,
// add-essentials.md E 5.6) and "Use this" puts that product on the list instead; the amount is
// optional; the aisle is guessed from a matched item, else Tools & other. "Add and write another"
// keeps the sheet open.
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { normaliseText } from '../../../domain/essentialsPicker';
import type { Category, Product } from '../../../domain/types';
import { QuantityField } from './LineDetail';
import { Sheet } from './Sheet';
import type { LineText } from './text';

export interface AddItemSheetProps {
  products: readonly Product[];
  categories: readonly Category[];
  text: LineText;
  onAddManual(input: { name: string; quantity: number | null; categoryId: string }): Promise<void>;
  onAddProduct(productId: string, quantity: number | null): Promise<void>;
  onClose(): void;
}

export function AddItemSheet(props: AddItemSheetProps) {
  const { products, categories, text } = props;
  const { t, i18n } = useTranslation('shopping');
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState<number | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const fallback = categories.some((c) => c.id === 'cat_tools_other') ? 'cat_tools_other' : (categories[categories.length - 1]?.id ?? 'cat_tools_other');

  const matches = useMemo(() => {
    const q = normaliseText(name, i18n.language);
    if (q.length < 2) return [];
    return products
      .filter((p) => p.deletedAt === null && normaliseText(p.name, i18n.language).includes(q))
      .slice(0, 3);
  }, [name, products, i18n.language]);
  const guessed = categoryId ?? matches[0]?.categoryId ?? fallback;

  const submit = async (again: boolean) => {
    const clean = name.trim();
    if (clean === '') {
      setError(true);
      input.current?.focus();
      return;
    }
    await props.onAddManual({ name: clean.slice(0, 120), quantity, categoryId: guessed });
    if (again) {
      setName('');
      setQuantity(null);
      setCategoryId(null);
      setError(false);
      input.current?.focus();
    } else props.onClose();
  };

  return (
    <Sheet title={t('add.title')} testId="add-item-sheet" onClose={props.onClose}>
      <form
        className="mp-sl-form"
        onSubmit={(e) => {
          e.preventDefault();
          void submit(false);
        }}
      >
        <label className="mp-sl-field">
          <span className="mp-sl-lab">{t('add.name')}</span>
          <input
            ref={input}
            className="mp-sl-in"
            type="text"
            value={name}
            maxLength={120}
            autoComplete="off"
            enterKeyHint="done"
            aria-invalid={error || undefined}
            aria-describedby={error ? 'mp-sl-name-err' : undefined}
            onChange={(e) => {
              setName(e.target.value);
              if (error) setError(false);
            }}
            data-testid="add-item-name"
            data-autofocus
          />
        </label>
        {error && (
          <p className="mp-sl-err" id="mp-sl-name-err" role="alert">
            {t('add.nameNeeded')}
          </p>
        )}
        {matches.length > 0 && (
          <>
            <p className="mp-sl-cap">{t('add.inInventory')}</p>
            <div className="mp-sl-grp" data-testid="add-item-matches">
              {matches.map((p) => (
                <div key={p.id} className="mp-sl-match">
                  <span className="mp-sl-g">
                    <span className="mp-sl-t">{p.name}</span>
                    <span className="mp-sl-d">{text.aisle(p.categoryId)}</span>
                  </span>
                  <button
                    type="button"
                    className="mp-sl-link"
                    aria-label={t('add.useThisA11y', { name: p.name })}
                    data-testid={`use-this-${p.id}`}
                    onClick={() => void props.onAddProduct(p.id, quantity).then(props.onClose)}
                  >
                    {t('add.useThis')}
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
        <QuantityField value={quantity} onChange={setQuantity} />
        <label className="mp-sl-field">
          <span className="mp-sl-lab">{t('add.aisle')}</span>
          <select className="mp-sl-in" value={guessed} onChange={(e) => setCategoryId(e.target.value)} data-testid="add-item-aisle">
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {text.aisle(c.id)}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="mp-sl-btn" data-testid="add-item-submit">
          {t('add.submit')}
        </button>
        <button type="button" className="mp-sl-btn mp-sl-btn--text" onClick={() => void submit(true)} data-testid="add-item-another">
          {t('add.another')}
        </button>
      </form>
    </Sheet>
  );
}
