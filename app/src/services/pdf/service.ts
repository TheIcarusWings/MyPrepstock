// SPDX-License-Identifier: GPL-3.0-only
// PdfService (docs/architecture.md 10.6): reads the live data, builds the document definition and
// renders it with pdfmake, which is loaded only now (a lazy chunk, with its fonts). Japanese and
// Simplified Chinese sheets are written as print-styled HTML instead (printHtml.ts, 14.1).
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import type { Clock } from '../../data/clock';
import { inventorySnapshot, shoppingData } from '../../data/queries';
import { parseScope, validListScope } from '../../domain/bag';
import { LANGUAGE_INFO } from '../../domain/languages';
import { shoppingLines } from '../../domain/shopping';
import { getPreset } from '../../presets';
import { loadNamespaces, uiLanguage } from '../../i18n';
import { buildInventoryDefinition } from './definition';
import type { InventorySheet, PdfService } from './types';
import type { TDocumentDefinitions } from 'pdfmake/interfaces';

/** A definition as a PDF, or as print-styled HTML for Japanese and Chinese (14.1). */
async function render(
  definition: TDocumentDefinitions,
  language: ReturnType<typeof uiLanguage>,
  stem: string,
): Promise<InventorySheet> {
  const { script, bcp47 } = LANGUAGE_INFO[language];
  if (script === 'cjk') {
    const { sheetHtml } = await import('./printHtml');
    const { html } = sheetHtml(definition, bcp47);
    return { kind: 'html', fileName: `${stem}.html`, html };
  }
  const { renderPdf } = await import('./render');
  const blob = await renderPdf(definition, { cyrillic: script === 'cyrillic' });
  return { kind: 'pdf', fileName: `${stem}.pdf`, blob };
}

export function createPdfService({ clock }: { clock: Clock }): PdfService {
  return {
    async buildShoppingList(scope = 'all') {
      const [snapshot, data] = await Promise.all([inventorySnapshot(), shoppingData(), loadNamespaces(['pdf', 'shopping'])]);
      const today = clock.today();
      const language = uiLanguage(snapshot.settings.language);
      const preset = getPreset(snapshot.settings.countryPresetId);
      const { lines } = shoppingLines({
        ...snapshot,
        essentials: preset.essentials,
        kit: preset.kit,
        addEvents: data.addEvents,
        items: data.items,
        scope: validListScope(parseScope(scope) ?? { kind: 'all' }, snapshot.locations),
        today,
      });
      const { buildShoppingDefinition } = await import('./shopping');
      const definition = buildShoppingDefinition({ snapshot, lines, today, now: new Date(clock.now()), language });
      return render(definition, language, `MyPrepstock-shopping-${today}`);
    },
    async buildInventorySheet() {
      // The sheet is written in the language the app shows.
      const [snapshot] = await Promise.all([inventorySnapshot(), loadNamespaces(['pdf'])]);
      const today = clock.today();
      const language = uiLanguage(snapshot.settings.language);
      const definition = buildInventoryDefinition({
        snapshot,
        today,
        now: new Date(clock.now()),
        language,
      });
      const { script, bcp47 } = LANGUAGE_INFO[language];
      if (script === 'cjk') {
        const { sheetHtml } = await import('./printHtml');
        const { html } = sheetHtml(definition, bcp47);
        return { kind: 'html', fileName: `MyPrepstock-inventory-${today}.html`, html };
      }
      const { renderPdf } = await import('./render');
      const blob = await renderPdf(definition, { cyrillic: script === 'cyrillic' });
      return { kind: 'pdf', fileName: `MyPrepstock-inventory-${today}.pdf`, blob };
    },
  };
}
