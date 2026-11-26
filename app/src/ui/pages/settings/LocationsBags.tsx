// SPDX-License-Identifier: GPL-3.0-only
// Settings › Locations and go-bags (docs/design/go-bag.md G 8.3, artboard 33) and the location
// editor, which is Bag setup for a bag (G 8.2, G 8.9; artboards 34, 36, 73, 74): name, kept in, the
// "This is a go-bag" switch and, while it is on, type, who it's for with Include pets, target with
// the live needs card, kit checklist, home cover and the read-only weight; "Stop using as a go-bag"
// and Delete. Every save is one `saveLocation` (one change-log row). Deleting a location with
// batches offers "Move its N batches to…" first (E7).
import { IonButtons, IonContent, IonHeader, IonPage, IonTitle, IonToolbar, useIonRouter } from '@ionic/react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { bagUnit, computeBagReadiness, countsTowardHomeDefault, liveBags } from '../../../domain/bag';
import type { BagChecklist, BagType, Location } from '../../../domain/types';
import { formatList, formatMass, formatNumber, formatVolume } from '../../../i18n/format';
import { getPreset } from '../../../presets';
import { locationEditPath, NEW_BAG_PATH, ROUTES } from '../../../routes';
import { bagTargetText, formatWeight } from '../../components/bagText';
import { Icon } from '../../components/Icon';
import { ScopeControl } from '../../components/ScopeControl';
import { Stepper } from '../../components/Stepper';
import { useInventory } from '../../hooks/useInventory';
import { useOperations, useRepositories } from '../../hooks/useOperations';
import { setScope } from '../../hooks/useScope';
import { useServices } from '../../hooks/useServices';
import { useToday } from '../../hooks/useToday';
import { getAppMode } from '../../theme/mode';
import { locationName } from '../item/format';
import { ChoiceSheet } from '../onboarding/ChoiceSheet';
import { BackGlyph, ChevronGlyph, PlusGlyph } from '../onboarding/icons';
import { checkName } from './NamedList';
import { DialogButton, Foot, Group, Overlay, Row, Section, SettingsFrame, Switch } from './parts';
import './bagSetup.css';

/* ------------------------------------------------------------------ Settings › Locations (G 8.3) */

export function LocationsPage() {
  const { t } = useTranslation(['settings', 'common']);
  const inventory = useInventory();
  const router = useIonRouter();
  const md = getAppMode() === 'md';
  const locations = useMemo(
    () => (inventory?.locations ?? []).slice().sort((a, b) => a.sortOrder - b.sortOrder || (a.id < b.id ? -1 : 1)),
    [inventory],
  );
  const batchCount = (id: string) => (inventory?.batches ?? []).filter((b) => b.locationId === id).length;
  const home = locations.filter((l) => !l.isBag);
  const bags = liveBags(locations);
  const household = inventory?.household;

  const bagSummary = (bag: Location) => {
    const n = batchCount(bag.id);
    const people = bag.people ?? (household ? { adults: household.adults, children: household.children } : { adults: 0, children: 0 });
    const parts = [
      t(bag.bagType === 'car' ? 'common:bag.type.car' : 'common:bag.type.home'),
      n === 0 ? t('settings:locations.nothingPacked') : t('settings:locations.batches', { count: n }),
      t('settings:locations.forPeople', { target: bagTargetText(bag.targetHours), count: people.adults + people.children }),
      bag.keptIn ? t('settings:locations.keptIn', { place: bag.keptIn }) : null,
      bag.countsTowardHome ? null : t('settings:locations.notCounted'),
    ];
    return parts.filter((x): x is string => x !== null).join(' · ');
  };

  return (
    <SettingsFrame testId="page-settings-locations" title={t('settings:locations.title')} back>
      <p className="mp-onb-foot mp-bagset__sub">{t('settings:locations.sub')}</p>
      <Section title={t('settings:locations.atHome')}>
        <Group testId="locations-home">
          {home.map((l) => (
            <Row
              key={l.id}
              icon="locations"
              title={locationName(l)}
              value={t('settings:locations.batches', { count: batchCount(l.id) })}
              valueRight
              testId={`location-${l.id}`}
              onClick={() => router.push(locationEditPath(l.id))}
            />
          ))}
          <button type="button" className="mp-onb-row mp-set-row mp-bagset__add" data-testid="add-location" onClick={() => router.push(locationEditPath('new'))}>
            <PlusGlyph />
            <span className="mp-onb-t">{t('settings:locations.add')}</span>
          </button>
        </Group>
      </Section>
      <Section title={t('settings:locations.bags')}>
        <Group testId="locations-bags">
          {bags.map((b) => (
            <button
              key={b.id}
              type="button"
              className="mp-onb-row mp-set-row mp-bagset__bagrow"
              data-testid={`location-${b.id}`}
              onClick={() => router.push(locationEditPath(b.id))}
            >
              <span className="mp-set-ic">
                <Icon name="bag" size={md ? 24 : 18} />
              </span>
              <span className="mp-onb-g">
                <span className="mp-onb-t">{locationName(b)}</span>
                <span className="mp-onb-d mp-onb-num">{bagSummary(b)}</span>
              </span>
              {!md && (
                <span className="mp-onb-ch">
                  <ChevronGlyph />
                </span>
              )}
            </button>
          ))}
          <button type="button" className="mp-onb-row mp-set-row mp-bagset__add" data-testid="add-bag" onClick={() => router.push(NEW_BAG_PATH)}>
            <PlusGlyph />
            <span className="mp-onb-t">{t('settings:locations.addBag')}</span>
          </button>
        </Group>
        <Foot>{t('settings:locations.footBags')}</Foot>
      </Section>
    </SettingsFrame>
  );
}

