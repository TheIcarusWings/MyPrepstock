// SPDX-License-Identifier: GPL-3.0-only
// MyPrepstock — Portugal country preset (task T6). Sources and verification: docs/presets.md.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
//
// Verified on 24 Nov 2026 against the ANEPC leaflet "Sismos: prepare-se e proteja-se", read in
// full (PDF text). Every item below is quoted from it. The leaflet gives no per-person water
// figure, so `waterMlPerPersonPerDay` is an app default; `targetDays` is the owner's 7-day
// default (the leaflet says two or three days, see docs/presets.md).

import type { CountryPreset } from '../domain/types';
import type { PresetDefinition, Provenance } from './provenance';

const SOURCE_URL = 'https://prociv.gov.pt/media/ovjbpe1c/sismos-prepare-se-e-proteja-se.pdf';

/** Verbatim kit list from the leaflet, page "Kit de emergência". */
const KIT_LIST_PT = 'No seu kit de emergência, deve incluir:';
const KIT_LIST_EN = 'Your emergency kit should include:';
const kit = (itemPt: string, itemEn: string): Provenance => ({
  kind: 'official',
  sourceUrl: SOURCE_URL,
  quotePt: `${KIT_LIST_PT} … • ${itemPt}`,
  quoteEn: `${KIT_LIST_EN} … • ${itemEn}`,
});
const RESERVE_PT =
  'Tenha em casa uma reserva de água e alimentos enlatados, para dois ou três dias, bem como um extintor (atenção: verifique com periodicidade os prazos de validade).';
const RESERVE_EN =
  'Keep at home a reserve of water and canned food for two or three days, as well as a fire extinguisher (note: check the expiry dates regularly).';
const reserve: Provenance = { kind: 'official', sourceUrl: SOURCE_URL, quotePt: RESERVE_PT, quoteEn: RESERVE_EN };

const appDefault = (note: string) => ({ kind: 'appDefault', note }) as const;
const ONE_PER_HOUSEHOLD = appDefault('The leaflet gives no quantity; 1 per household is an app default.');

/** G 3.5: the 11 non-food lines of the ANEPC kit list (S1 Q3), in the leaflet's order. */
const KIT_IDS = ['firstAidKit', 'medication', 'hygiene', 'clothes', 'radio', 'torch', 'whistle', 'powerBank', 'contacts', 'documents', 'cash'];

const preset: CountryPreset = {
  id: 'pt',
  countryCode: 'PT',
  nameKey: 'pt.name',
  waterMlPerPersonPerDay: 3000,
  targetDays: 7,
  essentials: [
    { id: 'water', labelKey: 'essentials.water.label', categoryId: 'cat_water', base: 0, perPerson: 0, rule: { kind: 'waterTarget' }, illustrationId: 'bottledWater', group: 'supplies', expires: true, unit: 'unit', shop: true },
    { id: 'food', labelKey: 'essentials.food.label', categoryId: 'cat_food', base: 0, perPerson: 0, rule: { kind: 'foodTarget' }, illustrationId: 'cans', group: 'supplies', expires: true, unit: 'unit', shop: true },
    { id: 'firstAidKit', labelKey: 'essentials.firstAidKit.label', categoryId: 'cat_medicine', base: 1, perPerson: 0, rule: { kind: 'linkedProducts' }, illustrationId: 'firstAidKit', group: 'firstAid', expires: true, unit: 'kit', shop: true },
    { id: 'medication', labelKey: 'essentials.medication.label', categoryId: 'cat_medicine', base: 1, perPerson: 0, rule: { kind: 'linkedProducts' }, illustrationId: null, group: 'firstAid', expires: true, unit: 'box', shop: true },
    { id: 'hygiene', labelKey: 'essentials.hygiene.label', categoryId: 'cat_tools_other', base: 1, perPerson: 0, rule: { kind: 'linkedProducts' }, illustrationId: null, group: 'personal', expires: true, unit: 'unit', shop: true },
    { id: 'clothes', labelKey: 'essentials.clothes.label', categoryId: 'cat_tools_other', base: 0, perPerson: 1, rule: { kind: 'linkedProducts' }, illustrationId: null, group: 'personal', expires: false, unit: 'unit', shop: false },
    { id: 'radio', labelKey: 'essentials.radio.label', categoryId: 'cat_light_power', base: 1, perPerson: 0, rule: { kind: 'linkedProducts' }, illustrationId: 'radio', group: 'lightPower', expires: false, unit: 'unit', shop: true },
    { id: 'torch', labelKey: 'essentials.torch.label', categoryId: 'cat_light_power', base: 1, perPerson: 0, rule: { kind: 'linkedProducts' }, illustrationId: 'headlamp', group: 'lightPower', expires: false, unit: 'unit', shop: true },
    { id: 'whistle', labelKey: 'essentials.whistle.label', categoryId: 'cat_tools_other', base: 1, perPerson: 0, rule: { kind: 'linkedProducts' }, illustrationId: null, group: 'safety', expires: false, unit: 'unit', shop: true },
    { id: 'powerBank', labelKey: 'essentials.powerBank.label', categoryId: 'cat_light_power', base: 1, perPerson: 0, rule: { kind: 'linkedProducts' }, illustrationId: 'batteries', group: 'lightPower', expires: false, unit: 'unit', shop: true },
    { id: 'contacts', labelKey: 'essentials.contacts.label', categoryId: 'cat_tools_other', base: 1, perPerson: 0, rule: { kind: 'linkedProducts' }, illustrationId: 'clipboard', group: 'documents', expires: false, unit: 'unit', shop: false },
    { id: 'documents', labelKey: 'essentials.documents.label', categoryId: 'cat_tools_other', base: 1, perPerson: 0, rule: { kind: 'linkedProducts' }, illustrationId: 'clipboard', group: 'documents', expires: false, unit: 'unit', shop: false },
    { id: 'cash', labelKey: 'essentials.cash.label', categoryId: 'cat_tools_other', base: 1, perPerson: 0, rule: { kind: 'linkedProducts' }, illustrationId: null, group: 'documents', expires: false, unit: 'unit', shop: false },
    { id: 'extinguisher', labelKey: 'essentials.extinguisher.label', categoryId: 'cat_tools_other', base: 1, perPerson: 0, rule: { kind: 'linkedProducts' }, illustrationId: null, group: 'safety', expires: true, unit: 'unit', shop: true },
  ],
  kit: [],
  kitNameKey: 'pt.kitName',
  source: {
    publisher: 'ANEPC',
    titleKey: 'pt.sourceTitle',
    url: SOURCE_URL,
    verifiedOn: '2026-11-24',
  },
  disclaimerKey: 'pt.disclaimer',
};

