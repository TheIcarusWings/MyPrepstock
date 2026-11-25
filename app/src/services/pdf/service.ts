// SPDX-License-Identifier: GPL-3.0-only
// PdfService (docs/architecture.md 10.6): reads the live data, builds the document definition and
// renders it with pdfmake, which is loaded only now (a lazy chunk, with its fonts). Japanese and
// Simplified Chinese sheets are written as print-styled HTML instead (printHtml.ts, 14.1).
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import type { Clock } from '../../data/clock';
import { inventorySnapshot } from '../../data/queries';
import { LANGUAGE_INFO } from '../../domain/languages';
import { loadNamespaces, uiLanguage } from '../../i18n';
import { buildInventoryDefinition } from './definition';
import type { PdfService } from './types';

export function createPdfService({ clock }: { clock: Clock }): PdfService {
  return {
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
