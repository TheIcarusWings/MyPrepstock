// SPDX-License-Identifier: GPL-3.0-only
// Edit item: every field of docs/architecture.md 4.6 the user can change, checked with
// domain/validation.ts before anything is written (the write path checks again). A barcode that
// belongs to another product is E4: "This barcode belongs to <name>" with a link to it. A storage
// error (E11) leaves the form as it is. Save always ends in one of three states: saved (the sheet
// closes), a visible message on the offending field (focused and scrolled to), or the user cancels.
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonModal,
  IonTitle,
  IonToolbar,
} from '@ionic/react';
import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { editNumbers } from '../../../domain/labelCheck';
import { needsDetailsFlag } from '../../../domain/product';
import { parseDecimalInput, parseMassInput, parseVolumeInput } from '../../../domain/units';
import { unitSymbol } from '../../../i18n/format';
import { ValidationError, validateProduct } from '../../../domain/validation';
import { getPreset } from '../../../presets';
import type {
  Category,
  Id,
  KcalBasis,
  Location,
  PetType,
  Product,
  Settings,
  UnitId,
} from '../../../domain/types';
import { useRepositories } from '../../hooks/useOperations';
import { categoryName, locationName, unitName } from './format';
import { essentialLabel } from './DetailsGroup';
import { Field } from './Field';

/**
 * The Save button is in the sheet's navigation bar, outside the form. It calls the form's save
 * directly: `HTMLFormElement.requestSubmit` is missing before iOS 16 (the app supports iOS 15),
 * where calling it threw and Save did nothing.
 */
const FORM_ID = 'item-edit-form';

/** The fields "Not counted" can take the user straight to. */
export type EditFocus = 'massG' | 'volumeMl' | 'kcalPerUnit';

/** Focuses a control of the form by a selector and scrolls it into the middle of the sheet. */
function focusControl(root: ParentNode | null, selector: string): boolean {
  const el = root?.querySelector<HTMLElement>(selector);
  if (!el) return false;
  el.focus({ preventScroll: true });
  el.scrollIntoView?.({ block: 'center' });
  return true;
}

const UNITS: readonly UnitId[] = [
  'unit', 'bottle', 'can', 'carton', 'pack', 'jar', 'bar', 'bag', 'box',
  'tablet', 'kit', 'cartridge', 'battery', 'roll', 'container', 'custom',
];
const PET_TYPES: readonly PetType[] = ['dog', 'cat', 'other'];

type Errors = Partial<Record<string, string>>;

interface Form {
  name: string;
  brand: string;
  barcode: string;
  categoryId: Id;
  unit: UnitId;
  unitLabel: string;
  volume: string;
  mass: string;
  kcalPerUnit: string;
  kcalPer100: string;
  kcalBasis: '' | KcalBasis;
  usualLocationId: string;
  petType: '' | PetType;
  essentialId: string;
  notes: string;
}

/** "1500 ml" becomes "1.5 L" so the field reads like the label; anything else stays in ml. */
function volumeInput(ml: number | null): string {
  if (ml === null) return '';
  return ml >= 1000 && ml % 10 === 0 ? `${ml / 1000} ${unitSymbol('L')}` : `${ml} ${unitSymbol('ml')}`;
}

function massInput(g: number | null): string {
  if (g === null) return '';
  return g >= 1000 && g % 10 === 0 ? `${g / 1000} ${unitSymbol('kg')}` : `${g} ${unitSymbol('g')}`;
}

function toForm(p: Product): Form {
  return {
    name: p.name,
    brand: p.brand ?? '',
    barcode: p.barcode ?? '',
    categoryId: p.categoryId,
    unit: p.unit,
    unitLabel: p.unitLabel ?? '',
    volume: volumeInput(p.volumeMl),
    mass: massInput(p.massG),
    kcalPerUnit: p.kcalPerUnit === null ? '' : String(p.kcalPerUnit),
    kcalPer100: p.kcalPer100 === null ? '' : String(p.kcalPer100),
    kcalBasis: p.kcalBasis ?? '',
    usualLocationId: p.usualLocationId ?? '',
    petType: p.petType ?? '',
    essentialId: p.essentialId ?? '',
    notes: p.notes ?? '',
  };
}

