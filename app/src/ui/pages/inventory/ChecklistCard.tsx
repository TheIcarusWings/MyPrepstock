// SPDX-License-Identifier: GPL-3.0-only
// The card above the Inventory's checklist view (docs/design/add-essentials.md E 3 entry 3, artboard
// 77): the count and meter, "10 still to add. The items below are the ones you have." and "Add
// essentials", which opens the picker (scoped to the bag when the Inventory scope is a bag). The view
// lists what is linked; this card says what is missing.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import { useTranslation } from 'react-i18next';
import { essentialsPath } from '../../../routes';
import { Meter } from '../../components/Meter';
import { useEssentialsScope } from '../../hooks/useEssentialsScope';
import { formatNumber } from '../../../i18n/format';

export function ChecklistCard({
  bagId,
  onOpen,
}: {
  bagId: string | null;
  onOpen(path: string): void;
}) {
  const { t } = useTranslation('inventory');
  const view = useEssentialsScope(bagId);
  // Entry point 3 is hidden when the checklist has no line the flow can fill (E 8).
  if (!view || !view.statuses.some((s) => s.item.rule.kind === 'linkedProducts')) return null;
  const left = view.total - view.met;
  const path = essentialsPath({ location: view.bag?.id ?? null });
  return (
    <section
      className="mp-inv-checklist"
      aria-labelledby="mp-inv-checklist-title"
      data-testid="inventory-checklist-card"
    >
      <div className="mp-inv-checklist__head">
        <h2 id="mp-inv-checklist-title">{t('checklistCard.title')}</h2>
        <span className="mp-num" aria-hidden="true">
          {t('checklistCard.count', {
            met: formatNumber(view.met),
            total: formatNumber(view.total),
          })}
        </span>
      </div>
      <Meter
        value={view.total > 0 ? view.met / view.total : 0}
        label={t('checklistCard.a11y', { met: view.met, total: view.total })}
      />
      <p className="mp-inv-checklist__sub">
        {left === 0
          ? t('checklistCard.allDone', { count: view.total })
          : t('checklistCard.sub', { count: left })}
      </p>
      <a
        className="mp-inv-btn mp-inv-checklist__btn"
        href={path}
        data-testid="inventory-checklist-add"
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
          e.preventDefault();
          onOpen(path);
        }}
      >
        {t('checklistCard.add')}
      </a>
    </section>
  );
}
