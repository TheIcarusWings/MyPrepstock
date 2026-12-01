// SPDX-License-Identifier: GPL-3.0-only
// Inventory on desktop with master–detail (docs/design/desktop-web.md §4.2, §4.4, §5; artboards 39,
// 44). One page for `/tabs/inventory` and `/tabs/inventory/:productId`: a real table (grouped by
// category by default, sortable columns with `aria-sort`) and, when an item is selected, its detail
// in a pane. The selection is the URL. Search, filters and sort reuse the phone's model.
import { ChecklistCard } from '../../pages/inventory/ChecklistCard';
import { IonPage } from '@ionic/react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { scopeBatches, scopeParam } from '../../../domain/bag';
import { ScopeControl } from '../../components/ScopeControl';
import { useBags } from '../../hooks/useReadiness';
import { applyScopeQuery, useListScope } from '../../hooks/useScope';
import { useTranslation } from 'react-i18next';
import { useHistory, useLocation } from 'react-router-dom';
import { withNamespaces } from '../../../i18n';
import { formatNumber, formatQuantity } from '../../../i18n/format';
import { addDialogPath, inventoryItemPath, ROUTES } from '../../../routes';
import { ExpiryBadge } from '../../components/ExpiryBadge';
import { DeletedItemToast } from '../../components/DeletedItemToast';
import { UndoToast } from '../../components/UndoToast';
import { ImageSlot } from '../../illustrations/ImageSlot';
import { useCategories, useCounts, useInventory, useLocations } from '../../hooks/useInventory';
import { useLayout } from '../../hooks/useLayout';
import { useToday } from '../../hooks/useToday';
import type { ItemDetailActions } from '../../pages/item/ItemDetail';
import { InvIcon } from '../../pages/inventory/icons';
import {
  activeFilterCount,
  buildRows,
  DEFAULT_FILTERS,
  filterRows,
  filtersFromQuery,
  type Filters,
  type InventoryRow,
} from '../../pages/inventory/model';
import { displayName, volumeText } from '../../pages/inventory/names';
import { usePageKeys } from '../../shortcuts/useShortcuts';
import { Embedded } from '../Embedded';
import { retry } from '../focus';
import { Popover } from '../Popover';
import { setTableSort, useShortcutsEnabled, useTableSort, type SortColumn } from '../prefs';
import { closeOp, moveSelection, selectedId, selectionPath, selectOp } from '../selection';
import { ariaSort, nextSort, rowIds, tableItems, type TableItem } from './table';
import { datesText, DatesIcon } from '../../pages/inventory/dates';
import '../../pages/inventory/inventory.css';

const ItemDetail = lazy(() =>
  withNamespaces(['item', 'inventory', 'add'], () => import('../../pages/item/ItemDetail')).then((m) => ({
    default: m.ItemDetail,
  })),
);

const BASE = ROUTES.inventory;

function SortIcon({ dir }: { dir: 'asc' | 'desc' }) {
  return (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" className="mp-tbl__sorticon">
      <path d={dir === 'asc' ? 'M12 19V5M6 11l6-6 6 6' : 'M12 5v14M6 13l6 6 6-6'} />
    </svg>
  );
}

