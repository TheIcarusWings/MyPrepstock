// SPDX-License-Identifier: GPL-3.0-only
// The Filter sheet (Inventory artboard note): Location, Sort (name, earliest expiry, recently
// added), "To complete only" and "Checklist items only". Changes apply at once; Done closes the sheet.
import { IonButton, IonButtons, IonContent, IonHeader, IonModal, IonTitle, IonToolbar } from '@ionic/react';
import { useTranslation } from 'react-i18next';
import type { Id, Location } from '../../../domain/types';
import { InvIcon } from './icons';
import type { Filters, SortKey } from './model';
import { displayName } from './names';

const SORTS: readonly SortKey[] = ['name', 'expiry', 'added'];

export interface FilterSheetProps {
  open: boolean;
  onClose: () => void;
  filters: Filters;
  locations: readonly Location[];
  onChange: (patch: Partial<Filters>) => void;
}

function Option({
  label,
  selected,
  onSelect,
  testId,
}: {
  label: string;
  selected: boolean;
  onSelect: () => void;
  testId?: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      className="mp-inv-opt"
      data-testid={testId}
      onClick={onSelect}
    >
      <span className="mp-inv-opt-label">{label}</span>
      {selected && <InvIcon name="check" size={20} />}
    </button>
  );
}

function Switch({
  id,
  label,
  checked,
  onToggle,
  testId,
}: {
  id: string;
  label: string;
  checked: boolean;
  onToggle: () => void;
  testId: string;
}) {
  return (
    <div className="mp-inv-opt mp-inv-opt--switch">
      <span className="mp-inv-opt-label" id={id}>
        {label}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={id}
        className="mp-inv-switch"
        data-testid={testId}
        onClick={onToggle}
      >
        <span />
      </button>
    </div>
  );
}

export function FilterSheet({ open, onClose, filters, locations, onChange }: FilterSheetProps) {
  const { t } = useTranslation('inventory');
  const { t: tc } = useTranslation();
  const setLocation = (id: Id | null) => onChange({ locationId: id });

  return (
    <IonModal
      isOpen={open}
      onDidDismiss={onClose}
      // Opens full height: every switch ("Not checked yet" too, label-check.md §3.6) is in reach.
      initialBreakpoint={1}
      breakpoints={[0, 0.8, 1]}
      className="mp-inv-sheet"
      data-testid="filter-sheet"
    >
      <IonHeader>
        <IonToolbar>
          <IonTitle>{t('filter.title')}</IonTitle>
          <IonButtons slot="end">
            <IonButton onClick={onClose} data-testid="filter-done">
              {tc('actions.done')}
            </IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent>
        <div className="mp-inv-sheet-body">
          <h3 className="mp-inv-sheet-sec">{t('filter.location')}</h3>
          <div className="mp-inv-card" role="radiogroup" aria-label={t('filter.location')}>
            <Option
              label={t('filter.allLocations')}
              selected={filters.locationId === null}
              onSelect={() => setLocation(null)}
              testId="filter-location-all"
            />
            {locations.map((location) => (
              <Option
                key={location.id}
                label={displayName('locations', location)}
                selected={filters.locationId === location.id}
                onSelect={() => setLocation(location.id)}
                testId={`filter-location-${location.id}`}
              />
            ))}
          </div>

          <h3 className="mp-inv-sheet-sec">{t('filter.sort')}</h3>
          <div className="mp-inv-card" role="radiogroup" aria-label={t('filter.sort')}>
            {SORTS.map((sort) => (
              <Option
                key={sort}
                label={t(`sort.${sort}`)}
                selected={filters.sort === sort}
                onSelect={() => onChange({ sort })}
                testId={`filter-sort-${sort}`}
              />
            ))}
          </div>

          <div className="mp-inv-card mp-inv-card--gap">
            <Switch
              id="mp-inv-tocomplete-label"
              label={t('filter.toComplete')}
              checked={filters.toComplete}
              onToggle={() => onChange({ toComplete: !filters.toComplete })}
              testId="filter-to-complete"
            />
            <Switch
              id="mp-inv-checklist-label"
              label={t('filter.checklist')}
              checked={filters.checklist}
              onToggle={() => onChange({ checklist: !filters.checklist })}
              testId="filter-checklist"
            />
            <Switch
              id="mp-inv-notchecked-label"
              label={t('filter.notChecked')}
              checked={filters.notChecked}
              onToggle={() => onChange({ notChecked: !filters.notChecked })}
              testId="filter-not-checked"
            />
          </div>
        </div>
      </IonContent>
    </IonModal>
  );
}
