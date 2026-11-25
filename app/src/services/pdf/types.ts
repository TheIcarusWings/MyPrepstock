// SPDX-License-Identifier: GPL-3.0-only
// PdfService contract: docs/architecture.md section 10.6.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.

export interface PdfService {
  /**
   * Builds the A4 inventory sheet from the live data, in the app language. Lazy-loads pdfmake and
   * its fonts on the first call. `fileName` is `MyPrepstock-inventory-YYYY-MM-DD.pdf`.
   */
  buildInventorySheet(): Promise<{ fileName: string; blob: Blob }>;
}
