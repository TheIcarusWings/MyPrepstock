// SPDX-License-Identifier: GPL-3.0-only
// The add flow (docs/architecture.md 9, 19 T16): resolves how it starts (a barcode, a known product,
// or no barcode), renders `state.step` of the pure reducer in domain/addFlow.ts, saves once on the
// transition into `saved` through `addStock`, and shows Saved. One question per step: a single tap
// answers and advances; only Name and Quantity have a button. Android back is `back`.
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  addFlowReducer,
  initialAddFlowState,
  needsSave,
  summaryChips,
  type AddFlowCtx,
} from '../../../domain/addFlow';
import { cacheValues, isCheckRole } from '../../../domain/labelCheck';
import { linkableLine, linkCandidates, nextLine, startQuantity } from '../../../domain/essentialsPicker';
import type {
  AddEvent,
  AddFlowState,
  AddResult,
  Barcode,
  CategoryRole,
  Id,
  EssentialStatus,
  LabelCorrection,
  LiveBag,
  Product,
  ScanCacheEntry,
} from '../../../domain/types';
import { getPreset } from '../../../presets';
import { formatDate, formatNumber, formatQuantity } from '../../../i18n/format';
import { draftSizeText } from '../../components/LabelCheck/CheckCard';
import { localDateOfInstant, massText, volumeText } from '../item/format';
import { CheckStep } from './CheckStep';
import { SummaryChips, type SummaryChipItem } from '../../components/SummaryChips';
import { useCategories, useInventory, useLocations, useSettings } from '../../hooks/useInventory';
import { useEssentialsScope } from '../../hooks/useEssentialsScope';
import { useEssentials } from '../../hooks/useReadiness';
import { essentialIcon } from '../../components/essentialIcon';
import { announceLink, linkProduct } from '../essentials/linking';
import { LinkSheet } from '../essentials/LinkSheet';
import { MoreMenu } from '../essentials/MoreMenu';
import { englishLabel } from '../essentials/model';
import { useOperations, useRepositories } from '../../hooks/useOperations';
import { useOnline } from '../../hooks/useOnline';
import { useProduct } from '../../hooks/useProduct';
import { useReadiness } from '../../hooks/useReadiness';
import { useServices } from '../../hooks/useServices';
import { useToday } from '../../hooks/useToday';
import { categoryName, locationName, unitName } from '../item/format';
import { dayMonth, expiryLabel, litres } from './format';
import { PrePermissionSheet } from '../reminders/PrePermissionSheet';
import { prePermissionFor, type PrePermissionAsk } from './prePermission';
import { SavedStep } from './SavedStep';
import { lineForSave, ShoppingQueueBridge, useShoppingSaved, type ClearedLine, type QueueInfo } from './ShoppingAdd';
import { FoundSheet, NotFoundSheet, notFoundVariant, SheetBackdrop, type FoundCorrection } from './sheets';
import {
  CategoryStep,
  DayStep,
  ExpiryStep,
  FillStep,
  LocationStep,
  NameStep,
  QuantityStep,
  useQuantityHelper,
} from './steps';
import './add.css';
import './essential.css';

/**
 * Go-bag G 8.5 rule 2: a bag chosen before the flow starts, and a kit gap row's (or the essentials
 * picker's) checklist line; add-essentials.md E 4: a name typed in the picker's search.
 */
interface EntryPreset {
  locationId?: Id;
  essentialId?: string;
  name?: string;
  /** docs/design/shopping-list.md SL 8: the shopping line this add is for, or `queue`. */
  shopping?: string;
  /** SL 8: the amount the add starts at (the line's amount). */
  quantity?: number;
}

export type AddEntry =
  | ({ type: 'barcode'; barcode: Barcode } & EntryPreset)
  | ({ type: 'product'; productId: Id } & EntryPreset)
  | ({ type: 'kind'; kind: 'item' | 'water' } & EntryPreset);

export interface AddFlowProps {
  entry: AddEntry;
  /** Leaves without saving: back from the first step, Start over, a barcode that is not valid. */
  onLeave(): void;
  /** "Done" on Saved. */
  onClose(): void;
  /** "Scan next" on Saved; with a bag ("Scan next into Go-bag") the next flow keeps it. */
  onScanNext(locationId?: Id): void;
  /** add-essentials.md E 7.4: "Add another essential", back to the picker (for this bag). */
  onAddAnotherEssential?(locationId?: Id): void;
  /** E 7.4: "Next on the list", the add flow for the next line. */
  onNextEssential?(essentialId: string, locationId?: Id): void;
  /** E 7.1: "Scan its barcode instead", the scanner for this line. */
  onScanEssential?(essentialId: string, locationId?: Id): void;
  /** shopping-list.md SL 8: "Next: <name>", "Scan the next one", "Finish later" (replaces this add). */
  onGo?(path: string): void;
  /** Where Saved's Undo toast goes (outside the scrolling content). */
  toastHost?: HTMLElement | null;
}

