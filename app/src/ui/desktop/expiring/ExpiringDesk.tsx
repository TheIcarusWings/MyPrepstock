// SPDX-License-Identifier: GPL-3.0-only
// Expiring on desktop with master–detail (docs/design/desktop-web.md §4.3, §5; artboard 40). One
// table with a header row per section; on hover or keyboard focus a row's date gives way to Used,
// Replaced (or Refilled) and More, real buttons that are always in the tab order and the
// accessibility tree. The selected batch opens in a pane with its four actions. `/tabs/expiring/:id`.
import { IonPage, useIonRouter } from '@ionic/react';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useHistory, useLocation } from 'react-router-dom';
import type { Id } from '../../../domain/types';
import { formatDate, formatNumber, formatQuantity } from '../../../i18n/format';
import { expiringBatchPath, inventoryItemPath, ROUTES } from '../../../routes';
import { ExpiryBadge } from '../../components/ExpiryBadge';
import { UndoToast } from '../../components/UndoToast';
import { ImageSlot } from '../../illustrations/ImageSlot';
import { useInventory, useSettings } from '../../hooks/useInventory';
import { useLayout } from '../../hooks/useLayout';
import { scopeDueList, useBags, useDueList, type DueEntry } from '../../hooks/useReadiness';
import { isBagLocation, scopeParam } from '../../../domain/bag';
import { Icon } from '../../components/Icon';
import { ScopeControl } from '../../components/ScopeControl';
import { applyScopeQuery, useListScope } from '../../hooks/useScope';
import { displayName, volumeText } from '../../pages/inventory/names';
import { actionsFor } from '../../pages/expiring/ActionMenu';
import { badgeText, buildSections, nextDueDate, productTotals, type OrderMode, type RowAction, type Section } from '../../pages/expiring/model';
import { useExpiringActions, type UndoTarget } from '../../pages/expiring/useExpiringActions';
import { usePageKeys } from '../../shortcuts/useShortcuts';
import { retry } from '../focus';
import { Popover } from '../Popover';
import { useShortcutsEnabled } from '../prefs';
import { closeOp, moveSelection, selectedId, selectionPath, selectOp } from '../selection';
import '../../pages/expiring/expiring.css';

const BASE = ROUTES.expiring;

function Cap({ k, on }: { k: string; on: boolean }) {
  return on ? (
    <kbd className="mp-key" aria-hidden="true">
      {k}
    </kbd>
  ) : null;
}