// The kit shares its lines with the home checklist (same ids, labels and quantities); the fire
// extinguisher is in the home reserve only (owner decision Q21a), so it is not a kit line.
preset.kit = KIT_IDS.map((id) => {
  const item = preset.essentials.find((e) => e.id === id);
  if (!item) throw new Error(`presets/pt: kit line ${id} is not an essential`);
  return item;
});

const definition: PresetDefinition = {
  preset,
  provenance: {
    waterMlPerPersonPerDay: appDefault(
      'The ANEPC leaflet asks for a water reserve for two or three days but gives no amount per person. 3 L is the app default from the design canvas.',
    ),
    targetDays: appDefault(
      '7 days is the owner\'s default target. The ANEPC leaflet says "para dois ou três dias" (for two or three days); the EU Preparedness Union Strategy says at least 72 hours.',
    ),
    essentials: {
      water: kit('Água e comida não perecível', 'Water and non-perishable food'),
      food: kit('Água e comida não perecível', 'Water and non-perishable food'),
      firstAidKit: kit('Estojo de primeiros socorros', 'First-aid kit'),
      medication: kit('Medicação habitual', 'Usual medication'),
      hygiene: kit('Produtos de higiene pessoal', 'Personal hygiene products'),
      clothes: kit('Muda de roupa', 'Change of clothes'),
      radio: kit('Rádio, lanterna e apito', 'Radio, torch and whistle'),
      torch: kit('Rádio, lanterna e apito', 'Radio, torch and whistle'),
      whistle: kit('Rádio, lanterna e apito', 'Radio, torch and whistle'),
      powerBank: kit('Powerbank para telemóvel', 'Power bank for the mobile phone'),
      contacts: kit('Contacto de familiares e amigos', 'Contacts of family and friends'),
      documents: kit('Cópia de documentos importantes', 'Copies of important documents'),
      cash: kit('Dinheiro', 'Money'),
      extinguisher: reserve,
    },
    quantities: {
      firstAidKit: ONE_PER_HOUSEHOLD,
      medication: appDefault('The leaflet gives no quantity; 1 linked item per household is an app default (the user links each medicine).'),
      hygiene: ONE_PER_HOUSEHOLD,
      clothes: appDefault('The leaflet gives no quantity; 1 per person is an app default (the kit "deve estar adaptado às necessidades de cada pessoa").'),
      radio: ONE_PER_HOUSEHOLD,
      torch: ONE_PER_HOUSEHOLD,
      whistle: ONE_PER_HOUSEHOLD,
      powerBank: ONE_PER_HOUSEHOLD,
      contacts: ONE_PER_HOUSEHOLD,
      documents: ONE_PER_HOUSEHOLD,
      cash: ONE_PER_HOUSEHOLD,
      extinguisher: { ...reserve, note: '"um extintor" (one fire extinguisher) per home.' },
    },
  },
};

export default definition;