/* ------------------------------------------------------------------ the editor (G 8.2) */

type TargetChoice = 'h24' | 'h72' | 'd7' | 'custom';
const TARGETS: Record<Exclude<TargetChoice, 'custom'>, number> = { h24: 24, h72: 72, d7: 168 };

function choiceOf(hours: number): TargetChoice {
  return hours === 24 ? 'h24' : hours === 72 ? 'h72' : hours === 168 ? 'd7' : 'custom';
}

interface Draft {
  name: string;
  keptIn: string;
  isBag: boolean;
  bagType: BagType;
  adults: number;
  children: number;
  includePets: boolean;
  targetHours: number;
  choice: TargetChoice;
  checklist: BagChecklist;
  countsTowardHome: boolean;
}

export function LocationEditPage({ id: idProp }: { id?: string }) {
  const { pathname, search } = useLocation();
  const id = idProp ?? decodeURIComponent(pathname.split('/')[4] ?? 'new');
  // Ionic may keep the page mounted between two locations: a new id starts a new draft.
  return <LocationEditor key={`${id}${search}`} id={id} search={search} />;
}

function LocationEditor({ id, search }: { id: string; search: string }) {
  const { t } = useTranslation(['settings', 'common', 'onboarding', 'presets']);
  const router = useIonRouter();
  const isNew = id === 'new';
  const wantsBag = new URLSearchParams(search).get('bag') === '1';
  const inventory = useInventory();
  const today = useToday();
  const ops = useOperations();
  const repos = useRepositories();
  const { platform } = useServices();
  const md = getAppMode() === 'md';
  const [draft, setDraft] = useState<Draft | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState<'checklist' | 'stop' | 'delete' | 'move' | null>(null);

  const location = isNew ? undefined : inventory?.locations.find((l) => l.id === id);
  const household = inventory?.household;

  useEffect(() => {
    if (draft || !inventory || !household) return;
    if (!isNew && !location) return;
    const people = location?.people ?? { adults: household.adults, children: household.children };
    const type = location?.bagType ?? 'home';
    const hours = location?.targetHours ?? 72;
    setDraft({
      name: location ? locationName(location) : '',
      keptIn: location?.keptIn ?? '',
      isBag: location ? location.isBag : wantsBag,
      bagType: type,
      adults: people.adults,
      children: people.children,
      includePets: location?.includePets ?? false,
      targetHours: hours,
      choice: choiceOf(hours),
      checklist: location?.checklist ?? 'preset',
      countsTowardHome: location?.countsTowardHome ?? countsTowardHomeDefault(type),
    });
  }, [draft, inventory, household, isNew, location, wantsBag]);

  // Opened from the Dashboard (Edit bag, Add a bag): back to it as a tab switch. Going back across
  // tabs left the Dashboard page marked aria-hidden.
  const fromDashboard = new URLSearchParams(search).get('from') === 'dashboard';
  const leave = () => {
    if (fromDashboard && router.canGoBack()) router.goBack();
    else if (fromDashboard) router.push(ROUTES.dashboard, 'none');
    else if (router.canGoBack()) router.goBack();
    else router.push(ROUTES.settingsLocations, 'back', 'replace');
  };

  const preset = inventory ? getPreset(inventory.settings.countryPresetId) : null;
  const petsLive = (inventory?.pets ?? []).filter((p) => p.deletedAt === null);

  // The draft as a location row, for the live needs card and the weight estimate.
  const preview = useMemo(() => {
    if (!draft || !inventory || !household || !preset) return null;
    const people =
      location?.people === null && draft.adults === household.adults && draft.children === household.children
        ? null
        : { adults: draft.adults, children: draft.children };
    const row: Location = {
      ...(location ?? {
        id: '__new',
        createdAt: '',
        updatedAt: '',
        deletedAt: null,
        nameKey: null,
        name: draft.name || '–',
        sortOrder: 0,
      }),
      isBag: true,
      bagType: draft.bagType,
      keptIn: draft.keptIn.trim() || null,
      targetHours: draft.targetHours,
      people: people && people.adults + people.children >= 1 ? people : null,
      includePets: draft.includePets,
      countsTowardHome: draft.countsTowardHome,
      checklist: draft.checklist,
    } as Location;
    return { row, readiness: computeBagReadiness(row, { ...inventory, kit: preset.kit, today }), people };
  }, [draft, inventory, household, preset, location, today]);

  if (!draft || !inventory || !household || !preset) {
    return <IonPage data-testid="page-location-edit" />;
  }

  const set = (patch: Partial<Draft>) => {
    setDraft((d) => (d ? { ...d, ...patch } : d));
    setProblem(null);
  };
  const others = inventory.locations.filter((l) => l.id !== id).map((l) => locationName(l));
  const peopleOk = draft.adults + draft.children >= 1;
  const nameProblem = checkName(draft.name, others);
  const canSave = !busy && nameProblem === null && (!draft.isBag || peopleOk);
  const bagName = draft.name.trim() || (location ? locationName(location) : '');

  const save = async () => {
    if (!canSave || !preview) {
      if (draft.isBag && !peopleOk) setProblem(t('settings:bag.error.people'));
      return;
    }
    setBusy(true);
    try {
      const typedName = location && location.nameKey !== null && draft.name.trim() === locationName(location) ? undefined : draft.name.trim();
      const bagFields = draft.isBag
        ? {
            bagType: draft.bagType,
            keptIn: draft.keptIn.trim() || null,
            targetHours: draft.targetHours,
            people: preview.people,
            includePets: draft.includePets,
            countsTowardHome: draft.countsTowardHome,
            checklist: draft.checklist,
          }
        : {};
      const saved = await ops.saveLocation({
        ...(isNew ? {} : { id }),
        ...(typedName !== undefined ? { name: typedName } : {}),
        isBag: draft.isBag,
        ...bagFields,
      });
      platform.haptic('success');
      if (saved.isBag && (isNew || !location?.isBag)) setScope('dashboard', { kind: 'bag', bagId: saved.id });
      leave();
    } catch {
      setProblem(t('settings:bag.error.save'));
      setBusy(false);
    }
  };

  const title = draft.isBag
    ? t(isNew ? 'settings:bag.title.new' : 'settings:bag.title.edit')
    : t(isNew ? 'settings:bag.title.newLocation' : 'settings:bag.title.location');

  const r = preview?.readiness;
  const unit = bagUnit(draft.targetHours);
  const duration =
    draft.targetHours % 24 === 0
      ? t('settings:bag.target.duration.days', { count: draft.targetHours / 24 })
      : t('settings:bag.target.duration.hours', { count: draft.targetHours });
  const needsFor = unit === 'days' || draft.targetHours % 24 !== 0 ? duration : t('settings:bag.target.duration.hours', { count: draft.targetHours });

  // Include pets (G 8.9 item 3): one pet: its name, else its type; several: "2 pets".
  const petWater = petsLive.reduce((s, p) => s + p.waterMlPerDay, 0);
  const petFoodG = petsLive.reduce((s, p) => s + p.foodGPerDay, 0);
  const onePet = petsLive.length === 1 ? petsLive[0] : undefined;
  const petsSub = onePet
    ? t('settings:bag.pets.one', {
        pet: onePet.name ?? t(`onboarding:pets.${onePet.type}`),
        water: formatVolume(petWater),
        food: formatMass(petFoodG),
      })
    : t('settings:bag.pets.many', { count: petsLive.length, water: formatVolume(petWater), food: formatMass(petFoodG) });

  const homeFoot = (() => {
    const def = draft.countsTowardHome === countsTowardHomeDefault(draft.bagType);
    if (draft.countsTowardHome) {
      const water = formatVolume(r?.water.stock ?? 0);
      const kcal = `${formatNumber(r?.food.stock ?? 0)} kcal`;
      return t(def ? 'settings:bag.home.footOnDefault' : 'settings:bag.home.footOn', { water, kcal, days: inventory.settings.targetDays });
    }
    return t(def ? 'settings:bag.home.footOffDefault' : 'settings:bag.home.footOff');
  })();

  const kitLabel = t(`presets:${preset.kitNameKey}` as 'presets:pt.kitName');
  const checklistValue = draft.checklist === 'none' ? t('settings:bag.checklist.none') : t('settings:bag.checklist.preset', { source: kitLabel, count: preset.kit.length });
  const batchesHere = location ? inventory.batches.filter((b) => b.locationId === location.id).length : 0;
  const deleteTargets = inventory.locations.filter((l) => l.id !== id);

  const finishDelete = async (destinationId: string | null) => {
    if (!location) return;
    platform.haptic('warning');
    try {
      if (destinationId !== null) await ops.moveAllBatches(location.id, destinationId);
      await repos.locations.remove(location.id);
      setSheet(null);
      router.push(ROUTES.settingsLocations, 'back', 'replace');
    } catch {
      setProblem(t('settings:list.errorFailed'));
      setSheet(null);
    }
  };

  // Water and pet arithmetic for the needs card (G 8.2 item 5, G 8.9 item 3).
  const people = draft.adults + draft.children;
  const waterTerm = t('settings:bag.target.term', {
    item: t('settings:bag.people.count', { count: people }),
    amount: formatVolume(inventory.settings.waterMlPerPersonPerDay),
    duration,
  });
  const petTerms = draft.includePets
    ? petsLive.map((p) =>
        t('settings:bag.target.petTerm', {
          pet: (p.name ?? t(`onboarding:pets.${p.type}`)).toLocaleLowerCase(),
          amount: formatVolume(p.waterMlPerDay),
          duration,
        }),
      )
    : [];

  return (
    <IonPage data-testid="page-location-edit" className="mp-onb-page">
      <IonHeader className="ion-no-border" translucent={false}>
        <IonToolbar className="mp-onb-toolbar mp-set-toolbar">
          <IonButtons slot="start">
            <button type="button" className="mp-onb-nb" data-testid="bag-cancel" aria-label={md ? t('common:actions.cancel') : undefined} onClick={leave}>
              {md ? <BackGlyph /> : <span className="mp-onb-nb__text">{t('common:actions.cancel')}</span>}
            </button>
          </IonButtons>
          <IonTitle className="mp-set-bartitle">
            <h1>{title}</h1>
          </IonTitle>
          <IonButtons slot="end">
            <button type="button" className="mp-onb-nb mp-bagset__save" data-testid="bag-save" disabled={!canSave} onClick={() => void save()}>
              <span className="mp-onb-nb__text">{t('settings:bag.save')}</span>
            </button>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="mp-onb-content">
        <div className="mp-onb mp-set mp-bagset" data-testid="bag-setup" data-bag={draft.isBag ? 'on' : 'off'}>
          <Group>
            <label className="mp-onb-row mp-onb-row--static mp-bagset__field">
              <span className="mp-bagset__lab">{t('settings:bag.name')}</span>
              <input
                className="mp-bagset__in"
                type="text"
                value={draft.name}
                maxLength={40}
                autoComplete="off"
                data-testid="bag-name-input"
                aria-invalid={nameProblem !== null && draft.name !== ''}
                onChange={(e) => set({ name: e.target.value })}
              />
            </label>
            {draft.isBag && (
              <label className="mp-onb-row mp-onb-row--static mp-bagset__field">
                <span className="mp-bagset__lab">{t('settings:bag.keptIn')}</span>
                <input
                  className="mp-bagset__in"
                  type="text"
                  value={draft.keptIn}
                  maxLength={60}
                  placeholder={t('settings:bag.keptInPlaceholder')}
                  autoComplete="off"
                  data-testid="bag-kept-input"
                  onChange={(e) => set({ keptIn: e.target.value })}
                />
              </label>
            )}
            <Row
              title={t('settings:bag.flag')}
              trailing={<Switch checked={draft.isBag} label={t('settings:bag.flag')} testId="bag-flag" onChange={(on) => set({ isBag: on })} />}
            />
          </Group>
          {nameProblem === 'duplicate' && <p className="mp-set-error mp-bagset__error">{t('settings:list.errorDuplicate')}</p>}
          <Foot>{t('settings:bag.flagFoot')}</Foot>

          {draft.isBag && (
            <>
              <Section title={t('settings:bag.type.title')}>
                <ScopeControl
                  testId="bag-type"
                  segmentTestId="bag-type"
                  className="mp-bagset__seg"
                  label={t('settings:bag.type.a11y')}
                  fixed={[
                    { value: 'home', label: t('settings:bag.type.home'), icon: 'house' },
                    { value: 'car', label: t('settings:bag.type.car'), icon: 'car' },
                  ]}
                  bags={[]}
                  value={draft.bagType}
                  // Q22 / G 2.1 rule 2: the type sets the home-cover default in the same edit.
                  onChange={(v) => set({ bagType: v as BagType, countsTowardHome: countsTowardHomeDefault(v as BagType) })}
                  moreLabel=""
                  pickTitle=""
                  cancelLabel=""
                />
                <Foot>{t('settings:bag.type.foot')}</Foot>
              </Section>

              <Section title={t('settings:bag.people.title')}>
                <Group testId="bag-people">
                  <div className="mp-onb-row mp-onb-row--static mp-bagset__step">
                    <span className="mp-onb-g">
                      <span className="mp-onb-t">{t('settings:bag.people.adults')}</span>
                      <span className="mp-onb-d">{t('settings:bag.people.inHousehold', { count: household.adults })}</span>
                    </span>
                    <Stepper
                      value={draft.adults}
                      min={0}
                      max={20}
                      label={t('settings:bag.people.adultsA11y')}
                      decrementLabel={t('onboarding:people.adults.less')}
                      incrementLabel={t('onboarding:people.adults.more')}
                      onChange={(v) => set({ adults: v })}
                    />
                  </div>
                  <div className="mp-onb-row mp-onb-row--static mp-bagset__step">
                    <span className="mp-onb-g">
                      <span className="mp-onb-t">{t('settings:bag.people.children')}</span>
                      <span className="mp-onb-d">{t('settings:bag.people.inHousehold', { count: household.children })}</span>
                    </span>
                    <Stepper
                      value={draft.children}
                      min={0}
                      max={20}
                      label={t('settings:bag.people.childrenA11y')}
                      decrementLabel={t('onboarding:people.children.less')}
                      incrementLabel={t('onboarding:people.children.more')}
                      onChange={(v) => set({ children: v })}
                    />
                  </div>
                  {petsLive.length > 0 && (
                    <Row
                      title={t('settings:bag.pets.title')}
                      detail={petsSub}
                      testId="bag-pets-row"
                      trailing={
                        <Switch checked={draft.includePets} label={t('settings:bag.pets.title')} testId="bag-pets" onChange={(on) => set({ includePets: on })} />
                      }
                    />
                  )}
                </Group>
                {!peopleOk && <p className="mp-set-error mp-bagset__error" role="alert">{t('settings:bag.error.people')}</p>}
                <Foot>
                  {petsLive.length > 0
                    ? `${t('settings:bag.people.foot')} ${t('settings:bag.people.footPets')}`
                    : t('settings:bag.people.foot')}
                </Foot>
              </Section>

              <Section title={t('settings:bag.target.title')}>
                <ScopeControl
                  testId="bag-target"
                  segmentTestId="bag-target"
                  className="mp-bagset__seg"
                  label={t('settings:bag.target.a11y')}
                  fixed={(['h24', 'h72', 'd7', 'custom'] as const).map((c) => ({ value: c, label: t(`settings:bag.target.${c}`) }))}
                  bags={[]}
                  value={draft.choice}
                  onChange={(v) => {
                    const c = v as TargetChoice;
                    set(c === 'custom' ? { choice: c } : { choice: c, targetHours: TARGETS[c] });
                  }}
                  moreLabel=""
                  pickTitle=""
                  cancelLabel=""
                />
                {draft.choice === 'custom' && (
                  <Group>
                    <div className="mp-onb-row mp-onb-row--static mp-bagset__step">
                      <span className="mp-onb-g">
                        <span className="mp-onb-t">{t('settings:bag.target.customLabel')}</span>
                        <span className="mp-onb-d">{bagTargetText(draft.targetHours)}</span>
                      </span>
                      <Stepper
                        value={draft.targetHours}
                        min={12}
                        max={720}
                        step={12}
                        label={t('settings:bag.target.stepperA11y')}
                        decrementLabel={t('settings:bag.target.fewer')}
                        incrementLabel={t('settings:bag.target.more')}
                        onChange={(v) => set({ targetHours: v })}
                      />
                    </div>
                  </Group>
                )}
                {r && (
                  <div className="mp-onb-grp mp-bagset__needs" data-testid="bag-needs">
                    <span className="mp-bagset__needs-t">{t('settings:bag.target.needs', { duration: needsFor })}</span>
                    <div className="mp-bagset__needs-grid">
                      <div className="mp-bagset__need">
                        <span className="mp-bagset__fig mp-onb-num" data-testid="bag-needs-water">{formatVolume(r.water.target)}</span>
                        <span className="mp-onb-d mp-onb-num">{t('settings:bag.target.water', { terms: waterTerm })}</span>
                        {petTerms.map((p) => (
                          <span key={p} className="mp-onb-d mp-onb-num mp-bagset__plus">
                            {p}
                          </span>
                        ))}
                      </div>
                      <div className="mp-bagset__need">
                        <span className="mp-bagset__fig mp-onb-num" data-testid="bag-needs-food">{`${formatNumber(r.food.target)} kcal`}</span>
                        <span className="mp-onb-d mp-onb-num">
                          {t('settings:bag.target.food', { perDay: formatNumber(r.food.perDay), duration })}
                        </span>
                      </div>
                    </div>
                    {r.petFood.map((p) => (
                      <div key={p.petType} className="mp-bagset__need mp-bagset__need--pet">
                        <span className="mp-bagset__fig mp-onb-num" data-testid={`bag-needs-${p.petType}`}>{formatMass(p.cover.target)}</span>
                        <span className="mp-onb-d mp-onb-num mp-bagset__plus">
                          {t('settings:bag.target.petFood', {
                            pet: t('settings:bag.target.petFoodName', { type: p.petType }),
                            amount: formatMass(p.cover.perDay),
                            duration,
                          })}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                {draft.includePets && r && r.petFood.length > 0 && (
                  <Foot>
                    {t('settings:bag.target.petsFoot', {
                      petFood: formatList(r.petFood.map((p) => t('settings:bag.target.petFoodName', { type: p.petType })), 'and'),
                    })}
                  </Foot>
                )}
              </Section>

              <Section title={t('settings:bag.checklist.title')}>
                <Group>
                  <Row title={t('settings:bag.checklist.row')} value={checklistValue} valueRight testId="bag-checklist" onClick={() => setSheet('checklist')} />
                </Group>
                {preset.source && (
                  <Foot>
                    {t('presets:pt.kitBasedOn')}{' '}
                    <a
                      href={preset.source.url}
                      className="mp-bagset__link"
                      onClick={(e) => {
                        e.preventDefault();
                        void platform.openExternal(preset.source?.url ?? '');
                      }}
                    >
                      {t('settings:bag.checklist.viewSource')}
                    </a>
                    . {preset.disclaimerKey ? t(`presets:${preset.disclaimerKey}` as 'presets:pt.disclaimer') : ''}
                  </Foot>
                )}
              </Section>

              <Section title={t('settings:bag.home.title')}>
                <Group>
                  <Row
                    title={t('settings:bag.home.switch')}
                    trailing={
                      <Switch checked={draft.countsTowardHome} label={t('settings:bag.home.switch')} testId="bag-home" onChange={(on) => set({ countsTowardHome: on })} />
                    }
                  />
                </Group>
                <Foot testId="bag-home-foot">{homeFoot}</Foot>
              </Section>

              {!isNew && r && !r.isEmpty && (
                <Section title={t('settings:bag.weight.title')}>
                  <Group>
                    <Row
                      title={t('settings:bag.weight.full', { mass: formatWeight(r.weight.fullG) })}
                      detail={[
                        t('settings:bag.weight.packed', { mass: formatWeight(r.weight.packedG) }),
                        r.weight.unknownProducts.length > 0 ? t('settings:bag.weight.unknown', { count: r.weight.unknownProducts.length }) : null,
                      ]
                        .filter((x): x is string => x !== null)
                        .join(' · ')}
                      testId="bag-weight-row"
                    />
                  </Group>
                  <Foot>{t('settings:bag.weight.foot')}</Foot>
                </Section>
              )}

              {!isNew && location?.isBag && (
                <>
                  <Group>
                    <Row title={t('settings:bag.stop')} danger center testId="bag-stop" onClick={() => setSheet('stop')} />
                  </Group>
                  <Foot center>{t('settings:bag.stopFoot')}</Foot>
                </>
              )}
            </>
          )}

          {!isNew && location && (
            <Group>
              <Row title={t('settings:bag.delete')} danger center testId="location-delete" onClick={() => setSheet(batchesHere > 0 ? 'move' : 'delete')} />
            </Group>
          )}
          {problem && (
            <p className="mp-set-error mp-bagset__error" role="alert">
              {problem}
            </p>
          )}
        </div>
      </IonContent>

      {sheet === 'checklist' && (
        <ChoiceSheet
          title={t('settings:bag.checklist.row')}
          cancelLabel={t('common:actions.cancel')}
          choices={[
            { value: 'preset', label: t('settings:bag.checklist.preset', { source: kitLabel, count: preset.kit.length }) },
            { value: 'none', label: t('settings:bag.checklist.none') },
          ]}
          selected={draft.checklist}
          onClose={() => setSheet(null)}
          onChoose={(v) => {
            set({ checklist: v as BagChecklist });
            setSheet(null);
          }}
        />
      )}
      {sheet === 'stop' && location && (
        <Overlay kind="alert" title={t('settings:bag.stopConfirm.title', { name: bagName })} onClose={() => setSheet(null)} testId="bag-stop-confirm">
          <p className="mp-set-body">{t('settings:bag.stopConfirm.body')}</p>
          <DialogButton variant="tonal" onClick={() => setSheet(null)}>
            {t('common:actions.cancel')}
          </DialogButton>
          <DialogButton
            variant="danger"
            testId="bag-stop-yes"
            onClick={() =>
              void ops
                .setBagFlag(location.id, false)
                .then(() => {
                  setSheet(null);
                  leave();
                })
                .catch(() => setProblem(t('settings:bag.error.save')))
            }
          >
            {t('settings:bag.stopConfirm.action')}
          </DialogButton>
        </Overlay>
      )}
      {sheet === 'delete' && location && (
        <Overlay kind="alert" title={t('settings:locations.deleteTitle', { name: bagName })} onClose={() => setSheet(null)} testId="delete-location">
          <p className="mp-set-body">{t('settings:locations.deleteBody')}</p>
          <DialogButton variant="tonal" onClick={() => setSheet(null)}>
            {t('common:actions.cancel')}
          </DialogButton>
          <DialogButton variant="danger" testId="delete-location-yes" onClick={() => void finishDelete(null)}>
            {t('settings:locations.deleteAction')}
          </DialogButton>
        </Overlay>
      )}
      {sheet === 'move' && location && deleteTargets.length > 0 && (
        <ChoiceSheet
          title={t('settings:locations.moveTitle', { count: batchesHere })}
          cancelLabel={t('common:actions.cancel')}
          choices={deleteTargets.map((o) => ({ value: o.id, label: locationName(o) }))}
          selected=""
          onClose={() => setSheet(null)}
          onChoose={(dest) => void finishDelete(dest)}
        />
      )}
      {sheet === 'move' && location && deleteTargets.length === 0 && (
        <Overlay title={t('settings:locations.moveTitle', { count: batchesHere })} onClose={() => setSheet(null)} testId="move-nowhere">
          <p className="mp-set-body">{t('settings:locations.moveNowhere')}</p>
          <DialogButton variant="tonal" onClick={() => setSheet(null)}>
            {t('common:actions.cancel')}
          </DialogButton>
        </Overlay>
      )}
    </IonPage>
  );
}
