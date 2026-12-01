// SPDX-License-Identifier: GPL-3.0-only
// The Inventory tab (docs/architecture.md 19 T9; artboards Inventory, Inventory-Empty). Header
// counts, search + one Filter button, category chips, products grouped by category with group sums,
// and the S4 (no items) and S5 (no results) states. Loaded lazily by InventoryPage.
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonPage,
  IonTitle,
  IonToolbar,
  useIonRouter,
  useIonViewWillEnter,
} from '@ionic/react';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { inventoryItemPath, resolveOverlayPath, ROUTES } from '../../../routes';
import { bagUnit, scopeBatches, scopeParam, type ListScope } from '../../../domain/bag';
import type { Batch, Location } from '../../../domain/types';
import { coverInUnit, targetInUnit } from '../../components/bagText';
import { Icon } from '../../components/Icon';
import { ScopeControl } from '../../components/ScopeControl';
import { useBagReadiness, useBags } from '../../hooks/useReadiness';
import { applyScopeQuery, useListScope } from '../../hooks/useScope';
import { formatNumber, formatQuantity } from '../../../i18n/format';
import { unitKcal } from '../../../domain/product';
import { normalize } from './model';
import { DeletedItemToast } from '../../components/DeletedItemToast';
import { ExpiryBadge } from '../../components/ExpiryBadge';
import { ImageSlot } from '../../illustrations/ImageSlot';
import { useCategories, useCounts, useInventory, useLocations } from '../../hooks/useInventory';
import { useEssentials } from '../../hooks/useReadiness';
import { useToday } from '../../hooks/useToday';
import { getAppMode } from '../../theme/mode';
import { ChecklistCard } from './ChecklistCard';
import { FilterSheet } from './FilterSheet';
import { InventoryList } from './InventoryList';
import { InvIcon } from './icons';
import {
  activeFilterCount,
  buildRows,
  DEFAULT_FILTERS,
  filterRows,
  filtersFromQuery,
  flatten,
  groupRows,
  showGroupTiles,
  ROW_HEIGHT,
  sortRows,
  type Filters,
  type InventoryRow,
  type ListItem,
} from './model';
import { datesText, DatesIcon } from './dates';
import { displayName, volumeText } from './names';
import './inventory.css';

