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
import type { AddEvent, AddFlowState, AddResult, Barcode, Id, Product } from '../../../domain/types';
import { getPreset } from '../../../presets';
import { formatQuantity } from '../../../i18n/format';
import { SummaryChips, type SummaryChipItem } from '../../components/SummaryChips';
import { useCategories, useLocations, useSettings } from '../../hooks/useInventory';
import { useOperations, useRepositories } from '../../hooks/useOperations';
import { useOnline } from '../../hooks/useOnline';
import { useProduct } from '../../hooks/useProduct';
import { useReadiness } from '../../hooks/useReadiness';
import { useServices } from '../../hooks/useServices';
import { useToday } from '../../hooks/useToday';
import { categoryName, locationName, unitName } from '../item/format';
import { expiryLabel, litres } from './format';
import { PrePermissionSheet } from '../reminders/PrePermissionSheet';
import { prePermissionFor, type PrePermissionAsk } from './prePermission';
import { SavedStep } from './SavedStep';
import { FoundSheet, NotFoundSheet, notFoundVariant, SheetBackdrop } from './sheets';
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

/** Go-bag G 8.5 rule 2: a bag chosen before the flow starts, and a kit gap row's checklist line. */
interface EntryPreset {
  locationId?: Id;
  essentialId?: string;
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
}

const entryKey = (entry: AddEntry): string =>
  `${entry.type === 'barcode' ? `b:${entry.barcode}` : entry.type === 'product' ? `p:${entry.productId}` : `k:${entry.kind}`}|${entry.locationId ?? ''}|${entry.essentialId ?? ''}`;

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

export function AddFlow({ entry, onLeave, onClose, onScanNext }: AddFlowProps) {
  const { t } = useTranslation('add');
  const { t: tp } = useTranslation('presets');
  const { t: tc } = useTranslation();
  const { off, lookupQueue, platform, notifications } = useServices();
  const repositories = useRepositories();
  const ops = useOperations();
  const today = useToday();
  const online = useOnline();
  const settings = useSettings();
  const categories = useCategories();
  const locations = useLocations();
  const readiness = useReadiness();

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
  const root = useRef<HTMLDivElement>(null);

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
    void (async () => {
      const where = await presetLocation();
      if (entry.type === 'kind') {
        if (entry.kind === 'water') {
          begin({ type: 'start', kind: 'water', defaultName: waterDefault(), ...where });
          return;
        }
        // A kit gap row: the product linked to that line if there is exactly one, else a new one
        // named after the line, in its category and linked to it.
        if (entry.essentialId) {
          const settingsRow = await repositories.settings.get();
          const preset = getPreset(settingsRow.countryPresetId);
          const item = [...preset.kit, ...preset.essentials].find((e) => e.id === entry.essentialId);
          const linked = (await repositories.products.list()).filter((p) => p.essentialId === entry.essentialId);
          if (linked.length === 1 && linked[0]) {
            begin({ ...(await knownStart(linked[0], linked[0].barcode)), ...where });
            return;
          }
          if (item) {
            const name = (tp as unknown as (k: string) => string)(item.labelKey);
            begin({ type: 'start', kind: 'manual', preset: { name, categoryId: item.categoryId, essentialId: item.id }, ...where });
            return;
          }
        }
        begin({ type: 'start', kind: 'manual', ...where });
        return;
      }
      if (entry.type === 'product') {
        const product = await repositories.products.getLive(entry.productId);
        if (!product) {
          if (mounted.current) onLeave();
          return;
        }
        begin({ ...(await knownStart(product, product.barcode)), ...where });
        return;
      }
      const resolved = await off.resolveBarcode(entry.barcode);
      if (!mounted.current) return;
      switch (resolved.kind) {
        case 'invalid':
          onLeave();
          return;
        case 'known':
          begin({ ...(await knownStart(resolved.product, entry.barcode)), ...where });
          return;
        case 'foundNew':
          begin({ type: 'start', kind: 'foundNew', barcode: entry.barcode, cache: resolved.cache, ...where });
          return;
        default:
          begin({ type: 'start', kind: resolved.kind, barcode: entry.barcode, ...where });
      }
    })();

    async function knownStart(product: Product, barcode: Barcode | null): Promise<Extract<AddEvent, { type: 'start' }>> {
      const events = await repositories.stockEvents.listByProduct(product.id);
      const last = events.find((e) => e.type === 'add');
      return {
        type: 'start',
        kind: 'known',
        product,
        ...(barcode ? { barcode } : {}),
        ...(last ? { lastQuantity: Math.abs(last.quantityDelta) } : {}),
      };
    }
  }, [entry, off, repositories, onLeave, waterDefault, tp]);

  /* ---------------------------------------------------------------- restart and back leave the flow */
  useEffect(() => {
    if (phase === 'ready' && state.step === 'scan') onLeave();
  }, [phase, state.step, onLeave]);

  /* ---------------------------------------------------------------- save once, on reaching `saved` */
  useEffect(() => {
    if (!needsSave(state) || saving.current) return;
    saving.current = true;
    setSaveFailed(false);
    void (async () => {
      try {
        const input = ops.addStockInputFromFlow(state);
        const result: AddResult = await ops.addStock(input);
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
  }, [state, ops, lookupQueue, attempt, notifications, platform]);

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
  const unitProduct = productRow ?? { unit: state.kind === 'water' ? ('container' as const) : ('unit' as const), unitLabel: null };

  const quantityText = formatQuantity(state.quantity, unitProduct.unit, unitProduct.unitLabel);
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
  const chipItems: SummaryChipItem[] = summaryChips(state).map((chip) => {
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

  const showNav = ['name', 'cat', 'exp', 'day', 'qty', 'loc'].includes(state.step);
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
          onNotThis={() => send({ type: 'start', kind: 'manual' })}
        />
      );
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
      body = <NameStep state={state} send={send} />;
      break;
    case 'cat':
      body = <CategoryStep state={state} send={send} categories={categories ?? []} />;
      break;
    case 'exp':
      body =
        state.kind === 'water' ? (
          <FillStep send={send} today={today} rotationMonths={settings?.waterRotationMonths ?? 6} />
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
            <button type="button" className="mp-add__nb" onClick={() => send({ type: 'restart' })} data-testid="add-start-over">
              {t('nav.startOver')}
            </button>
          </div>
          <SummaryChips items={chipItems} label={t('chips.a11y')} />
        </>
      )}
      <div className="mp-add__step" key={state.step === 'day' ? 'exp' : state.step}>
        {body}
      </div>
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
