// SPDX-License-Identifier: GPL-3.0-only
// Test helpers of the PDF sheet: the canvas sample household as sheet input.
import type { Content, ContentTable } from 'pdfmake/interfaces';
import { sampleHouseholdData } from '../../../tests/fixtures/sample-household';
import type { InventorySnapshot } from '../../data/queries';
import type { Language } from '../../domain/types';
import type { SheetInput } from './definition';

export function sampleSnapshot(language: Language): InventorySnapshot {
  const { household, pets, settings, categories, locations, products, batches } =
    sampleHouseholdData;
  // The seeded sample household uses the Portugal preset (src/devSeed.ts).
  return {
    household,
    pets,
    settings: { ...settings, language, countryPresetId: 'pt' },
    categories,
    locations,
    products,
    batches,
  };
}

export function sampleInput(language: Language = 'en'): SheetInput {
  return {
    snapshot: sampleSnapshot(language),
    today: sampleHouseholdData.today,
    now: new Date('2026-11-24T10:00:00.000Z'),
    language,
  };
}

export const tablesOf = (content: Content): ContentTable[] =>
  (content as Content[]).filter(
    (n): n is ContentTable => typeof n === 'object' && 'table' in n && n.table?.headerRows === 2,
  );