/** The checklist line an add is for, in its scope (add-essentials.md E 4 table). */
export interface LineContext {
  status: EssentialStatus;
  /** The bag whose kit list the line is on; `null` for the home checklist. */
  bag: LiveBag | null;
  statuses: EssentialStatus[];
  met: number;
  total: number;
}

const entryKey = (entry: AddEntry): string =>
  `${entry.type === 'barcode' ? `b:${entry.barcode}` : entry.type === 'product' ? `p:${entry.productId}` : `k:${entry.kind}`}|${entry.locationId ?? ''}|${entry.essentialId ?? ''}|${entry.name ?? ''}|${entry.shopping ?? ''}|${entry.quantity ?? ''}`;

const OFF_PRODUCT_URL = 'https://world.openfoodfacts.org/product/';

/** The haptics map (docs/architecture.md 10.8.3): single-tap answers and steppers. */
const SELECTION_EVENTS: ReadonlySet<AddEvent['type']> = new Set<AddEvent['type']>([
  'pickCategory',
  'pickMonth',
  'pickDay',
  'pickNoExpiry',
  'pickFillDate',
  'setContainerMl',
  'setQuantity',
  'pickLocation',
]);

export function AddFlow({
  entry,
  onLeave,
  onClose,
  onScanNext,
  onAddAnotherEssential,
  onNextEssential,
  onScanEssential,
  onGo,
  toastHost,
}: AddFlowProps) {
  const { t } = useTranslation('add');
  const { t: tp } = useTranslation('presets');
  const { t: tc } = useTranslation();
  const { t: ts } = useTranslation('shopping');
  const { off, lookupQueue, platform, notifications } = useServices();
  const repositories = useRepositories();
  const ops = useOperations();
  const today = useToday();
  const online = useOnline();
  const settings = useSettings();
  const categories = useCategories();
  const locations = useLocations();
  const readiness = useReadiness();
  const inventory = useInventory();
  const { t: te, i18n } = useTranslation('essentials');
  // add-essentials.md E 4: the line is looked up in the bag's kit list, then in the home checklist.
  const scoped = useEssentialsScope(entry.locationId ?? null);
  const homeView = useEssentials();
  const findLine = useCallback(
    (id: string | null | undefined): LineContext | null => {
      if (!id || !scoped || !homeView) return null;
      const inScope = scoped.statuses.find((s) => s.item.id === id);
      if (inScope) return { status: inScope, bag: scoped.bag, statuses: scoped.statuses, met: scoped.met, total: scoped.total };
      const home = homeView.statuses.find((s) => s.item.id === id);
      return home ? { status: home, bag: null, statuses: homeView.statuses, met: homeView.met, total: homeView.total } : null;
    },
    [scoped, homeView],
  );
  const lineReady = !entry.essentialId || (scoped !== undefined && homeView !== undefined);
  const startLine = useRef<LineContext | null>(null);
  startLine.current = findLine(entry.essentialId);
  /** The line before the save, for "Essentials 4 → 5 of 14" (E 7.4). */
  const lineBefore = useRef<{ have: number; met: number } | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [unlinkOpen, setUnlinkOpen] = useState(false);

  const ctx: AddFlowCtx = { today };
  const [state, dispatch] = useReducer(
    (s: AddFlowState, e: AddEvent) => addFlowReducer(s, e, ctx),
    undefined,
    initialAddFlowState,
  );
  const [phase, setPhase] = useState<'resolving' | 'ready'>('resolving');
  const [saveFailed, setSaveFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  /** The reminder ask over Saved (§10.3.5 rule 1), once, after the first dated save. */
  const [ask, setAsk] = useState<PrePermissionAsk | null>(null);
  const saving = useRef(false);
  const mounted = useRef(true);
  /** shopping-list.md SL 8: the queue while this add is for a shopping line, and what its save did. */
  const [queue, setQueue] = useState<QueueInfo | null>(null);
  const queueRef = useRef<QueueInfo | null>(null);
  queueRef.current = queue;
  const [cleared, setCleared] = useState<{ lineId: string; result: ClearedLine } | null>(null);
  const position = useRef<{ index: number; total: number } | null>(null);
  // "2 of 5" (SL 8): fixed when the queue is first read, while this line is still in it.
  if (queue && entry.shopping && position.current === null && queue.lines.length > 0) {
    const inQueue = entry.shopping === 'queue' || queue.lines.some((l) => l.id === entry.shopping);
    position.current = inQueue
      ? { index: Math.max(1, queue.total - queue.lines.length + 1), total: queue.total }
      : { index: 0, total: 0 };
  }
  const root = useRef<HTMLDivElement>(null);
  /** label-check.md §3.7: the barcode's cache entry and live correction, for the found sheet. */
  const [scanned, setScanned] = useState<{ cache: ScanCacheEntry | null; correction: LabelCorrection | null }>({
    cache: null,
    correction: null,
  });

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const waterDefault = useCallback(
    (ml = 10000) => t('water.defaultName', { size: litres(ml) }),
    [t],
  );
  /**
   * `setContainerMl` carries the translated default name so the reducer stays free of i18n.
   * A single-tap answer or a stepper tap gives the `selection` haptic (§10.8.3).
   */
  const send = useCallback(
    (event: AddEvent) => {
      if (SELECTION_EVENTS.has(event.type)) platform.haptic('selection');
      dispatch(event);
    },
    [platform],
  );

  /* ---------------------------------------------------------------- how the flow starts */
  const started = useRef<string | null>(null);
  useEffect(() => {
    if (!lineReady) return;
    const key = entryKey(entry);
    if (started.current === key) return;
    started.current = key;
    // Go-bag G 8.5 rule 2: a live location given by the entry is chosen before the first step.
    const presetLocation = async (): Promise<{ locationId?: Id }> => {
      if (!entry.locationId) return {};
      const loc = await repositories.locations.getLive(entry.locationId);
      return loc ? { locationId: loc.id } : {};
    };
    const begin = (event: AddEvent) => {
      if (!mounted.current) return;
      dispatch(event);
      setPhase('ready');
    };
    /** The role of a category decides whether the label is checked (label-check.md §3.1). */
    const roleOf = async (categoryId: Id | null | undefined): Promise<CategoryRole | null> => {
      if (!categoryId) return null;
      return (await repositories.categories.getLive(categoryId))?.role ?? null;
    };
    const correctionOf = async (barcode: Barcode): Promise<LabelCorrection | undefined> =>
      repositories.labelCorrections.getLive(barcode);
    void (async () => {
      const where = await presetLocation();
      if (entry.type === 'kind') {
        if (entry.kind === 'water') {
          begin({ type: 'start', kind: 'water', defaultName: waterDefault(), ...where });
          return;
        }
        // A kit gap row or the essentials picker: the product linked to that line if there is exactly
        // one, else a new one named after the line, in its category and unit, linked to it
        // (add-essentials.md E 7). The quantity starts at what the line still needs; a line that does
        // not expire skips the expiry question. A target line or an unknown id is a plain add.
        if (entry.essentialId) {
          const settingsRow = await repositories.settings.get();
          const preset = getPreset(settingsRow.countryPresetId);
          const line = startLine.current;
          const item = line?.status.item ?? [...preset.kit, ...preset.essentials].find((e) => e.id === entry.essentialId);
          if (item && item.rule.kind === 'linkedProducts') {
            const quantity = entry.quantity ? { quantity: entry.quantity } : line ? { quantity: startQuantity(line.status) } : {};
            const linked = (await repositories.products.list()).filter(
              (p) => p.deletedAt === null && p.essentialId === entry.essentialId,
            );
            if (linked.length === 1 && linked[0]) {
              begin({ ...(await knownStart(linked[0], linked[0].barcode)), ...quantity, skipExpiry: !item.expires, ...where });
              return;
            }
            const name = (tp as unknown as (k: string) => string)(item.labelKey);
            begin({
              type: 'start',
              kind: 'manual',
              preset: { name, categoryId: item.categoryId, essentialId: item.id, skipExpiry: !item.expires, unit: item.unit },
              role: await roleOf(item.categoryId),
              ...quantity,
              ...where,
            });
            return;
          }
        }
        begin({
          type: 'start',
          kind: 'manual',
          ...(entry.name ? { name: entry.name } : {}),
          ...(entry.quantity ? { quantity: entry.quantity } : {}),
          ...where,
        });
        return;
      }
      if (entry.type === 'product') {
        const product = await repositories.products.getLive(entry.productId);
        if (!product) {
          if (mounted.current) onLeave();
          return;
        }
        begin({ ...(await knownStart(product, product.barcode)), ...where, ...(entry.quantity ? { quantity: entry.quantity } : {}) });
        return;
      }
      // add-essentials.md E 4: "Scan its barcode" links the scanned product to the line on save.
      // An id that is no line of this checklist (a stale address, another country's list) links nothing.
      const settingsRow = entry.essentialId ? await repositories.settings.get() : null;
      const lists = settingsRow ? getPreset(settingsRow.countryPresetId) : null;
      const lineId = lists ? linkableLine(entry.essentialId, [...lists.kit, ...lists.essentials]) : null;
      const line = lineId ? { essentialId: lineId } : {};
      const resolved = await off.resolveBarcode(entry.barcode);
      if (!mounted.current) return;
      switch (resolved.kind) {
        case 'invalid':
          onLeave();
          return;
        case 'known':
          begin({
            ...(await knownStart(resolved.product, entry.barcode)),
            ...line,
            ...where,
            ...(entry.quantity ? { quantity: entry.quantity } : {}),
          });
          return;
        case 'foundNew': {
          // §3.7: no live product, so a remembered correction is laid over the cache values.
          const correction = await correctionOf(resolved.cache.barcode);
          if (mounted.current) setScanned({ cache: resolved.cache, correction: correction ?? null });
          begin({
            type: 'start',
            kind: 'foundNew',
            barcode: entry.barcode,
            cache: resolved.cache,
            role: await roleOf(resolved.cache.categoryHint),
            ...(correction ? { correction } : {}),
            ...line,
            ...where,
          });
          return;
        }
        default: {
          const correction = await correctionOf(entry.barcode);
          begin({ type: 'start', kind: resolved.kind, barcode: entry.barcode, ...(correction ? { correction } : {}), ...line, ...where });
        }
      }
    })();

    async function knownStart(product: Product, barcode: Barcode | null): Promise<Extract<AddEvent, { type: 'start' }>> {
      const events = await repositories.stockEvents.listByProduct(product.id);
      const last = events.find((e) => e.type === 'add');
      // The cache holds the listing text the rules read ("6 x 1,5 l"); offline it is still there.
      const looked = product.barcode ? await off.lookup(product.barcode, { cacheOnly: true }) : null;
      const cache = looked?.status === 'found' ? looked.entry : undefined;
      return {
        type: 'start',
        kind: 'known',
        product,
        role: await roleOf(product.categoryId),
        ...(cache ? { cache } : {}),
        ...(barcode ? { barcode } : {}),
        ...(last ? { lastQuantity: Math.abs(last.quantityDelta) } : {}),
      };
    }
  }, [entry, off, repositories, onLeave, waterDefault, tp, lineReady]);

  /* ---------------------------------------------------------------- restart and back leave the flow */
  useEffect(() => {
    if (phase === 'ready' && state.step === 'scan') onLeave();
  }, [phase, state.step, onLeave]);

  /* ---------------------------------------------------------------- save once, on reaching `saved` */
  useEffect(() => {
    if (!needsSave(state) || saving.current) return;
    saving.current = true;
    const before = findLine(state.essentialId);
    lineBefore.current = before ? { have: before.status.have, met: before.met } : null;
    setSaveFailed(false);
    void (async () => {
      try {
        const input = ops.addStockInputFromFlow(state);
        // shopping-list.md SL 8: an add for a shopping line clears the line in the same transaction.
        const lineId = entry.shopping ? lineForSave(entry.shopping, state.productId ?? null, queueRef.current) : null;
        let result: AddResult;
        if (lineId) {
          const withLine = await ops.addStockForLine(input, lineId);
          result = withLine;
          if (mounted.current) setCleared({ lineId, result: withLine.shopping });
        } else result = await ops.addStock(input);
        if (state.kind === 'offline' && state.barcode) {
          // The queued lookup now knows the product it can attach a suggestion to (10.2 rule 5).
          void lookupQueue.enqueue(state.barcode, result.productId);
        }
        if (mounted.current) {
          dispatch({ type: 'saved', result });
          platform.haptic('success');
        }
        const next = await prePermissionFor(notifications, result, state.kind === 'water' ? 'refill' : 'expiry');
        if (next && mounted.current) setAsk(next);
      } catch {
        if (mounted.current) setSaveFailed(true);
      } finally {
        saving.current = false;
      }
    })();
  }, [state, ops, lookupQueue, attempt, notifications, platform, findLine, entry.shopping]);

  /* ---------------------------------------------------------------- the reminder ask (§10.3.5) */
  const answerAsk = useCallback(
    (answer: 'allow' | 'notNow') => {
      setAsk(null);
      void (async () => {
        try {
          await notifications.markPrePermissionShown(answer);
          // "Allow" leads to the system prompt; "Not now" changes nothing else.
          if (answer === 'allow') await notifications.enableReminders();
          else await notifications.reconcile('permissionChange');
        } catch {
          /* the next reconcile catches up */
        }
      })();
    },
    [notifications],
  );
  // Android back on the sheet is "Not now": PrePermissionSheet registers it (useBackClose).

  /* ---------------------------------------------------------------- system back is `back` */
  const latest = useRef({ state, onClose });
  latest.current = { state, onClose };
  useEffect(
    () =>
      platform.onBackButton(() => {
        const { state: s, onClose: close } = latest.current;
        if (s.step === 'saved' && s.result) close();
        else dispatch({ type: 'back' });
        return true;
      }),
    [platform],
  );

  /* ---------------------------------------------------------------- focus follows the question */
  useEffect(() => {
    if (state.step === 'name' || state.step === 'scan') return;
    root.current?.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
  }, [state.step, phase]);

  /* ---------------------------------------------------------------- data for the steps */
  const known = useProduct(state.productId ?? '');
  const productRow = known?.product ?? null;
  const savedProduct = useProduct(state.result?.productId ?? '');
  const category = categories?.find((c) => c.id === state.categoryId);
  const usualLocation = locations?.find((l) => l.id === state.usualLocationId);
  const unitProduct = productRow ?? {
    unit: state.kind === 'water' ? ('container' as const) : (state.presetUnit ?? ('unit' as const)),
    unitLabel: null,
  };

  const quantityText = formatQuantity(state.quantity, unitProduct.unit, unitProduct.unitLabel);
  const shoppingSaved = useShoppingSaved({
    cleared: cleared?.result ?? null,
    lineId: cleared?.lineId ?? null,
    queue,
    unitName: (n: number) => formatQuantity(n, (savedProduct?.product ?? unitProduct).unit, (savedProduct?.product ?? unitProduct).unitLabel),
    onGo: (path) => (onGo ? onGo(path) : onClose()),
    toastHost: toastHost ?? null,
  });
  const helper = useQuantityHelper({
    state,
    quantityText,
    volumeMl: productRow?.volumeMl ?? null,
    perDayMl: readiness?.water.perDay ?? 0,
  });

  const createLocation = useCallback(
    async (name: string) => {
      try {
        return await repositories.locations.create(name);
      } catch {
        return null;
      }
    },
    [repositories],
  );

  const answerUsual = async (answer: 'yes' | 'notNow') => {
    if (answer === 'yes' && state.result && state.locationId) {
      try {
        await repositories.products.update(state.result.productId, { usualLocationId: state.locationId });
      } catch {
        return;
      }
    }
    dispatch({ type: 'answerUsual', answer });
  };

  /* ---------------------------------------------------------------- render */
  const lineTexts = {
    date: (expiry: NonNullable<AddFlowState['expiry']>) => expiryLabel(expiry, today),
    dateOnly: (expiry: NonNullable<AddFlowState['expiry']>) =>
      expiry.type === 'filled' ? dayMonth(expiry.date, today) : expiryLabel(expiry, today),
    quantity: (n: number) => formatQuantity(n, unitProduct.unit, unitProduct.unitLabel),
  };
  const lineChip = (line: { expiry: NonNullable<AddFlowState['expiry']>; quantity: number }) =>
    t('chips.line', { quantity: formatNumber(line.quantity), date: expiryLabel(line.expiry, today) });
  const chipItems: SummaryChipItem[] = summaryChips(state).map((chip) => {
    if (chip.id === 'line' && chip.index !== undefined) {
      const line = state.lines[chip.index];
      const index = chip.index;
      return {
        id: `line-${index}`,
        label: line ? lineChip(line) : '',
        onSelect: () => send({ type: 'editLine', index }),
      };
    }
    if (chip.id === 'quantity' && state.lines.length > 0 && state.expiry) {
      return { id: 'quantity', label: lineChip({ expiry: state.expiry, quantity: state.quantity }), onSelect: () => send({ type: 'jump', to: 'qty' }) };
    }
    const label =
      chip.id === 'name'
        ? state.name
        : chip.id === 'category'
          ? category
            ? categoryName(category)
            : ''
          : chip.id === 'expiry'
            ? state.expiry
              ? expiryLabel(state.expiry, today)
              : ''
            : chip.id === 'quantity'
              ? state.kind === 'water'
                ? t('chips.container', { count: state.quantity, size: litres(state.containerMl) })
                : quantityText
              : (() => {
                  const l = locations?.find((x) => x.id === state.locationId);
                  return l ? locationName(l) : '';
                })();
    return { id: chip.id, label, onSelect: () => send({ type: 'jump', to: chip.jumpTo }) };
  });
  if (state.step === 'name' && state.barcode && (state.kind === 'offline' || state.kind === 'online')) {
    chipItems.push({ id: 'barcode', label: t('name.barcode', { barcode: state.barcode }) });
  }

  /* ---------------------------------------------------------------- the checklist line (E 7) */
  const line = findLine(state.essentialId);
  const lineItem = line?.status.item ?? null;
  const lineLabel = lineItem ? (tp as unknown as (k: string) => string)(lineItem.labelKey) : '';
  const lineCandidates =
    line && lineItem && inventory
      ? linkCandidates(
          lineItem,
          inventory.products,
          inventory.batches,
          line.bag ? { kind: 'bag', bagId: line.bag.id } : { kind: 'home', locations: inventory.locations },
          [lineLabel, englishLabel(lineItem) ?? ''],
          i18n.language,
        )
      : null;
  const canLink = lineCandidates !== null && lineCandidates.inCategory.length + lineCandidates.other.length > 0;
  if (line && lineItem && state.step !== 'name') {
    chipItems.unshift({
      id: 'essential',
      label: lineLabel,
      a11y: t('essential.chip.a11y', { label: lineLabel }),
      icon: <ChecklistGlyph />,
      tint: true,
      onSelect: () => setUnlinkOpen(true),
    });
  }
  const essentialCard =
    line && lineItem
      ? {
          label: lineLabel,
          text: line.bag
            ? t('essential.card.bag', {
                bag: locationName(line.bag),
                needed: formatNumber(line.status.needed),
                have: formatNumber(line.status.have),
              })
            : t('essential.card.home', { needed: formatNumber(line.status.needed), have: formatNumber(line.status.have) }),
          illustrationId: lineItem.illustrationId,
          icon: essentialIcon(lineItem),
          onScan: onScanEssential ? () => onScanEssential(lineItem.id, entry.locationId) : undefined,
          onLink: canLink ? () => setLinkOpen(true) : undefined,
        }
      : undefined;
  const qtyTotal = state.lines.reduce((n, l) => n + l.quantity, 0) + state.quantity;
  const essentialQty =
    line && lineItem && !line.status.met
      ? {
          hint:
            lineItem.perPerson > 0
              ? t('essential.qty.each', { needed: formatNumber(line.status.needed), have: formatNumber(line.status.have) })
              : t('essential.qty.need', { needed: line.status.needed }),
          line: [
            t('essential.qty.line', {
              label: lineLabel,
              before: formatNumber(line.status.have),
              after: formatNumber(line.status.have + qtyTotal),
              needed: formatNumber(line.status.needed),
            }),
            line.status.have + qtyTotal >= line.status.needed ? t('essential.qty.completes') : '',
          ]
            .filter((x) => x !== '')
            .join(' '),
        }
      : line
        ? { hint: null, line: null }
        : undefined;
  const otherLineLabel = (() => {
    const linkedTo = savedProduct?.product.essentialId ?? null;
    if (!state.essentialId || !linkedTo || linkedTo === state.essentialId || !settings) return null;
    const preset = getPreset(settings.countryPresetId);
    const other = [...preset.essentials, ...preset.kit].find((e) => e.id === linkedTo);
    return other ? (tp as unknown as (k: string) => string)(other.labelKey) : null;
  })();
  const next = line ? nextLine(line.statuses, line.status.item.id) : null;
  const essentialSaved =
    line && lineItem
      ? {
          label: lineLabel,
          bag: line.bag,
          before: lineBefore.current?.met ?? line.met,
          after: line.met,
          total: line.total,
          have: line.status.have,
          needed: line.status.needed,
          done: line.status.met,
          other: otherLineLabel,
          next:
            next && line.met < line.total
              ? { id: next.item.id, label: (tp as unknown as (k: string) => string)(next.item.labelKey) }
              : null,
          onAnother: onAddAnotherEssential ? () => onAddAnotherEssential(line.bag?.id ?? undefined) : undefined,
          onNext: onNextEssential ? (id: string) => onNextEssential(id, line.bag?.id ?? entry.locationId) : undefined,
        }
      : null;

  const showNav = ['name', 'cat', 'chk', 'exp', 'day', 'qty', 'loc'].includes(state.step);
  const system = settings?.unitSystem ?? 'metric';
  const checkable = isCheckRole(state.role) && state.kind !== 'water';

  /** §3.7 (artboard 54): "Using your correction · 1.5 L each · Open Food Facts lists 9 L". */
  let foundCorrection: FoundCorrection | null = null;
  if (state.kind === 'foundNew' && state.label?.fromCorrection && isCheckRole(state.role) && scanned.correction) {
    const off = cacheValues(scanned.cache);
    const offSize =
      state.role === 'water'
        ? off.volumeMl !== null
          ? volumeText(off.volumeMl, system)
          : null
        : off.massG !== null
          ? massText(off.massG, system)
          : off.volumeMl !== null
            ? volumeText(off.volumeMl, system)
            : null;
    const mine = draftSizeText(state.label, state.role, system);
    foundCorrection = {
      value: mine,
      checkedOn: scanned.correction.checkedAt ? formatDate(localDateOfInstant(scanned.correction.checkedAt)) : null,
      offValue: offSize !== null && offSize !== mine ? offSize : null,
    };
  }
  const lookupEnabled = settings?.lookupEnabled ?? true;

  const resolving = (
    <SheetBackdrop>
      <p className="mp-add__body" role="status" data-testid="add-resolving">
        {t('resolving')}
      </p>
    </SheetBackdrop>
  );

  let body: JSX.Element | null = null;
  switch (state.step) {
    case 'found':
      // A known product's batches load live; the sheet waits for them rather than flashing.
      body = state.kind === 'known' && known?.product.id !== state.productId ? resolving : (
        <FoundSheet
          kind={state.kind === 'foundNew' ? 'foundNew' : 'known'}
          name={state.name}
          barcode={state.barcode}
          product={productRow}
          category={category}
          usualLocation={usualLocation}
          batchCount={known?.batches.length ?? 0}
          totalQuantity={(known?.batches ?? []).reduce((n, b) => n + b.quantity, 0)}
          brand={productRow?.brand ?? null}
          onNext={() => send({ type: 'next' })}
          onNotThis={() =>
            line && lineItem
              ? send({
                  type: 'start',
                  kind: 'manual',
                  preset: {
                    name: lineLabel,
                    categoryId: lineItem.categoryId,
                    essentialId: lineItem.id,
                    skipExpiry: !lineItem.expires,
                    unit: lineItem.unit,
                  },
                  quantity: startQuantity(line.status),
                  ...(state.presetLocationId ? { locationId: state.presetLocationId } : {}),
                })
              : send({ type: 'start', kind: 'manual' })
          }
          notThisLabel={line && state.kind === 'known' ? t('essential.different') : undefined}
          correction={foundCorrection}
          onCheckDetails={
            checkable && (state.productChecked || state.labelAnswered) ? () => send({ type: 'jump', to: 'chk' }) : undefined
          }
        />
      );
      break;
    case 'chk':
      body = <CheckStep state={state} send={send} system={system} unit={productRow ?? undefined} />;
      break;
    case 'nf':
      body = (
        <NotFoundSheet
          variant={notFoundVariant(state.kind === 'online' ? 'online' : 'offline', online, lookupEnabled)}
          barcode={state.barcode}
          onNext={() => send({ type: 'next' })}
          onScanAgain={() => send({ type: 'restart' })}
          onAddToOff={() => {
            if (state.barcode) void platform.openExternal(`${OFF_PRODUCT_URL}${encodeURIComponent(state.barcode)}`);
          }}
        />
      );
      break;
    case 'saved':
      body =
        state.result && settings && savedProduct?.product.id === state.result.productId ? (
          <SavedStep
            state={state}
            result={state.result}
            product={savedProduct}
            locations={locations ?? []}
            category={category ?? categories?.find((c) => c.id === savedProduct?.product.categoryId)}
            settings={settings}
            readiness={readiness}
            today={today}
            onUsual={(a) => void answerUsual(a)}
            onScanNext={onScanNext}
            onDone={onClose}
            essential={essentialSaved}
            shopping={entry.shopping && cleared ? { notice: shoppingSaved.notice, actions: shoppingSaved.actions } : undefined}
          />
        ) : (
          <div className="mp-add__saving" role={saveFailed ? 'alert' : 'status'} data-testid="add-saving">
            <p>{saveFailed ? t('saved.failed') : t('saved.saving')}</p>
            {saveFailed && (
              <div className="mp-add__actions">
                <button
                  type="button"
                  className="mp-add__btn"
                  onClick={() => setAttempt((n) => n + 1)}
                  data-testid="save-retry"
                >
                  {t('saved.retry')}
                </button>
                <button type="button" className="mp-add__tx" onClick={() => send({ type: 'back' })}>
                  {tc('actions.back')}
                </button>
              </div>
            )}
          </div>
        );
      break;
    case 'name':
      body = <NameStep state={state} send={send} essential={essentialCard} />;
      break;
    case 'cat':
      body = <CategoryStep state={state} send={send} categories={categories ?? []} />;
      break;
    case 'exp':
      body =
        state.kind === 'water' ? (
          <FillStep
            send={send}
            today={today}
            rotationMonths={settings?.waterRotationMonths ?? 6}
            others={state.lines.length > 0}
          />
        ) : (
          <ExpiryStep state={state} send={send} today={today} />
        );
      break;
    case 'day':
      body = <DayStep state={state} send={send} />;
      break;
    case 'qty':
      body = (
        <QuantityStep
          state={state}
          send={send}
          unitText={unitName(unitProduct, state.quantity)}
          helper={helper}
          lineTexts={lineTexts}
          essential={essentialQty}
        />
      );
      break;
    case 'loc':
      body = (
        <LocationStep
          state={state}
          send={send}
          locations={locations ?? []}
          lastUsedLocationId={settings?.lastUsedLocationId ?? null}
          onCreate={createLocation}
        />
      );
      break;
    default:
      body = resolving;
  }

  return (
    <div
      className="mp-add"
      ref={root}
      data-step={state.step}
      data-kind={state.kind ?? ''}
      data-testid="add-flow"
    >
      {showNav && (
        <>
          <div className="mp-add__nav">
            <button type="button" className="mp-add__nb" onClick={() => send({ type: 'back' })} data-testid="add-back">
              <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24">
                <path d="m15 6-6 6 6 6" />
              </svg>
              {t('nav.back')}
            </button>
            {position.current && position.current.total > 0 ? (
              <span className="mp-add__navtitle mp-add__num" data-testid="add-shopping-position">
                {ts('bought.progress', { index: position.current.index, total: position.current.total })}
              </span>
            ) : (
              line && (
                <span className="mp-add__navtitle" data-testid="add-essential-title">
                  {t('essential.title')}
                </span>
              )
            )}
            <button type="button" className="mp-add__nb" onClick={() => send({ type: 'restart' })} data-testid="add-start-over">
              {t('nav.startOver')}
            </button>
          </div>
          {/* add-essentials.md E 7.1: on the first step the line card says it all (artboard 83). */}
          {!(line && state.step === 'name') && <SummaryChips items={chipItems} label={t('chips.a11y')} />}
        </>
      )}
      <div className="mp-add__step" key={state.step === 'day' ? 'exp' : state.step}>
        {body}
      </div>
      {unlinkOpen && (
        <MoreMenu
          title={lineLabel}
          actions={[{ id: 'unlink', label: t('essential.unlink'), run: () => send({ type: 'unlinkEssential' }) }]}
          cancelLabel={tc('actions.cancel')}
          onClose={() => setUnlinkOpen(false)}
        />
      )}
      {linkOpen && lineItem && lineCandidates && (
        <LinkSheet
          label={lineLabel}
          candidates={lineCandidates}
          categories={categories ?? []}
          locations={locations ?? []}
          categoryId={lineItem.categoryId}
          onLink={(candidate) => {
            setLinkOpen(false);
            void (async () => {
              try {
                await linkProduct(repositories.products, candidate.product.id, lineItem.id);
                announceLink({
                  productId: candidate.product.id,
                  message: te('link.toast', { name: candidate.product.name, label: lineLabel }),
                });
                onLeave();
              } catch {
                /* the sheet closes; nothing was written */
              }
            })();
          }}
          onAddNew={() => setLinkOpen(false)}
          onClose={() => setLinkOpen(false)}
        />
      )}
      {entry.shopping && <ShoppingQueueBridge onQueue={setQueue} />}
      {state.step === 'saved' && shoppingSaved.toast}
      {ask && state.step === 'saved' && settings && (
        <PrePermissionSheet
          preview={ask.preview}
          kind={ask.kind}
          settings={settings}
          onAllow={() => answerAsk('allow')}
          onNotNow={() => answerAsk('notNow')}
        />
      )}
    </div>
  );
}

/** The checklist glyph of the line chip (artboard 84). */
function ChecklistGlyph() {
  return (
    <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24">
      <path d="m4 7 1.5 1.5L8 6M4 13l1.5 1.5L8 12M4 19l1.5 1.5L8 18M11 7.5h9M11 13.5h9M11 19.5h9" />
    </svg>
  );
}
