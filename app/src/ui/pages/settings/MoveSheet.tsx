// SPDX-License-Identifier: GPL-3.0-only
// The move sheet (docs/design/go-bag.md G 8.2 "Move sheet"): "Move items from home" on an empty bag,
// and "Move to a bag…" in item detail's batch menu. It lists the home batches (At home scope; the
// preselected batch also when it is in another bag) grouped by category, with a stepper per row
// (0 … the batch quantity). "Move N items" runs `moveUnits` once, one transaction and one groupId,
// and the caller shows the Undo toast. Loaded lazily: only households with a bag reach it.
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { atHomeScope, liveBags } from '../../../domain/bag';
import type { Id } from '../../../domain/types';
import { formatQuantity } from '../../../i18n/format';
import { Stepper } from '../../components/Stepper';
import { useInventory } from '../../hooks/useInventory';
import { useOperations } from '../../hooks/useOperations';
import { categoryName, dateByPrecision, locationName } from '../item/format';
import { DialogButton, Overlay } from './parts';
import './bagSetup.css';

export interface MoveSheetProps {
  /** The bag to move into; with several bags the sheet offers the others too. */
  bagId: Id;
  /** "Move to a bag…": this batch is listed first with its whole quantity chosen. */
  preselectBatchId?: Id;
  onClose: () => void;
  onMoved: (groupId: Id, count: number, bagId: Id) => void;
}

export function MoveSheet({ bagId, preselectBatchId, onClose, onMoved }: MoveSheetProps) {
  const { t } = useTranslation(['settings', 'common']);
  const inventory = useInventory();
  const ops = useOperations();
  const [target, setTarget] = useState<Id>(bagId);
  const [counts, setCounts] = useState<Record<Id, number>>({});
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const model = useMemo(() => {
    if (!inventory) return null;
    const bags = liveBags(inventory.locations);
    const products = new Map(inventory.products.map((p) => [p.id, p]));
    const home = atHomeScope(inventory.batches, inventory.locations);
    const pre = preselectBatchId ? inventory.batches.find((b) => b.id === preselectBatchId) : undefined;
    const list = [...(pre && !home.includes(pre) ? [pre] : []), ...home].filter(
      (b) => b.quantity >= 1 && b.locationId !== target && products.has(b.productId),
    );
    const groups = inventory.categories
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((c) => ({
        category: c,
        rows: list
          .filter((b) => products.get(b.productId)?.categoryId === c.id)
          .sort((a, b) => (products.get(a.productId)?.name ?? '').localeCompare(products.get(b.productId)?.name ?? '')),
      }))
      .filter((g) => g.rows.length > 0);
    return { bags, products, groups, locById: new Map(inventory.locations.map((l) => [l.id, l])) };
  }, [inventory, preselectBatchId, target]);

  const countOf = (id: Id, max: number) => Math.min(max, counts[id] ?? (id === preselectBatchId ? max : 0));
  const lines = model
    ? model.groups.flatMap((g) => g.rows.map((b) => ({ batchId: b.id, count: countOf(b.id, b.quantity) }))).filter((l) => l.count > 0)
    : [];
  const total = lines.reduce((s, l) => s + l.count, 0);
  const bag = model?.bags.find((b) => b.id === target);

  const move = async () => {
    if (busy || total === 0) return;
    setBusy(true);
    try {
      const groupId = await ops.moveUnits(lines, target);
      onMoved(groupId, total, target);
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <Overlay title={t(preselectBatchId ? 'settings:bag.move.titleToBag' : 'settings:bag.move.title')} onClose={onClose} testId="move-sheet">
      {model && model.bags.length > 1 && (
        <div className="mp-onb-grp mp-move__bags" role="radiogroup" aria-label={t('settings:bag.move.into', { bag: '' }).trim()}>
          {model.bags.map((b) => (
            <button
              key={b.id}
              type="button"
              role="radio"
              aria-checked={b.id === target}
              className="mp-onb-row"
              data-testid={`move-into-${b.id}`}
              onClick={() => setTarget(b.id)}
            >
              <span className="mp-onb-t" style={{ flex: 1 }}>
                {t('settings:bag.move.into', { bag: locationName(b) })}
              </span>
              {b.id === target && <span aria-hidden="true">✓</span>}
            </button>
          ))}
        </div>
      )}
      {model && model.bags.length <= 1 && bag && <p className="mp-set-body">{t('settings:bag.move.into', { bag: locationName(bag) })}</p>}
      <div className="mp-move__list" data-testid="move-list">
        {model && model.groups.length === 0 && <p className="mp-set-body">{t('settings:bag.move.none')}</p>}
        {model?.groups.map((g) => (
          <section key={g.category.id} aria-label={categoryName(g.category)}>
            <h3 className="mp-onb-sec mp-move__sec">{categoryName(g.category)}</h3>
            <div className="mp-onb-grp">
              {g.rows.map((b) => {
                const p = model.products.get(b.productId);
                if (!p) return null;
                const place = model.locById.get(b.locationId);
                const detail = [
                  formatQuantity(b.quantity, p.unit, p.unitLabel),
                  place ? locationName(place) : '',
                  b.expiryDate ? dateByPrecision(b.expiryDate, b.expiryPrecision) : '',
                ]
                  .filter((x) => x !== '')
                  .join(' · ');
                return (
                  <div key={b.id} className="mp-onb-row mp-onb-row--static mp-move__row" data-testid={`move-row-${b.id}`}>
                    <span className="mp-onb-g">
                      <span className="mp-onb-t">{p.name}</span>
                      <span className="mp-onb-d mp-onb-num">{detail}</span>
                    </span>
                    <Stepper
                      value={countOf(b.id, b.quantity)}
                      min={0}
                      max={b.quantity}
                      label={t('settings:bag.move.a11y', { name: p.name })}
                      decrementLabel={t('settings:bag.move.fewer', { name: p.name })}
                      incrementLabel={t('settings:bag.move.more', { name: p.name })}
                      onChange={(v) => setCounts((c) => ({ ...c, [b.id]: v }))}
                    />
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
      {failed && (
        <p className="mp-set-body" role="alert">
          {t('settings:bag.error.save')}
        </p>
      )}
      <DialogButton testId="move-confirm" onClick={() => void move()}>
        {t('settings:bag.move.button', { count: total })}
      </DialogButton>
      <DialogButton variant="tonal" onClick={onClose}>
        {t('common:actions.cancel')}
      </DialogButton>
    </Overlay>
  );
}

export default MoveSheet;