export default function InventoryDesk() {
  const { t } = useTranslation('inventory');
  const { t: td } = useTranslation('desktop');
  const { i18n, t: tc } = useTranslation();
  const history = useHistory();
  const location = useLocation();
  const layout = useLayout();
  const inventory = useInventory();
  const counts = useCounts();
  const categories = useCategories();
  const locations = useLocations();
  const today = useToday();
  const sort = useTableSort();
  const keys = useShortcutsEnabled();

  const selected = selectedId(location.pathname, BASE);
  const [filters, setFilters] = useState<Filters>(
    () => filtersFromQuery(location.search, DEFAULT_FILTERS) ?? DEFAULT_FILTERS,
  );
  const search = location.search;
  useEffect(() => {
    // Go-bag G 8.4: `?scope=` picks All, At home or a bag.
    const scoped = applyScopeQuery('inventory', search);
    setFilters((f) => filtersFromQuery(search, f) ?? (scoped ? { ...DEFAULT_FILTERS, sort: f.sort } : f));
  }, [search]);
  const bags = useBags();
  const [scope, setScope] = useListScope('inventory', inventory?.locations);
  const patch = useCallback((p: Partial<Filters>) => setFilters((f) => ({ ...f, ...p })), []);
  const [filterOpen, setFilterOpen] = useState(false);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [announce, setAnnounce] = useState('');
  const [gone, setGone] = useState(0);
  const tbody = useRef<HTMLTableSectionElement>(null);
  const searchField = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const actions = useRef<ItemDetailActions>(null);

  const unitSystem = inventory?.settings.unitSystem ?? 'metric';
  const collator = useMemo(
    () => new Intl.Collator(i18n.language, { sensitivity: 'base', numeric: true }),
    [i18n.language],
  );
  const locationById = useMemo(
    () => new Map((locations ?? inventory?.locations ?? []).map((l) => [l.id, l])),
    [locations, inventory],
  );
  const categoryList = categories ?? inventory?.categories ?? [];

  const locationLabel = useCallback(
    (row: InventoryRow) => {
      if (row.locationIds.length > 1) return td('table.places', { count: row.locationIds.length });
      const loc = locationById.get(row.locationIds[0] ?? '');
      return loc ? displayName('locations', loc) : '';
    },
    [locationById, td],
  );

  const items: TableItem[] = useMemo(() => {
    if (!inventory) return [];
    const batches = scope.kind === 'all' ? inventory.batches : scopeBatches(scope, inventory.batches, inventory.locations);
    let built = buildRows({ ...inventory, batches, today }, filters.locationId);
    // In a scope, a product shows only with a batch there; a placeholder (no batch anywhere) is
    // at home, never in a bag.
    if (scope.kind !== 'all') {
      const stockedSomewhere = new Set(inventory.batches.filter((b) => b.deletedAt === null && b.quantity >= 1).map((b) => b.productId));
      built = built.filter((r) => r.stocked || (scope.kind === 'home' && !stockedSomewhere.has(r.product.id)));
    }
    const rows = filterRows(built, filters);
    return tableItems({ rows, categories: inventory.categories, today, sort, collator, locationLabel });
  }, [inventory, today, filters, sort, collator, locationLabel, scope]);
  // Header counts follow the scope (G 8.4 rule 2).
  const scopedCounts = useMemo(() => {
    if (!inventory || scope.kind === 'all') return null;
    const live = new Set(inventory.products.map((p) => p.id));
    const batches = scopeBatches(scope, inventory.batches, inventory.locations).filter((b) => live.has(b.productId));
    return {
      products: new Set(batches.map((b) => b.productId)).size,
      batches: batches.length,
      locations: new Set(batches.map((b) => b.locationId)).size,
    };
  }, [inventory, scope]);
  const ids = useMemo(() => rowIds(items), [items]);

  // §5.2 rule 3: an unknown id (deleted item, stale link) shows the list and a notice.
  const known = inventory ? inventory.products.some((p) => p.id === selected && p.deletedAt === null) : true;
  // An item that was here and is gone (deleted from the pane) closes quietly.
  const seen = useRef(new Set<string>());
  useEffect(() => {
    if (selected !== null && inventory && known) seen.current.add(selected);
    if (selected !== null && inventory && !known) {
      if (!seen.current.has(selected)) setGone((n) => n + 1);
      history.replace(BASE);
    }
  }, [selected, inventory, known, history]);

  // Go-bag G 8.4 rule 4: changing the scope closes a pane whose item has no batch in the new scope.
  const lastScope = useRef(scope);
  useEffect(() => {
    if (lastScope.current === scope) return;
    lastScope.current = scope;
    if (selected !== null && !ids.includes(selected)) history.replace(BASE);
  }, [scope, ids, selected, history]);

  const paneOpen = selected !== null && known;
  const wide = layout === 'wide';
  const showCategory = wide && !paneOpen;
  const showLocation = wide;

  const focusRow = useCallback((id: string) => {
    retry(() => {
      const link = tbody.current?.querySelector<HTMLAnchorElement>(`a[data-product-id="${CSS.escape(id)}"]`);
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
    (id: string, via: 'pointer' | 'keyboard') => {
      const path = selectionPath(BASE, id);
      if (path === location.pathname) return;
      const state = { mpFromList: selected === null ? true : undefined };
      if (selectOp(via) === 'replace') history.replace(path, location.state);
      else history.push(path, state);
      setFocusId(id);
    },
    [history, location.pathname, location.state, selected],
  );

  const closePane = useCallback(() => {
    const id = selected;
    if (closeOp(location.state) === 'back') history.goBack();
    else history.push(BASE);
    if (id) {
      // §7.5: focus goes back to the row, or to the search when the row is filtered out.
      if (ids.includes(id)) focusRow(id);
      else searchField.current?.focus();
    }
  }, [history, location.state, selected, ids, focusRow]);

  const onRowClick = (row: InventoryRow) => (event: MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || (event as MouseEvent).button !== 0) return;
    event.preventDefault();
    const name = row.product.name;
    select(row.product.id, 'pointer');
    setAnnounce(td('pane.shown', { name }));
  };

  const inTable = (target: EventTarget | null) =>
    target === document.body || (target instanceof Node && !!tbody.current?.contains(target));

  usePageKeys(BASE, {
    move: (delta, target) => {
      if (!inTable(target) && !paneOpen) return false;
      const current = paneOpen ? selected : (focusId ?? null);
      const next = moveSelection(ids, current, delta);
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
      if (!paneOpen || !actions.current) return false;
      actions.current.useOne();
      return true;
    },
    edit: () => {
      if (!paneOpen || !actions.current) return false;
      actions.current.edit();
      return true;
    },
    escape: () => {
      if (paneOpen) {
        closePane();
        return true;
      }
      if (filters.query !== '') {
        patch({ query: '' });
        return true;
      }
      return false;
    },
  });

  const rovingId = (focusId !== null && ids.includes(focusId) ? focusId : null) ?? (selected && ids.includes(selected) ? selected : null) ?? ids[0] ?? null;

  const quantityText = (row: InventoryRow) => {
    const { product, category } = row;
    const base = formatQuantity(row.quantity, product.unit, product.unitLabel);
    if (row.stocked && category?.role === 'water' && product.volumeMl !== null)
      return `${base} · ${volumeText(row.quantity * product.volumeMl, unitSystem)}`;
    return base;
  };

  const groupSum = (item: Extract<TableItem, { kind: 'group' }>): string => {
    const { group } = item;
    if (group.waterMl !== null)
      return t('group.summaryWater', { count: group.products, volume: volumeText(group.waterMl, unitSystem) });
    if (group.kcal !== null)
      return t('group.summaryKcal', { count: group.products, kcal: formatNumber(group.kcal) });
    return t('group.summary', { count: group.products });
  };

  const columns: { id: SortColumn; label: string; className?: string }[] = [
    { id: 'name', label: td('table.item'), className: 'mp-tbl__c-name' },
    ...(showCategory ? [{ id: 'category' as const, label: td('table.category'), className: 'mp-tbl__c-cat' }] : []),
    { id: 'quantity', label: td('table.quantity'), className: 'mp-tbl__c-qty' },
    ...(showLocation ? [{ id: 'location' as const, label: td('table.location'), className: 'mp-tbl__c-loc' }] : []),
    { id: 'expiry', label: td('table.expiry'), className: 'mp-tbl__c-exp' },
  ];

  const empty = inventory !== undefined && inventory.products.length === 0;
  const noResults = inventory !== undefined && !empty && ids.length === 0;
  const filterCount = activeFilterCount(filters);
  const openAdd = (kind: string) => history.push(addDialogPath(location, kind));

  const filterPanel = inventory && (
    <div className="mp-desk-menu" role="group">
      <p className="mp-desk-lbl">{t('filter.location')}</p>
      <div role="radiogroup" aria-label={t('filter.location')}>
        {[
          null,
          ...(locations ?? inventory.locations)
            .filter((l) => (scope.kind === 'all' ? true : scope.kind === 'home' ? !l.isBag : l.id === scope.bagId))
            .map((l) => l.id),
        ].map((id) => {
          const loc = id === null ? undefined : locationById.get(id);
          const label = id === null ? t('filter.allLocations') : loc ? displayName('locations', loc) : '';
          return (
            <button
              key={id ?? 'all'}
              type="button"
              role="radio"
              aria-checked={filters.locationId === id}
              className="mp-desk-menu__opt"
              onClick={() => patch({ locationId: id })}
              data-testid={`filter-location-${id ?? 'all'}`}
            >
              <span>{label}</span>
              {filters.locationId === id && <InvIcon name="check" size={18} />}
            </button>
          );
        })}
      </div>
      <label className="mp-desk-menu__check">
        <input
          type="checkbox"
          checked={filters.toComplete}
          onChange={() => patch({ toComplete: !filters.toComplete })}
          data-testid="filter-to-complete"
        />
        <span>{t('filter.toComplete')}</span>
      </label>
      <label className="mp-desk-menu__check">
        <input
          type="checkbox"
          checked={filters.checklist}
          onChange={() => patch({ checklist: !filters.checklist })}
          data-testid="filter-checklist"
        />
        <span>{t('filter.checklist')}</span>
      </label>
      <label className="mp-desk-menu__check">
        <input
          type="checkbox"
          checked={filters.notChecked}
          onChange={() => patch({ notChecked: !filters.notChecked })}
          data-testid="filter-not-checked"
        />
        <span>{t('filter.notChecked')}</span>
      </label>
    </div>
  );

  const renderRow = (row: InventoryRow) => {
    const id = row.product.id;
    const isSelected = id === selected;
    const name = row.product.kind === 'waterContainer' ? t('row.selfFilled', { name: row.product.name }) : row.product.name;
    const under = [
      !showLocation ? locationLabel(row) : '',
      // Grouped by category, the group row already names it.
      !showCategory && sort.column !== 'category' && row.category ? displayName('categories', row.category) : '',
    ].filter(Boolean);
    return (
      <tr
        key={id}
        className={`mp-tbl__row${isSelected ? ' mp-tbl__row--sel' : ''}`}
        aria-current={isSelected ? 'true' : undefined}
        onClick={onRowClick(row)}
        data-testid="inventory-row"
        data-product-id={id}
      >
        <td className="mp-tbl__c-name">
          <a
            href={inventoryItemPath(id)}
            className="mp-tbl__link"
            tabIndex={id === rovingId ? 0 : -1}
            data-product-id={id}
            onFocus={() => setFocusId(id)}
            onClick={(e) => e.preventDefault()}
          >
            {name}
          </a>
          {(row.toComplete || under.length > 0) && (
            <span className="mp-tbl__under">
              {row.toComplete && <span className="mp-inv-todo">{t('row.toComplete')}</span>}
              {under.length > 0 && <span className="mp-tbl__sub">{under.join(' · ')}</span>}
            </span>
          )}
        </td>
        {showCategory && <td className="mp-tbl__c-cat mp-tbl__muted">{row.category ? displayName('categories', row.category) : ''}</td>}
        <td className="mp-tbl__c-qty mp-num">{quantityText(row)}</td>
        {showLocation && <td className="mp-tbl__c-loc mp-tbl__muted">{locationLabel(row)}</td>}
        <td className="mp-tbl__c-exp">
          {row.due ? <ExpiryBadge info={row.due} /> : <span className="mp-tbl__muted">—</span>}
          {/* label-check.md §6.4: "3 dates · first Mar 2028" under the badge of the earliest date. */}
          {row.dates >= 2 && row.due && (
            <span className="mp-tbl__sub mp-tbl__dates mp-num" data-testid="row-dates">
              <DatesIcon />
              <span>{datesText(row)}</span>
            </span>
          )}
        </td>
      </tr>
    );
  };

  return (
    <IonPage data-testid="page-inventory" className="mp-desk-page mp-split mp-inv">
      <div className="mp-split__main" id="mp-content">
        <div className="mp-split__scroll" data-testid="inventory-scroll">
          <header className="mp-desk-head">
            <div className="mp-desk-head__titles">
              <h1 className="mp-desk-head__title" tabIndex={-1} data-desk-heading>
                {t('title')}
              </h1>
              <p className="mp-desk-head__sub mp-num" data-testid="inventory-counts">
                {scopedCounts
                  ? t('header', scopedCounts)
                  : counts
                    ? t('header', {
                        products: counts.productsWithStock,
                        batches: counts.liveBatches,
                        locations: counts.locationsInUse,
                      })
                    : ' '}
              </p>
            </div>
          </header>

          {empty ? (
            <div className="mp-inv-empty mp-desk-empty" data-testid="inventory-empty">
              <ImageSlot id="riceBucket" size="empty" decorative />
              <h2 className="mp-inv-empty-title">{t('empty.title')}</h2>
              <p className="mp-inv-empty-text">{t('empty.body')}</p>
              <div className="mp-desk-row">
                <button type="button" className="mp-desk-btn mp-desk-btn--primary" onClick={() => openAdd('scan')} data-testid="empty-scan">
                  {t('empty.scan')}
                </button>
                <button type="button" className="mp-desk-btn mp-desk-btn--tonal" onClick={() => openAdd('item')} data-testid="empty-add">
                  {t('empty.add')}
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="mp-desk-toolbar">
                {/* desktop-web.md open question 8 (assumed yes): the scope control before the search. */}
                {(bags?.length ?? 0) > 0 && bags && (
                  <ScopeControl
                    testId="inventory-scope"
                    className="mp-scope-row--desk"
                    label={tc('scope.listA11y')}
                    fixed={[
                      { value: 'all', label: tc('scope.all') },
                      { value: 'home', label: tc('scope.atHome') },
                    ]}
                    bags={bags.map((b) => ({ value: scopeParam({ kind: 'bag', bagId: b.id }), label: displayName('locations', b) }))}
                    value={scopeParam(scope)}
                    onChange={(v) => {
                      setScope(v.startsWith('bag:') ? { kind: 'bag', bagId: v.slice(4) } : v === 'home' ? { kind: 'home' } : { kind: 'all' });
                      setFilters((f) => (f.locationId === null ? f : { ...f, locationId: null }));
                    }}
                    moreLabel={tc('scope.bags')}
                    pickTitle={tc('scope.pick.title')}
                    cancelLabel={tc('actions.cancel')}
                  />
                )}
                <label className="mp-desk-search">
                  <InvIcon name="search" />
                  <input
                    ref={searchField}
                    type="search"
                    value={filters.query}
                    placeholder={t('search.placeholder')}
                    aria-label={t('search.a11y')}
                    aria-keyshortcuts={keys ? '/' : undefined}
                    data-testid="inventory-search"
                    autoComplete="off"
                    spellCheck={false}
                    onChange={(e) => patch({ query: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape' && filters.query !== '') {
                        e.preventDefault();
                        e.stopPropagation();
                        patch({ query: '' });
                      }
                    }}
                  />
                  {keys && filters.query === '' && (
                    <kbd className="mp-key" aria-hidden="true">
                      /
                    </kbd>
                  )}
                  {filters.query !== '' && (
                    <button
                      type="button"
                      className="mp-desk-iconbtn mp-desk-iconbtn--small"
                      aria-label={t('search.clear')}
                      data-testid="inventory-search-clear"
                      onClick={() => patch({ query: '' })}
                    >
                      <InvIcon name="clear" />
                    </button>
                  )}
                </label>
                <Popover
                  open={filterOpen}
                  onClose={() => setFilterOpen(false)}
                  label={t('filter.title')}
                  testId="filter-popover"
                  trigger={(p) => (
                    <button
                      {...p}
                      type="button"
                      className="mp-desk-btn"
                      aria-haspopup="dialog"
                      aria-label={t('filter.a11y', { count: filterCount })}
                      data-testid="filter-button"
                      onClick={() => setFilterOpen((o) => !o)}
                    >
                      <InvIcon name="sliders" />
                      {t('filter.button')}
                      {filterCount > 0 && (
                        <span className="mp-desk-pill mp-num" data-testid="filter-count">
                          {filterCount}
                        </span>
                      )}
                    </button>
                  )}
                >
                  {filterPanel}
                </Popover>
                <button
                  type="button"
                  className={`mp-desk-btn${sort.column === 'category' ? ' mp-desk-btn--tonal' : ''}`}
                  aria-pressed={sort.column === 'category'}
                  onClick={() =>
                    setTableSort(sort.column === 'category' ? { column: 'expiry', dir: 'asc' } : { column: 'category', dir: 'asc' })
                  }
                  data-testid="group-by-category"
                >
                  {td('table.group')}
                </button>
              </div>
              <div className="mp-desk-chips" role="group" aria-label={t('chips.a11y')}>
                <button
                  type="button"
                  className={`mp-inv-chip${filters.categoryId === null ? ' mp-inv-chip--on' : ''}`}
                  aria-pressed={filters.categoryId === null}
                  data-testid="chip-all"
                  onClick={() => patch({ categoryId: null })}
                >
                  <span>{t('chips.all')}</span>
                </button>
                {categoryList.map((category) => (
                  <button
                    type="button"
                    key={category.id}
                    className={`mp-inv-chip${filters.categoryId === category.id ? ' mp-inv-chip--on' : ''}`}
                    aria-pressed={filters.categoryId === category.id}
                    data-testid={`chip-${category.id}`}
                    onClick={() => patch({ categoryId: filters.categoryId === category.id ? null : category.id })}
                  >
                    <span>{displayName('categories', category)}</span>
                  </button>
                ))}
              </div>

              {filters.checklist && (
                <ChecklistCard bagId={scope.kind === 'bag' ? scope.bagId : null} onOpen={(path) => history.push(path)} />
              )}
              {noResults ? (
                <div className="mp-inv-noresults" data-testid="inventory-no-results">
                  <ImageSlot id="clipboard" size="tile" decorative photo="headlamp" />
                  <p className="mp-inv-nr-title">
                    {filters.query.trim() ? t('noResults.titleQuery', { query: filters.query.trim() }) : t('noResults.titleFilters')}
                  </p>
                  <button
                    type="button"
                    className="mp-desk-btn mp-desk-btn--text"
                    onClick={() => setFilters((f) => ({ ...DEFAULT_FILTERS, sort: f.sort }))}
                    data-testid="clear-filters"
                  >
                    {t('noResults.clear')}
                  </button>
                </div>
              ) : (
                <table className={`mp-tbl mp-tbl--inv${wide ? ' mp-tbl--wide' : ''}`} aria-label={t('title')} data-testid="inventory-table">
                  <thead>
                    <tr>
                      {columns.map((col) => {
                        const sortCol: SortColumn = col.id;
                        const state = ariaSort(sort, sortCol);
                        return (
                          <th key={col.id} scope="col" className={col.className} aria-sort={state}>
                            <button
                              type="button"
                              className={`mp-tbl__sort${state !== 'none' ? ' mp-tbl__sort--on' : ''}`}
                              onClick={() => setTableSort(nextSort(sort, sortCol))}
                              data-testid={`sort-${col.id}`}
                            >
                              {col.label}
                              {state !== 'none' && <SortIcon dir={sort.dir} />}
                            </button>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody ref={tbody}>
                    {items.map((item) =>
                      item.kind === 'group' ? (
                        <tr key={item.key} className="mp-tbl__group" data-testid="inventory-group">
                          <th scope="colgroup" colSpan={columns.length}>
                            <span>{displayName('categories', item.group.category)}</span>
                            <span className="mp-tbl__sum mp-num">{groupSum(item)}</span>
                          </th>
                        </tr>
                      ) : (
                        renderRow(item.row)
                      ),
                    )}
                  </tbody>
                </table>
              )}
            </>
          )}
          <p className="mp-sr-only" aria-live="polite">
            {announce}
          </p>
        </div>
      </div>

      {paneOpen && selected && (
        <aside className="mp-pane" aria-label={td('pane.item')} data-testid="detail-pane">
          <Suspense fallback={null}>
            <Embedded className="mp-embed--pane">
              <div className="ion-page mp-pane__page" data-testid="pane-item">
                <ItemDetail
                  key={selected}
                  productId={selected}
                  onBack={closePane}
                  onDeleted={() => {
                    // The row is going away: close the pane and put focus on the search (§7.5).
                    if (closeOp(location.state) === 'back') history.goBack();
                    else history.push(BASE);
                    searchField.current?.focus();
                  }}
                  onAddBatch={(id) => history.push(addDialogPath(location, `product:${id}`))}
                  onOpenProduct={(id) => select(id, 'pointer')}
                  pane={{ closeLabel: td('pane.close'), headingRef: heading, actionsRef: actions }}
                />
              </div>
            </Embedded>
          </Suspense>
        </aside>
      )}

      {gone > 0 && (
        <UndoToast key={gone} message={td('pane.gone')} onDismiss={() => setGone(0)} />
      )}
      <DeletedItemToast />
    </IonPage>
  );
}
