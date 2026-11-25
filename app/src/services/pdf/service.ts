// SPDX-License-Identifier: GPL-3.0-only
// PdfService (docs/architecture.md 10.6): reads the live data, builds the document definition and
// renders it with pdfmake, which is loaded only now (a lazy chunk, with its fonts).
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import type { Clock } from '../../data/clock';
import { inventorySnapshot } from '../../data/queries';
import { loadNamespaces } from '../../i18n';
import { buildInventoryDefinition } from './definition';
import type { PdfService } from './types';

export function createPdfService({ clock }: { clock: Clock }): PdfService {
  return {
    async buildInventorySheet() {
      // Both languages load together; the sheet is written in the language of the settings.
      const [snapshot] = await Promise.all([inventorySnapshot(), loadNamespaces(['pdf'])]);
      const today = clock.today();
      const definition = buildInventoryDefinition({
        snapshot,
        today,
        now: new Date(clock.now()),
        language: snapshot.settings.language,
      });
      const { renderPdf } = await import('./render');
      const blob = await renderPdf(definition);
      return { fileName: `MyPrepstock-inventory-${today}.pdf`, blob };
    },
  };
}