const orNull = (s: string): string | null => (s.trim() === '' ? null : s.trim());

/** Inline messages by the field `validateProduct` names. */
const FIELD_KEYS = [
  'name', 'brand', 'barcode', 'unitLabel', 'volumeMl', 'massG', 'kcalPerUnit', 'kcalPer100', 'kcalBasis', 'notes',
] as const;
/** Fields with a control but no message of their own: they show "Check this field." under it. */
const GENERIC_FIELDS = ['categoryId', 'unit', 'usualLocationId'] as const;

export function EditProductSheet({
  open,
  product,
  categories,
  locations,
  products,
  settings,
  onClose,
  onSaved,
  onOpenProduct,
  stock,
  onDelete,
  focus = null,
}: {
  open: boolean;
  product: Product;
  categories: readonly Category[];
  locations: readonly Location[];
  /** Live products, to find who owns a barcode (E4). */
  products: readonly Product[];
  settings: Settings;
  onClose(): void;
  onSaved(): void;
  onOpenProduct(id: Id): void;
  /** What "Delete item" says goes: the number of live batches and their quantity as text. */
  stock: { batches: number; quantity: string };
  /**
   * "Delete" was confirmed. The sheet only asks: the screen closes it first, then deletes (a sheet
   * that is torn down while open would leave the page behind it hidden from assistive technology).
   */
  onDelete(): void;
  /** The field to focus when the sheet opens ("Add the weight to count it"). */
  focus?: EditFocus | null;
}) {
  const { t } = useTranslation('item');
  const { t: tc } = useTranslation();
  const saveRef = useRef<(() => void) | null>(null);
  const formRoot = useRef<HTMLDivElement>(null);
  return (
    <IonModal
      isOpen={open}
      onDidDismiss={onClose}
      onDidPresent={() => {
        if (focus) focusControl(formRoot.current, `[data-field="${focus}"]`);
      }}
      initialBreakpoint={1}
      breakpoints={[0, 1]}
      className="mp-item-sheet"
      data-testid="edit-sheet"
    >
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonButton onClick={onClose}>{tc('actions.cancel')}</IonButton>
          </IonButtons>
          <IonTitle>{t('editSheet.title')}</IonTitle>
          <IonButtons slot="end">
            <IonButton
              strong
              onClick={() => saveRef.current?.()}
              data-testid="edit-save"
            >
              {t('editSheet.save')}
            </IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent>
        <div ref={formRoot}>
          {open && (
            <EditForm
              saveRef={saveRef}
              focus={focus}
              product={product}
              categories={categories}
              locations={locations}
              products={products}
              settings={settings}
              onSaved={onSaved}
              onOpenProduct={onOpenProduct}
              stock={stock}
              onDelete={onDelete}
            />
          )}
        </div>
      </IonContent>
    </IonModal>
  );
}