export default function ExpiringDesk() {
  const { t } = useTranslation('expiring');
  const { t: td } = useTranslation('desktop');
  const { t: tc } = useTranslation();
  const router = useIonRouter();
  const history = useHistory();
  const location = useLocation();
  const layout = useLayout();
  const allDue = useDueList();
  const settings = useSettings();
  const inventory = useInventory();
  // Go-bag G 8.4: the scope narrows the sections; a pane whose batch leaves the scope closes (below).
  const bags = useBags();
  useEffect(() => {
    applyScopeQuery('expiring', location.search);
  }, [location.search]);
  const [scope, setScope] = useListScope('expiring', inventory?.locations);
  const due = useMemo(
    () => (allDue && inventory ? scopeDueList(allDue, scope, inventory.locations) : allDue),
    [allDue, inventory, scope],
  );
  const keys = useShortcutsEnabled();
  const [order, setOrder] = useState<OrderMode>('urgency');
  const [focusId, setFocusId] = useState<Id | null>(null);
  const [menu, setMenu] = useState<Id | null>(null);
  const [gone, setGone] = useState(0);
  const [announce, setAnnounce] = useState('');
  /** Batches this page has seen in the data: one that disappears was used up, not a stale link. */
  const seen = useRef(new Set<Id>());
  const tbody = useRef<HTMLTableSectionElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const { toast, setToast, act, undo } = useExpiringActions(() => setMenu(null));

  const selected = selectedId(location.pathname, BASE);
  const thresholds = settings?.alertThresholds;
  const sections: Section[] = useMemo(() => {
    if (!due || !thresholds) return [];
    if (order === 'oldest') return [{ id: 'later', days: null, entries: due.entries }];
    return buildSections(due, thresholds);
  }, [due, thresholds, order]);
  const totals = useMemo(() => (due ? productTotals(due) : new Map<Id, number>()), [due]);
  const entryById = useMemo(() => new Map((due?.entries ?? []).map((e) => [e.batch.id, e])), [due]);
  const ids = useMemo(() => sections.flatMap((s) => s.entries.map((e) => e.batch.id)), [sections]);
  const entry = selected ? entryById.get(selected) : undefined;

  // §5.2 rule 3: an unknown batch (stale link) shows the list and a notice. A batch that was here
  // and is gone (used, donated, replaced, here or in another view) closes quietly: the action's own
  // toast says what happened, and there is only ever one toast.
  useEffect(() => {
    if (entry) seen.current.add(entry.batch.id);
    if (selected === null || !due || entry) return;
    if (!seen.current.has(selected)) setGone((n) => n + 1);
    history.replace(BASE);
  }, [selected, due, entry, history]);

  const paneOpen = entry !== undefined;
  const system = settings?.unitSystem ?? 'metric';
  const months = settings?.waterRotationMonths ?? 6;

  const rowName = (e: DueEntry) =>
    e.product.kind === 'waterContainer' ? t('row.selfFilled', { name: e.product.name }) : e.product.name;
  const place = (e: DueEntry) => (e.location ? displayName('locations', e.location) : '');
  const unit = (e: DueEntry, n: number) => formatQuantity(n, e.product.unit, e.product.unitLabel);
  const amount = (e: DueEntry) => {
    const total = totals.get(e.product.id) ?? e.batch.quantity;
    if (e.product.kind === 'waterContainer') {
      const parts = [unit(e, e.batch.quantity)];
      if (e.product.volumeMl !== null) parts.push(volumeText(e.product.volumeMl * e.batch.quantity, system));
      return parts.join(' · ');
    }
    return total > e.batch.quantity
      ? t('row.ofTotal', { quantity: formatNumber(e.batch.quantity), total: unit(e, total) })
      : unit(e, e.batch.quantity);
  };
  const inBagTag = (e: DueEntry) => scope.kind === 'all' && isBagLocation(e.location);
  const detail = (e: DueEntry) => [amount(e), inBagTag(e) ? '' : place(e)].filter(Boolean).join(' · ');
  const dateText = (e: DueEntry) => {
    const { info, batch } = e;
    if (info.kind === 'refill' && batch.filledOn !== null) return t('row.filled', { date: formatDate(batch.filledOn), months });
    if (info.dueDate === null) return td('expiring.noDate');
    return info.bucket === 'expired'
      ? td('expiring.expired', { date: formatDate(info.dueDate) })
      : td('expiring.expires', { date: formatDate(info.dueDate) });
  };
  const badgeLabel = (e: DueEntry) => {
    const text = badgeText(e);
    return text.kind === 'daysAgo'
      ? t('badge.daysAgo', { count: text.count })
      : text.kind === 'days'
        ? t('badge.days', { count: text.count })
        : text.kind === 'refill'
          ? t('badge.refill', { count: text.count })
          : undefined;
  };
  const sectionTitle = (section: Section) =>
    order === 'oldest'
      ? t('section.oldest')
      : section.id === 'expired'
        ? t('section.expired')
        : section.id === 'later'
          ? t('section.later')
          : t('section.within', { days: section.days ?? 0 });

  const focusRow = useCallback((id: Id) => {
    retry(() => {
      const link = tbody.current?.querySelector<HTMLAnchorElement>(`a[data-batch-id="${CSS.escape(id)}"]`);
      if (!link) return false;
      link.focus();
      return true;
    }, 10);
  }, []);
  const focusHeading = useCallback(() => {
    retry(() => {
      const h = heading.current;
      if (!h || !h.isConnected) return false;
      h.focus();
      return document.activeElement === h;
    });
  }, []);

  const select = useCallback(
    (id: Id, via: 'pointer' | 'keyboard') => {
      const path = selectionPath(BASE, id);
      if (path === location.pathname) return;
      if (selectOp(via) === 'replace') history.replace(path, location.state);
      else history.push(path, { mpFromList: selected === null ? true : undefined });
      setFocusId(id);
    },
    [history, location.pathname, location.state, selected],
  );

  const closePane = useCallback(() => {
    const id = selected;
    if (closeOp(location.state) === 'back') history.goBack();
    else history.push(BASE);
    if (id && ids.includes(id)) focusRow(id);
  }, [history, location.state, selected, ids, focusRow]);

  const run = useCallback(
    (e: DueEntry, action: RowAction) => {
      void act(e, action);
    },
    [act],
  );

  const inTable = (target: EventTarget | null) =>
    target === document.body || (target instanceof Node && !!tbody.current?.contains(target));

  usePageKeys(BASE, {
    move: (delta, target) => {
      if (!inTable(target) && !paneOpen) return false;
      const next = moveSelection(ids, paneOpen ? selected : focusId, delta);
      if (!next) return false;
      if (paneOpen) select(next, 'keyboard');
      else setFocusId(next);
      focusRow(next);
      return true;
    },
    open: (target) => {
      if (!inTable(target)) return false;
      const id = focusId ?? ids[0];
      if (!id) return false;
      select(id, 'pointer');
      focusHeading();
      return true;
    },
    use: () => {
      if (!entry) return false;
      run(entry, 'used');
      return true;
    },
    replaced: () => {
      if (!entry) return false;
      run(entry, entry.product.kind === 'waterContainer' ? 'refilled' : 'replaced');
      return true;
    },
    escape: () => {
      if (!paneOpen) return false;
      closePane();
      return true;
    },
  });

  const rovingId = (focusId && ids.includes(focusId) ? focusId : null) ?? (selected && ids.includes(selected) ? selected : null) ?? ids[0] ?? null;

  const actionLabel = (action: RowAction) => t(`actions.${action}`);

  const rowActions = (e: DueEntry) => {
    const selfFilled = e.product.kind === 'waterContainer';
    const [first, second, ...rest] = actionsFor({ selfFilled });
    const name = rowName(e);
    return (
      <span className="mp-tbl__acts" role="group" aria-label={t('actions.group', { name })}>
        {first && (
          <button type="button" className="mp-desk-btn mp-desk-btn--primary mp-desk-btn--small" onClick={(ev) => { ev.stopPropagation(); run(e, first); }} data-testid="row-used">
            {actionLabel(first)}
          </button>
        )}
        {second && (
          <button type="button" className="mp-desk-btn mp-desk-btn--small" onClick={(ev) => { ev.stopPropagation(); run(e, second); }} data-testid="row-second">
            {actionLabel(second)}
          </button>
        )}
        <Popover
          open={menu === e.batch.id}
          onClose={() => setMenu(null)}
          label={t('actions.menu', { name })}
          align="end"
          trigger={(p) => (
            <button
              {...p}
              type="button"
              className="mp-desk-btn mp-desk-btn--small mp-desk-btn--square"
              aria-label={selfFilled ? t('actions.moreA11ySnooze') : t('actions.moreA11y')}
              aria-haspopup="menu"
              onClick={(ev) => {
                ev.stopPropagation();
                setMenu(menu === e.batch.id ? null : e.batch.id);
              }}
              data-testid="row-more"
            >
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
                <path d="M6 12h.1M12 12h.1M18 12h.1" />
              </svg>
            </button>
          )}
        >
          <div className="mp-desk-menu" role="menu">
            {rest.map((action) => (
              <button key={action} type="button" role="menuitem" className="mp-desk-menu__opt" onClick={(ev) => { ev.stopPropagation(); run(e, action); }}>
                <span>{actionLabel(action)}</span>
              </button>
            ))}
          </div>
        </Popover>
      </span>
    );
  };

  const onRowClick = (e: DueEntry) => (event: MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    if ((event.target as HTMLElement).closest('button, .mp-desk-popover')) return;
    event.preventDefault();
    select(e.batch.id, 'pointer');
    setAnnounce(td('pane.shown', { name: rowName(e) }));
  };

  const renderRow = (e: DueEntry) => {
    const id = e.batch.id;
    const isSelected = id === selected;
    return (
      <tr
        key={id}
        className={`mp-tbl__row mp-tbl__row--acts${isSelected ? ' mp-tbl__row--sel' : ''}`}
        aria-current={isSelected ? 'true' : undefined}
        onClick={onRowClick(e)}
        data-testid="expiring-row"
        data-batch-id={id}
      >
        <td className="mp-tbl__c-badge">
          <ExpiryBadge info={e.info} label={badgeLabel(e)} />
        </td>
        <td className="mp-tbl__c-name">
          <a
            href={expiringBatchPath(id)}
            className="mp-tbl__link"
            tabIndex={id === rovingId ? 0 : -1}
            data-batch-id={id}
            onFocus={() => setFocusId(id)}
            onClick={(ev) => ev.preventDefault()}
          >
            {rowName(e)}
          </a>
          <span className="mp-tbl__sub mp-num">
            {detail(e)}
            {inBagTag(e) && (
              <span className="mp-exp-bagtag" aria-label={t('row.bagTag.a11y', { bag: place(e) })} data-testid="expiring-bag-tag">
                <Icon name="bag" size={13} />
                <span aria-hidden="true">{place(e)}</span>
              </span>
            )}
          </span>
        </td>
        <td className="mp-tbl__c-date">
          <span className="mp-tbl__date mp-num">{dateText(e)}</span>
          {rowActions(e)}
        </td>
      </tr>
    );
  };

  const toAct = due?.summary.toAct ?? 0;
  const hasBatches = (due?.entries.length ?? 0) > 0;
  const showEmpty = due !== undefined && (!hasBatches || (order === 'urgency' && toAct === 0));
  const next = due ? nextDueDate(due) : null;

  const pane = entry && (() => {
    const selfFilled = entry.product.kind === 'waterContainer';
    const others = (due?.entries ?? []).filter((o) => o.product.id === entry.product.id && o.batch.id !== entry.batch.id);
    const category = inventory?.categories.find((c) => c.id === entry.product.categoryId);
    const total = totals.get(entry.product.id) ?? entry.batch.quantity;
    const acts = actionsFor({ selfFilled });
    return (
      <aside className="mp-pane mp-pane--batch" aria-label={td('pane.batch')} data-testid="detail-pane">
        <div className="mp-pane__head">
          <span className="mp-pane__lead">
            <ExpiryBadge info={entry.info} label={badgeLabel(entry)} />
          </span>
          <button type="button" className="mp-desk-iconbtn" aria-label={td('pane.close')} onClick={closePane} data-testid="item-close">
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
        <div className="mp-pane__body">
          <div>
            <h2 className="mp-pane__title" tabIndex={-1} ref={heading} data-testid="pane-heading">
              {rowName(entry)}
            </h2>
            <p className="mp-pane__sub mp-num">
              {td('expiring.batches', {
                category: category ? displayName('categories', category) : '',
                count: others.length + 1,
                total: unit(entry, total),
              })}
            </p>
          </div>
          <h3 className="mp-desk-lbl">{td('expiring.thisBatch')}</h3>
          <dl className="mp-desk-card mp-pane__facts">
            <div>
              <dt>{td('table.quantity')}</dt>
              <dd className="mp-num">{amount(entry)}</dd>
            </div>
            {place(entry) && (
              <div>
                <dt>{td('table.location')}</dt>
                <dd>{place(entry)}</dd>
              </div>
            )}
            <div>
              <dt>{td('table.date')}</dt>
              <dd className="mp-num">{dateText(entry)}</dd>
            </div>
          </dl>
          <div className="mp-pane__acts">
            {acts.map((action, i) => (
              <button
                key={action}
                type="button"
                className={`mp-desk-btn${i === 0 ? ' mp-desk-btn--primary' : i === 1 ? ' mp-desk-btn--tonal' : ''}`}
                onClick={() => run(entry, action)}
                data-testid={`pane-${action}`}
              >
                {actionLabel(action)}
                {i === 0 && <Cap k="U" on={keys} />}
                {i === 1 && <Cap k="R" on={keys} />}
              </button>
            ))}
          </div>
          <p className="mp-pane__note">{td('expiring.undoNote')}</p>
          {others.length > 0 && (
            <>
              <h3 className="mp-desk-lbl">{td('expiring.other', { count: others.length })}</h3>
              <ul className="mp-desk-card mp-pane__others">
                {others.map((o) => (
                  <li key={o.batch.id}>
                    <span className="mp-pane__other">
                      <span className="mp-num">{unit(o, o.batch.quantity)}</span>
                      <span className="mp-tbl__sub mp-num">{[place(o), dateText(o)].filter(Boolean).join(' · ')}</span>
                    </span>
                    <ExpiryBadge info={o.info} label={badgeLabel(o)} />
                  </li>
                ))}
              </ul>
            </>
          )}
          <a
            className="mp-desk-btn mp-desk-btn--text mp-pane__open"
            href={inventoryItemPath(entry.product.id)}
            onClick={(ev) => {
              ev.preventDefault();
              router.push(inventoryItemPath(entry.product.id), 'none');
            }}
            data-testid="open-in-inventory"
          >
            {td('expiring.open')}
          </a>
        </div>
      </aside>
    );
  })();

  return (
    <IonPage data-testid="page-expiring" className={`mp-desk-page mp-split mp-exp mp-split--${layout}`}>
      <div className="mp-split__main" id="mp-content">
        <div className="mp-split__scroll">
          <header className="mp-desk-head">
            <div className="mp-desk-head__titles">
              <h1 className="mp-desk-head__title" tabIndex={-1} data-desk-heading>
                {t('title')}
              </h1>
              {settings && toAct > 0 && (
                <p className="mp-desk-head__sub mp-num" data-testid="expiring-count">
                  {t('header', { count: toAct, days: settings.alertThresholds[0].days })}
                </p>
              )}
            </div>
            {(bags?.length ?? 0) > 0 && bags && (
              <ScopeControl
                testId="expiring-scope"
                className="mp-scope-row--desk"
                label={tc('scope.listA11y')}
                fixed={[
                  { value: 'all', label: tc('scope.all') },
                  { value: 'home', label: tc('scope.atHome') },
                ]}
                bags={bags.map((b) => ({ value: scopeParam({ kind: 'bag', bagId: b.id }), label: displayName('locations', b) }))}
                value={scopeParam(scope)}
                onChange={(v) => setScope(v.startsWith('bag:') ? { kind: 'bag', bagId: v.slice(4) } : v === 'home' ? { kind: 'home' } : { kind: 'all' })}
                moreLabel={tc('scope.bags')}
                pickTitle={tc('scope.pick.title')}
                cancelLabel={tc('actions.cancel')}
              />
            )}
            {hasBatches && (
              <div className="mp-desk-seg" role="group" aria-label={t('order.a11y')}>
                {(['urgency', 'oldest'] as const).map((o) => (
                  <button
                    key={o}
                    type="button"
                    className={order === o ? 'on' : undefined}
                    aria-pressed={order === o}
                    data-testid={`order-${o}`}
                    onClick={() => setOrder(o)}
                  >
                    {t(`order.${o}`)}
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              className="mp-desk-btn"
              aria-label={t('reminders.a11y')}
              onClick={() => router.push(ROUTES.settingsReminders, 'none')}
              data-testid="expiring-reminders"
            >
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
                <path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0" />
              </svg>
              {td('expiring.reminders')}
            </button>
          </header>

          {showEmpty ? (
            <div className="mp-exp-empty mp-desk-empty" data-testid="expiring-empty">
              <ImageSlot id="cans" size="empty" decorative photo="clipboard" />
              <h2 className="mp-exp-empty-title">{t('empty.title')}</h2>
              {next && <p className="mp-exp-empty-text">{t('empty.next', { date: formatDate(next) })}</p>}
            </div>
          ) : (
            due && (
              <>
                <table className="mp-tbl mp-tbl--exp" aria-label={td('expiring.table')} data-testid="expiring-table">
                  <thead className="mp-tbl__head--quiet">
                    <tr>
                      <th scope="col" className="mp-tbl__c-badge">{td('table.status')}</th>
                      <th scope="col" className="mp-tbl__c-name">{td('table.item')}</th>
                      <th scope="col" className="mp-tbl__c-date">{td('table.date')}</th>
                    </tr>
                  </thead>
                  <tbody ref={tbody}>
                    {sections.map((section) => (
                      <Fragment key={section.id}>
                        <tr className="mp-tbl__group" data-testid={`section-${order === 'oldest' ? 'oldest' : section.id}`}>
                          <th scope="colgroup" colSpan={3}>
                            <span>{sectionTitle(section)}</span>
                            {(order === 'oldest' || section.id !== 'later') && (
                              <span className="mp-tbl__sum mp-num">{section.entries.length}</span>
                            )}
                          </th>
                        </tr>
                        {section.entries.map(renderRow)}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
                <p className="mp-desk-foot">{td('expiring.hint')}</p>
                <p className="mp-desk-foot">{t('foot')}</p>
              </>
            )
          )}
          <p className="mp-sr-only" aria-live="polite">
            {announce}
          </p>
        </div>
      </div>

      {pane}

      {toast && (
        <UndoToast
          key={toast.id}
          message={toast.message}
          actionLabel={toast.undo ? tc('actions.undo') : undefined}
          onAction={toast.undo ? () => void undo(toast.undo as UndoTarget) : undefined}
          onDismiss={() => setToast(null)}
        />
      )}
      {gone > 0 && !toast && <UndoToast key={`gone${gone}`} message={td('pane.gone')} onDismiss={() => setGone(0)} />}
    </IonPage>
  );
}