function useScrollElement() {
  const contentRef = useRef<HTMLIonContentElement>(null);
  const [scrollEl, setScrollEl] = useState<HTMLElement | null>(null);
  useEffect(() => {
    let cancelled = false;
    const content = contentRef.current;
    // Ionic's web component is not defined in every test environment: the list then falls back to
    // the window as its viewport.
    void (async () => {
      try {
        await content?.componentOnReady?.();
        const el = await content?.getScrollElement?.();
        if (!cancelled && el) setScrollEl(el);
      } catch {
        /* no scroll element: the list uses the window */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);
  return { contentRef, scrollEl };
}

interface RowItemProps {
  row: InventoryRow;
  first: boolean;
  last: boolean;
  detail: string;
  /** label-check.md §6.4: what follows "3 dates · first Mar 2028" (the place). */
  tail?: string;
  name: string;
  showChevron: boolean;
  onOpen: (path: string) => void;
}

const RowItem = memo(function RowItem({ row, first, last, detail, tail, name, showChevron, onOpen }: RowItemProps) {
  const { t } = useTranslation('inventory');
  const path = inventoryItemPath(row.product.id);
  const click = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    onOpen(path);
  };
  const edge = `${first ? ' mp-inv-row--first' : ''}${last ? ' mp-inv-row--last' : ''}`;
  return (
    <a
      className={`mp-inv-row${edge}`}
      href={path}
      onClick={click}
      data-testid="inventory-row"
      data-product-id={row.product.id}
    >
      <span className="mp-inv-g">
        <span className="mp-inv-t">{name}</span>
        <span className="mp-inv-d mp-num">
          <span className="mp-inv-dt">
            {detail}
            {/* label-check.md §6.4: "3 dates · first Mar 2028", the stacked-pack icon before it. */}
            {row.dates >= 2 && row.due && (
              <span className="mp-inv-dates" data-testid="row-dates">
                <span aria-hidden="true"> · </span>
                <DatesIcon />
                <span>{datesText(row)}</span>
              </span>
            )}
            {tail ? ` · ${tail}` : ''}
          </span>
          {row.toComplete && <span className="mp-inv-todo">{t('row.toComplete')}</span>}
        </span>
      </span>
      {row.due && <ExpiryBadge info={row.due} />}
      {showChevron && (
        <span className="mp-inv-chev">
          <InvIcon name="chevron" />
        </span>
      )}
    </a>
  );
});

function NoResults({
  filters,
  filterNames,
  onClear,
}: {
  filters: Filters;
  filterNames: string[];
  onClear: () => void;
}) {
  const { t, i18n } = useTranslation('inventory');
  const essentials = useEssentials();
  const query = filters.query.trim();
  const words = normalize(query).split(/\s+/).filter(Boolean);
  const missingEssential =
    words.length > 0 &&
    (essentials?.statuses ?? []).some((s) => {
      if (s.met) return false;
      const label = normalize(
        (i18n.t as unknown as (key: string, options: { ns: string }) => string)(s.item.labelKey, {
          ns: 'presets',
        }),
      );
      return words.every((w) => label.includes(w));
    });
  const filtered =
    filterNames.length > 0
      ? t('noResults.filtered', {
          filters: new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(filterNames),
        })
      : '';
  return (
    <div className="mp-inv-noresults" data-testid="inventory-no-results">
      <ImageSlot id="clipboard" size="tile" decorative photo="headlamp" />
      <p className="mp-inv-nr-title">
        {query ? t('noResults.titleQuery', { query }) : t('noResults.titleFilters')}
      </p>
      {(filtered || missingEssential) && (
        <p className="mp-inv-nr-text">
          {filtered}
          {filtered && missingEssential ? ' ' : ''}
          {missingEssential ? t('noResults.essentialMissing') : ''}
        </p>
      )}
      <button type="button" className="mp-inv-btn mp-inv-btn--text" onClick={onClear} data-testid="clear-filters">
        {t('noResults.clear')}
      </button>
    </div>
  );
}

export default function InventoryScreen() {
  const { t } = useTranslation('inventory');
  const { i18n } = useTranslation();
  const router = useIonRouter();
  const mode = getAppMode();
  const inventory = useInventory();
  const counts = useCounts();
  const categories = useCategories();
  const locations = useLocations();
  const today = useToday();
  const { contentRef, scrollEl } = useScrollElement();

  const { search } = useLocation();
  const [filters, setFilters] = useState<Filters>(
    () => filtersFromQuery(search, DEFAULT_FILTERS) ?? DEFAULT_FILTERS,
  );
  // A link with a filter query (Dashboard gap rows) applies it; a plain tab visit keeps the filters.
  // Ionic keeps the tab page mounted and may hand it the location it was created with, so the
  // query is also read from the address each time the tab comes back into view.
  const applyQuery = useCallback((query: string) => {
    // Go-bag G 8.4: `?scope=` picks All, At home or a bag ("See all N items in this bag").
    const scoped = applyScopeQuery('inventory', query);
    setFilters((f) => filtersFromQuery(query, f) ?? (scoped ? { ...DEFAULT_FILTERS, sort: f.sort } : f));
  }, []);
  useEffect(() => applyQuery(search), [search, applyQuery]);
  useIonViewWillEnter(() => applyQuery(window.location.search));
  const [sheetOpen, setSheetOpen] = useState(false);
  const patch = useCallback((p: Partial<Filters>) => setFilters((f) => ({ ...f, ...p })), []);
  const open = useCallback((path: string) => router.push(path), [router]);

  const unitSystem = inventory?.settings.unitSystem ?? 'metric';
  const collator = useMemo(
    () => new Intl.Collator(i18n.language, { sensitivity: 'base', numeric: true }),
    [i18n.language],
  );

  // Go-bag G 8.4: the scope control shows while a bag exists; At home is every batch not in a bag.
  const bags = useBags();
  const [scope, setScope] = useListScope('inventory', inventory?.locations);
  const scoped = scope.kind !== 'all';
  const scopedBag = useBagReadiness(scope.kind === 'bag' ? scope.bagId : null);

  const model = useMemo(() => {
    if (!inventory) return null;
    const batches = scoped ? scopeBatches(scope, inventory.batches, inventory.locations) : inventory.batches;
    let rows = buildRows({ ...inventory, batches, today }, filters.locationId);
    // In a scope, a product shows only with a batch there; a placeholder (no batch anywhere) is
    // at home, never in a bag.
    if (scope.kind !== 'all') {
      const stockedSomewhere = new Set(inventory.batches.filter((b) => b.deletedAt === null && b.quantity >= 1).map((b) => b.productId));
      rows = rows.filter((r) => r.stocked || (scope.kind === 'home' && !stockedSomewhere.has(r.product.id)));
    }
    const shown = sortRows(filterRows(rows, filters), filters.sort, collator);
    const groups = groupRows(shown, inventory.categories, today);
    return { groups, items: flatten(groups, showGroupTiles(filters)), shown: shown.length, batches };
  }, [inventory, today, filters, collator, scope, scoped]);

  // Batches of each product in every place, for "1 of 2 batches" in a scope.
  const allBatchCount = useMemo(() => {
    const m = new Map<string, number>();
    for (const b of inventory?.batches ?? []) m.set(b.productId, (m.get(b.productId) ?? 0) + 1);
    return m;
  }, [inventory]);

  // Header counts follow the scope (G 8.4 rule 2).
  const scopedCounts = useMemo(() => {
    if (!scoped || !model || !inventory) return null;
    const live = new Set(inventory.products.map((p) => p.id));
    const batches = model.batches.filter((b: Batch) => live.has(b.productId));
    return {
      products: new Set(batches.map((b) => b.productId)).size,
      batches: batches.length,
      locations: new Set(batches.map((b) => b.locationId)).size,
    };
  }, [scoped, model, inventory]);

  const locationById = useMemo(
    () => new Map((locations ?? inventory?.locations ?? []).map((l) => [l.id, l])),
    [locations, inventory],
  );

  // On the desktop layout these open the add dialog over this page (routes.ts resolveOverlayPath).
  const addManually = () => router.push(resolveOverlayPath(ROUTES.add));
  const scan = () => router.push(resolveOverlayPath(mode === 'ios' ? ROUTES.scanTab : ROUTES.scanFull));
  const clearAll = () => setFilters((f) => ({ ...DEFAULT_FILTERS, sort: f.sort }));

  /** The row's text; with several dates the place follows "3 dates · first …" (`tail`). */
  const rowDetail = (row: InventoryRow): { detail: string; tail: string } => {
    const { product, category } = row;
    const parts = [formatQuantity(row.quantity, product.unit, product.unitLabel)];
    if (row.stocked && category?.role === 'water' && product.volumeMl !== null) {
      parts.push(volumeText(row.quantity * product.volumeMl, unitSystem));
    }
    const head = parts.length;
    const everywhere = allBatchCount.get(product.id) ?? row.batches.length;
    if (scoped && row.stocked && everywhere > row.batches.length) {
      parts.push(t('row.batchesHere', { here: row.batches.length, total: everywhere }));
    } else if (row.batches.length > 1 && row.dates < 2) parts.push(t('row.batches', { count: row.batches.length }));
    if (row.locationIds.length === 1) {
      const location = locationById.get(row.locationIds[0] as string);
      if (location) parts.push(displayName('locations', location));
    }
    // The "To complete" badge already says it; "no kcal" is for a food that is not flagged.
    if (row.stocked && category?.role === 'food' && unitKcal(product) === null && !row.toComplete) {
      parts.push(t('row.noKcal'));
    }
    if (row.dates >= 2 && row.due) return { detail: parts.slice(0, head).join(' · '), tail: parts.slice(head).join(' · ') };
    return { detail: parts.join(' · '), tail: '' };
  };

  const groupSum = (item: Extract<ListItem, { kind: 'header' }>): string => {
    const { group } = item;
    if (group.waterMl !== null) {
      return t('group.summaryWater', { count: group.products, volume: volumeText(group.waterMl, unitSystem) });
    }
    if (group.kcal !== null) {
      return t('group.summaryKcal', { count: group.products, kcal: formatNumber(group.kcal) });
    }
    return t('group.summary', { count: group.products });
  };

  const renderItem = (item: ListItem): ReactNode => {
    if (item.kind === 'header') {
      const { category } = item.group;
      if (item.tile) {
        return (
          <div className="mp-inv-sec mp-inv-sec--tile">
            <ImageSlot id={category.illustrationId} size="tileS" photo decorative />
            <h2 className="mp-inv-sec__txt">
              <span className="mp-inv-sec__name">{displayName('categories', category)}</span>
              <span className="mp-num mp-inv-sum">{groupSum(item)}</span>
            </h2>
          </div>
        );
      }
      return (
        <h2 className="mp-inv-sec">
          <span>{displayName('categories', category)}</span>
          <span className="mp-num mp-inv-sum">{groupSum(item)}</span>
        </h2>
      );
    }
    const { row } = item;
    const name = row.product.kind === 'waterContainer'
      ? t('row.selfFilled', { name: row.product.name })
      : row.product.name;
    return (
      <RowItem
        row={row}
        first={item.first}
        last={item.last}
        name={name}
        {...rowDetail(row)}
        showChevron={mode === 'ios'}
        onOpen={open}
      />
    );
  };

  const empty = inventory !== undefined && inventory.products.length === 0;
  const noResults = model !== null && inventory !== undefined && !empty && model.items.length === 0;
  const filterCount = activeFilterCount(filters);
  const categoryList = categories ?? inventory?.categories ?? [];

  const filterNames: string[] = [];
  if (filters.locationId !== null) {
    const location = locationById.get(filters.locationId);
    if (location) filterNames.push(displayName('locations', location));
  }
  if (filters.categoryId !== null) {
    const category = categoryList.find((c) => c.id === filters.categoryId);
    if (category) filterNames.push(displayName('categories', category));
  }
  if (filters.toComplete) filterNames.push(t('filter.toComplete'));
  if (filters.checklist) filterNames.push(t('filter.checklist'));
  if (filters.noWeight) filterNames.push(t('filter.noWeight'));
  if (filters.notChecked) filterNames.push(t('filter.notChecked'));

  const { t: tc } = useTranslation('common');
  const hasBags = (bags?.length ?? 0) > 0;
  const scopeLocations: Location[] = (locations ?? inventory?.locations ?? []).filter((l) =>
    scope.kind === 'all' ? true : scope.kind === 'home' ? !l.isBag : l.id === scope.bagId,
  );
  const changeScope = (next: ListScope) => {
    setScope(next);
    // The filter sheet's Location list is limited to the scope's locations.
    setFilters((f) => (f.locationId === null ? f : { ...f, locationId: null }));
  };
  const scopeControl = hasBags && bags ? (
    <ScopeControl
      testId="inventory-scope"
      label={tc('scope.listA11y')}
      fixed={[
        { value: 'all', label: tc('scope.all') },
        { value: 'home', label: tc('scope.atHome') },
      ]}
      bags={bags.map((b) => ({ value: scopeParam({ kind: 'bag', bagId: b.id }), label: displayName('locations', b) }))}
      value={scopeParam(scope)}
      onChange={(v) => changeScope(v.startsWith('bag:') ? { kind: 'bag', bagId: v.slice(4) } : v === 'home' ? { kind: 'home' } : { kind: 'all' })}
      moreLabel={tc('scope.bags')}
      pickTitle={tc('scope.pick.title')}
      cancelLabel={tc('actions.cancel')}
    />
  ) : null;

  // G 8.4 rule 2: in a bag's scope, a link row to the bag's Dashboard view.
  const bagLink = scopedBag ? (() => {
    const { bag, readiness } = scopedBag;
    const unit = bagUnit(readiness.targetHours);
    const covered = coverInUnit(readiness.coverHours, unit);
    const target = targetInUnit(readiness.targetHours, unit);
    const counted = t(bag.countsTowardHome ? 'scope.countsAtHome' : 'scope.notCountedAtHome');
    const path = `${ROUTES.dashboard}?scope=bag:${bag.id}`;
    return (
      <div className="mp-inv-baglink">
        <a
          className="mp-inv-row mp-inv-row--first mp-inv-row--last"
          href={path}
          data-testid="inventory-bag-link"
          onClick={(event) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
            event.preventDefault();
            router.push(path, 'none');
          }}
        >
          <span className="mp-inv-bagic">
            <Icon name="bag" size={18} />
          </span>
          <span className="mp-inv-g">
            <span className="mp-inv-t mp-num">
              {t(unit === 'days' ? 'scope.bagLinkDays' : 'scope.bagLinkHours', {
                bag: displayName('locations', bag),
                covered,
                target,
              })}
            </span>
            <span className="mp-inv-d mp-num">
              {readiness.kit
                ? t('scope.bagLinkSub', { met: readiness.kit.met, total: readiness.kit.total, counted })
                : t('scope.bagLinkSubNoKit', { counted })}
            </span>
          </span>
          {mode === 'ios' && (
            <span className="mp-inv-chev">
              <InvIcon name="chevron" />
            </span>
          )}
        </a>
      </div>
    );
  })() : null;

  const title = t('title');
  const addButton = (
    <IonButtons slot="end">
      <IonButton onClick={addManually} aria-label={t('add.a11y')} data-testid="inventory-add">
        <InvIcon name="plus" size={24} />
      </IonButton>
    </IonButtons>
  );

  return (
    <IonPage data-testid="page-inventory" className="mp-inv">
      <IonHeader translucent>
        <IonToolbar>
          <IonTitle>{title}</IonTitle>
          {addButton}
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen ref={contentRef}>
        {mode === 'ios' && (
          <IonHeader collapse="condense">
            <IonToolbar>
              <IonTitle size="large">{title}</IonTitle>
            </IonToolbar>
          </IonHeader>
        )}

        {empty ? (
          <div className="mp-inv-empty" data-testid="inventory-empty">
            <ImageSlot id="riceBucket" size="empty" decorative />
            <h2 className="mp-inv-empty-title">{t('empty.title')}</h2>
            <p className="mp-inv-empty-text">{t('empty.body')}</p>
            <div className="mp-inv-empty-actions">
              <button type="button" className="mp-inv-btn" onClick={scan} data-testid="empty-scan">
                {t('empty.scan')}
              </button>
              <button
                type="button"
                className="mp-inv-btn mp-inv-btn--tonal"
                onClick={addManually}
                data-testid="empty-add"
              >
                {t('empty.add')}
              </button>
            </div>
          </div>
        ) : (
          <>
            <p className="mp-inv-count mp-num" data-testid="inventory-counts">
              {scopedCounts
                ? t('header', {
                    products: scopedCounts.products,
                    batches: scopedCounts.batches,
                    locations: scopedCounts.locations,
                  })
                : counts
                  ? t('header', {
                      products: counts.productsWithStock,
                      batches: counts.liveBatches,
                      locations: counts.locationsInUse,
                    })
                  : ' '}
            </p>

            {scopeControl}

            <div className="mp-inv-controls">
              <div className="mp-inv-bar">
                <label className="mp-inv-search">
                  <InvIcon name="search" />
                  <input
                    type="search"
                    value={filters.query}
                    placeholder={t('search.placeholder')}
                    aria-label={t('search.a11y')}
                    data-testid="inventory-search"
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    onChange={(e) => patch({ query: e.target.value })}
                  />
                  {filters.query !== '' && (
                    <button
                      type="button"
                      className="mp-inv-clear"
                      aria-label={t('search.clear')}
                      data-testid="inventory-search-clear"
                      onClick={() => patch({ query: '' })}
                    >
                      <InvIcon name="clear" />
                    </button>
                  )}
                </label>
                <button
                  type="button"
                  className="mp-inv-chip"
                  aria-haspopup="dialog"
                  aria-label={t('filter.a11y', { count: filterCount })}
                  data-testid="filter-button"
                  onClick={() => setSheetOpen(true)}
                >
                  <span className="mp-inv-filter">
                    <InvIcon name="sliders" />
                    {t('filter.button')}
                    {filterCount > 0 && (
                      <span className="mp-inv-count-pill mp-num" data-testid="filter-count">
                        {filterCount}
                      </span>
                    )}
                  </span>
                </button>
              </div>
              <div className="mp-inv-chips" role="group" aria-label={t('chips.a11y')}>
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
            </div>

            {bagLink}
            {filters.checklist && (
              <ChecklistCard bagId={scope.kind === 'bag' ? scope.bagId : null} onOpen={(path) => router.push(path)} />
            )}
            {noResults ? (
              <NoResults filters={filters} filterNames={filterNames} onClear={clearAll} />
            ) : (
              model && (
                <InventoryList
                  items={model.items}
                  rowHeight={ROW_HEIGHT[mode]}
                  scrollEl={scrollEl}
                  renderItem={renderItem}
                />
              )
            )}
            <div className="mp-inv-end" aria-hidden="true" />
          </>
        )}
      </IonContent>

      <DeletedItemToast />

      {inventory && (
        <FilterSheet
          open={sheetOpen}
          onClose={() => setSheetOpen(false)}
          filters={filters}
          locations={scopeLocations}
          onChange={patch}
        />
      )}
    </IonPage>
  );
}