function EditForm({
  saveRef,
  focus,
  product,
  categories,
  locations,
  products,
  settings,
  onSaved,
  onOpenProduct,
  stock,
  onDelete,
}: {
  saveRef: MutableRefObject<(() => void) | null>;
  focus: EditFocus | null;
  product: Product;
  categories: readonly Category[];
  locations: readonly Location[];
  products: readonly Product[];
  settings: Settings;
  onSaved(): void;
  onOpenProduct(id: Id): void;
  stock: { batches: number; quantity: string };
  onDelete(): void;
}) {
  const { t } = useTranslation('item');
  const repositories = useRepositories();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const keepRef = useRef<HTMLButtonElement>(null);
  const deleteRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [form, setForm] = useState<Form>(() => toForm(product));
  const [errors, setErrors] = useState<Errors>({});
  const [owner, setOwner] = useState<Product | null>(null);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  /** Bumped after a failed Save: the first message is then focused and scrolled to. */
  const [shown, setShown] = useState(0);

  useEffect(() => {
    if (shown === 0) return;
    const root = formRef.current;
    if (!focusControl(root, '[aria-invalid="true"]')) {
      root?.querySelector('[data-testid="save-error"]')?.scrollIntoView?.({ block: 'center' });
    }
  }, [shown]);

  // Opened from "Not counted yet": the missing field, once the sheet's content has settled (Ionic
  // focuses it again when the sheet is fully up).
  useEffect(() => {
    if (!focus) return undefined;
    const timer = setTimeout(() => focusControl(formRef.current, `[data-field="${focus}"]`), 0);
    return () => clearTimeout(timer);
  }, [focus]);

  const refocusDelete = useRef(false);
  const cancelDelete = () => {
    refocusDelete.current = true;
    setConfirmDelete(false);
  };
  // The confirm opens on its safe choice, and Escape closes only the confirm (not the sheet);
  // focus goes back to the button that opened it.
  useEffect(() => {
    if (!confirmDelete) return undefined;
    keepRef.current?.focus();
    const el = confirmRef.current;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      cancelDelete();
    };
    el?.addEventListener('keydown', onKey);
    return () => el?.removeEventListener('keydown', onKey);
  }, [confirmDelete]);
  useEffect(() => {
    if (confirmDelete || !refocusDelete.current) return;
    refocusDelete.current = false;
    deleteRef.current?.focus();
  }, [confirmDelete]);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }));

  const removeItem = () => {
    if (busy) return;
    setBusy(true);
    onDelete();
  };
  const selfFilled = product.kind === 'waterContainer';
  const category = categories.find((c) => c.id === form.categoryId);
  const role = category?.role ?? 'other';
  const essentials = getPreset(settings.countryPresetId).essentials;

  const save = async () => {
    if (busy) return;
    try {
      await attempt();
    } catch {
      // Nothing may leave the sheet stuck without a word, an unexpected error included.
      setBusy(false);
      setSaveError(t('toast.saveFailed'));
      setShown((n) => n + 1);
    }
  };
  saveRef.current = () => void save();

  const attempt = async () => {
    const next: Errors = {};
    let volumeMl: number | null = null;
    if (form.volume.trim() !== '') {
      volumeMl = parseVolumeInput(form.volume);
      if (volumeMl === null) next['volumeMl'] = t('editSheet.error.volumeMl');
    }
    let massG: number | null = null;
    if (form.mass.trim() !== '') {
      massG = parseMassInput(form.mass);
      if (massG === null) next['massG'] = t('editSheet.error.massG');
    }
    // Either decimal mark: an iPhone set to Portuguese types "5,9" on the decimal pad.
    let kcalPerUnit: number | null = null;
    if (form.kcalPerUnit.trim() !== '') {
      const n = parseDecimalInput(form.kcalPerUnit, 'kcal');
      if (n === null) next['kcalPerUnit'] = t('editSheet.error.kcalPerUnit');
      else kcalPerUnit = Math.round(n);
    }
    let kcalPer100: number | null = null;
    if (form.kcalPer100.trim() !== '') {
      const n = parseDecimalInput(form.kcalPer100, 'kcal');
      if (n === null) next['kcalPer100'] = t('editSheet.error.kcalPer100');
      else kcalPer100 = Math.round(n * 10) / 10;
    }

    const name = form.name.trim();
    const barcode = orNull(form.barcode);
    // label-check.md §3.4: a size or energy changed here is "typed on this phone".
    const { next: candidate } = editNumbers(product, {
      name,
      brand: orNull(form.brand),
      barcode: selfFilled ? null : barcode,
      categoryId: selfFilled ? product.categoryId : form.categoryId,
      unit: selfFilled ? product.unit : form.unit,
      unitLabel: form.unit === 'custom' && !selfFilled ? orNull(form.unitLabel) : null,
      volumeMl,
      massG,
      kcalPerUnit,
      kcalPer100,
      kcalBasis: kcalPer100 === null ? null : form.kcalBasis === '' ? null : form.kcalBasis,
      usualLocationId: orNull(form.usualLocationId),
      petType: role === 'petFood' ? (form.petType === '' ? null : form.petType) : null,
      essentialId: orNull(form.essentialId),
      notes: orNull(form.notes),
      // A name the user changed is no longer Open Food Facts' (4.6 `source`).
      source: product.source === 'off' && name !== product.name ? 'manual' : product.source,
      // The suggestion belongs to the barcode it was found for.
      suggestionState:
        product.suggestionState === 'available' && barcode !== product.barcode
          ? 'none'
          : product.suggestionState,
    } as Partial<Product>);
    candidate.needsDetails = needsDetailsFlag(candidate, category ?? { role: 'other' });

    // `validateProduct` stops at the first problem, so each group of fields is checked on its own
    // (against the unchanged product) to show every message at once; then the whole candidate
    // is checked for rules that span fields.
    let nextOwner: Product | null = null;
    let formError: string | null = null;
    const ctx = { category: category ?? undefined, others: products };
    const report = (error: unknown) => {
      if (!(error instanceof ValidationError)) throw error;
      const field = error.field;
      if (next[field]) return;
      if (field === 'barcode' && error.rule.startsWith('unique')) {
        nextOwner = products.find((p) => p.id !== product.id && p.barcode === candidate.barcode) ?? null;
        next['barcode'] = t('editSheet.error.barcodeUsed', { name: nextOwner?.name ?? '' });
      } else if ((FIELD_KEYS as readonly string[]).includes(field)) {
        next[field] = t(`editSheet.error.${field as (typeof FIELD_KEYS)[number]}`);
      } else if ((GENERIC_FIELDS as readonly string[]).includes(field)) {
        next[field] = t('editSheet.error.generic');
      } else {
        // A rule with no control on the form: the message goes at the top, which is scrolled to.
        formError = t('toast.saveFailed');
      }
    };
    const groups: Partial<Product>[] = [
      { name: candidate.name },
      { brand: candidate.brand },
      { barcode: candidate.barcode },
      { unit: candidate.unit, unitLabel: candidate.unitLabel },
      { volumeMl: candidate.volumeMl },
      { massG: candidate.massG },
      { kcalPerUnit: candidate.kcalPerUnit },
      { kcalPer100: candidate.kcalPer100, kcalBasis: candidate.kcalBasis },
      { notes: candidate.notes },
    ];
    for (const group of groups) {
      const probe: Product = editNumbers(product, group).next;
      probe.needsDetails = needsDetailsFlag(probe, category ?? { role: 'other' });
      try {
        validateProduct(probe, ctx);
      } catch (error) {
        report(error);
      }
    }
    if (Object.keys(next).length === 0) {
      try {
        validateProduct(candidate, ctx);
      } catch (error) {
        report(error);
      }
    }
    setOwner(nextOwner);
    setErrors(next);
    setSaveError(formError);
    if (Object.keys(next).length > 0 || formError !== null) {
      setShown((n) => n + 1);
      return;
    }

    setBusy(true);
    try {
      await repositories.products.update(product.id, {
        name: candidate.name,
        brand: candidate.brand,
        barcode: candidate.barcode,
        categoryId: candidate.categoryId,
        unit: candidate.unit,
        unitLabel: candidate.unitLabel,
        volumeMl: candidate.volumeMl,
        massG: candidate.massG,
        kcalPerUnit: candidate.kcalPerUnit,
        kcalPer100: candidate.kcalPer100,
        kcalBasis: candidate.kcalBasis,
        usualLocationId: candidate.usualLocationId,
        petType: candidate.petType,
        essentialId: candidate.essentialId,
        notes: candidate.notes,
        source: candidate.source,
        suggestionState: candidate.suggestionState,
      });
      onSaved();
    } catch (error) {
      // The write path checks again (live category, live usual place): its message goes on the
      // field. E11 (storage): the form keeps its values; the sheet covers the page, so the message
      // is here.
      if (error instanceof ValidationError) report(error);
      setErrors({ ...next });
      setSaveError(Object.keys(next).length > 0 ? formError : t('toast.saveFailed'));
      setShown((n) => n + 1);
    } finally {
      setBusy(false);
    }
  };

  // "389 kcal per 100 g" and no weight: the kcal are there, the size is what is missing (§8.2).
  let sizeHint: string | undefined;
  if (role === 'food' && form.kcalPer100.trim() !== '' && form.kcalPerUnit.trim() === '') {
    if (form.kcalBasis === 'g' && form.mass.trim() === '') sizeHint = t('editSheet.needsSize.mass');
    if (form.kcalBasis === 'ml' && form.volume.trim() === '') sizeHint = t('editSheet.needsSize.volume');
  }

  return (
    <form
      ref={formRef}
      id={FORM_ID}
      className="mp-item__form"
      noValidate
      aria-busy={busy}
      data-testid="edit-form"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      {saveError && (
        <p className="mp-item__error mp-item__error--box" role="alert" data-testid="save-error">
          {saveError}
        </p>
      )}

      <Field label={t('editSheet.name')} error={errors['name']}>
        {(p) => (
          <input
            {...p}
            className="mp-item__input"
            value={form.name}
            maxLength={200}
            autoComplete="off"
            onChange={(e) => set('name', e.target.value)}
          />
        )}
      </Field>

      <Field label={t('editSheet.brand')} error={errors['brand']}>
        {(p) => (
          <input
            {...p}
            className="mp-item__input"
            value={form.brand}
            autoComplete="off"
            onChange={(e) => set('brand', e.target.value)}
          />
        )}
      </Field>

      {!selfFilled && (
        <Field label={t('editSheet.barcode')} error={errors['barcode']}>
          {(p) => (
            <>
              <input
                {...p}
                className="mp-item__input mp-item__num"
                inputMode="numeric"
                autoComplete="off"
                value={form.barcode}
                onChange={(e) => set('barcode', e.target.value)}
              />
              {owner && (
                <button
                  type="button"
                  className="mp-item__link mp-item__link--block"
                  onClick={() => onOpenProduct(owner.id)}
                >
                  {t('editSheet.error.barcodeUsedLink', { name: owner.name })}
                </button>
              )}
            </>
          )}
        </Field>
      )}

      {selfFilled ? (
        <div className="mp-item__field">
          <span className="mp-item__label">{t('editSheet.kind')}</span>
          <span className="mp-item__static">{t('editSheet.kindValue.waterContainer')}</span>
        </div>
      ) : (
        <>
          <Field label={t('editSheet.category')} error={errors['categoryId']}>
            {(p) => (
              <select
                {...p}
                className="mp-item__input"
                value={form.categoryId}
                onChange={(e) => set('categoryId', e.target.value)}
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {categoryName(c)}
                  </option>
                ))}
              </select>
            )}
          </Field>

          <Field label={t('editSheet.unit')} error={errors['unit']}>
            {(p) => (
              <select
                {...p}
                className="mp-item__input"
                value={form.unit}
                onChange={(e) => set('unit', e.target.value as UnitId)}
              >
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u === 'custom' ? '…' : unitName({ unit: u, unitLabel: null }, 1)}
                  </option>
                ))}
              </select>
            )}
          </Field>

          {form.unit === 'custom' && (
            <Field label={t('editSheet.unitLabel')} error={errors['unitLabel']}>
              {(p) => (
                <input
                  {...p}
                  className="mp-item__input"
                  value={form.unitLabel}
                  onChange={(e) => set('unitLabel', e.target.value)}
                />
              )}
            </Field>
          )}
        </>
      )}

      <Field label={t('editSheet.volume')} hint={t('editSheet.volumeHint')} error={errors['volumeMl']}>
        {(p) => (
          <input
            {...p}
            className="mp-item__input mp-item__num"
            data-field="volumeMl"
            value={form.volume}
            autoComplete="off"
            onChange={(e) => set('volume', e.target.value)}
          />
        )}
      </Field>

      <Field label={t('editSheet.mass')} hint={t('editSheet.massHint')} error={errors['massG']}>
        {(p) => (
          <input
            {...p}
            className="mp-item__input mp-item__num"
            data-field="massG"
            value={form.mass}
            autoComplete="off"
            onChange={(e) => set('mass', e.target.value)}
          />
        )}
      </Field>

      <Field label={t('editSheet.kcalPerUnit')} error={errors['kcalPerUnit']}>
        {(p) => (
          <input
            {...p}
            className="mp-item__input mp-item__num"
            data-field="kcalPerUnit"
            inputMode="decimal"
            value={form.kcalPerUnit}
            onChange={(e) => set('kcalPerUnit', e.target.value)}
          />
        )}
      </Field>

      <Field label={t('editSheet.kcalPer100')} hint={sizeHint} error={errors['kcalPer100']}>
        {(p) => (
          <input
            {...p}
            className="mp-item__input mp-item__num"
            inputMode="decimal"
            value={form.kcalPer100}
            onChange={(e) => set('kcalPer100', e.target.value)}
          />
        )}
      </Field>

      <Field label={t('editSheet.kcalBasis')} error={errors['kcalBasis']}>
        {(p) => (
          <select
            {...p}
            className="mp-item__input"
            value={form.kcalBasis}
            onChange={(e) => set('kcalBasis', e.target.value as '' | KcalBasis)}
          >
            <option value="">–</option>
            <option value="g">{unitSymbol('g')}</option>
            <option value="ml">{unitSymbol('ml')}</option>
          </select>
        )}
      </Field>

      <Field label={t('editSheet.usualPlace')} error={errors['usualLocationId']}>
        {(p) => (
          <select
            {...p}
            className="mp-item__input"
            value={form.usualLocationId}
            onChange={(e) => set('usualLocationId', e.target.value)}
          >
            <option value="">{t('editSheet.noUsualPlace')}</option>
            {locations.map((l) => (
              <option key={l.id} value={l.id}>
                {locationName(l)}
              </option>
            ))}
          </select>
        )}
      </Field>

      {role === 'petFood' && (
        <Field label={t('editSheet.petType')}>
          {(p) => (
            <select
              {...p}
              className="mp-item__input"
              value={form.petType}
              onChange={(e) => set('petType', e.target.value as '' | PetType)}
            >
              <option value="">{t('editSheet.petTypeAny')}</option>
              {PET_TYPES.map((type) => (
                <option key={type} value={type}>
                  {t(`editSheet.pet.${type}`)}
                </option>
              ))}
            </select>
          )}
        </Field>
      )}

      <Field label={t('editSheet.checklistItem')}>
        {(p) => (
          <select
            {...p}
            className="mp-item__input"
            value={form.essentialId}
            onChange={(e) => set('essentialId', e.target.value)}
          >
            <option value="">{t('editSheet.noChecklistItem')}</option>
            {product.essentialId !== null && !essentials.some((i) => i.id === product.essentialId) && (
              <option value={product.essentialId}>{product.essentialId}</option>
            )}
            {essentials.map((i) => (
              <option key={i.id} value={i.id}>
                {essentialLabel(settings.countryPresetId, i.id)}
              </option>
            ))}
          </select>
        )}
      </Field>

      <Field label={t('editSheet.notes')} error={errors['notes']}>
        {(p) => (
          <textarea
            {...p}
            className="mp-item__input mp-item__textarea"
            rows={3}
            value={form.notes}
            onChange={(e) => set('notes', e.target.value)}
          />
        )}
      </Field>

      {confirmDelete ? (
        <div
          ref={confirmRef}
          className="mp-item__confirm"
          role="alertdialog"
          aria-labelledby="item-delete-confirm"
          data-testid="item-delete-confirm"
        >
          <p id="item-delete-confirm">
            {stock.batches > 0
              ? t('editSheet.delete.confirm', { name: product.name, batches: stock.batches, quantity: stock.quantity })
              : t('editSheet.delete.confirmEmpty', { name: product.name })}
          </p>
          <div className="mp-item__inline">
            <button
              type="button"
              ref={keepRef}
              className="mp-item__btn mp-item__btn--tonal mp-item__grow"
              onClick={cancelDelete}
              data-testid="item-delete-keep"
            >
              {t('editSheet.delete.keep')}
            </button>
            <button
              type="button"
              className="mp-item__btn mp-item__btn--danger mp-item__grow"
              disabled={busy}
              onClick={removeItem}
              data-testid="item-delete-yes"
            >
              {t('editSheet.delete.yes')}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          ref={deleteRef}
          className="mp-item__btn mp-item__btn--text mp-item__btn--danger-text"
          onClick={() => setConfirmDelete(true)}
          data-testid="item-delete"
        >
          {t('editSheet.delete.action')}
        </button>
      )}
    </form>
  );
}
