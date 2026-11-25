// SPDX-License-Identifier: GPL-3.0-only
// PdfService contract: docs/architecture.md section 10.6.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.

/**
 * The inventory sheet. Latin and Cyrillic languages get a PDF; Japanese and Simplified Chinese get
 * the same content as a print-styled HTML document (no CJK font is bundled, architecture 14.1),
 * which the platform prints (`printHtml`); "Save as PDF" in the print dialog gives the PDF.
 */
export type InventorySheet =
  | {
      kind: 'pdf';
      /** `MyPrepstock-inventory-YYYY-MM-DD.pdf` */
      fileName: string;
      blob: Blob;
    }
  | {
      kind: 'html';
      /** `MyPrepstock-inventory-YYYY-MM-DD.html` */
      fileName: string;
      html: string;
    };

export interface PdfService {
  /**
   * Builds the A4 inventory sheet from the live data, in the app language. Lazy-loads pdfmake and
   * its fonts (or the HTML writer) on the first call.
   */
  buildInventorySheet(): Promise<InventorySheet>;
}
