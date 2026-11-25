// SPDX-License-Identifier: GPL-3.0-only
// The printable sheet as an HTML document, for Japanese and Simplified Chinese (docs/architecture.md
// 10.6, 14.1). pdfmake can only draw with embedded fonts and a CJK font would be megabytes, so these
// languages get the same document definition (definition.ts) written out as print-styled HTML in
// the system's own CJK fonts. The platform opens the print dialog (web) or shares the file (native);
// "Save as PDF" in the print dialog gives the PDF.
//
// It walks exactly the shapes `buildInventoryDefinition` produces: headings and paragraphs, the
// boxed legend (a one-cell table), one table per location (two header rows, which <thead> repeats on
// every printed page) with its tick boxes, and the footer, whose page numbers become an @page margin
// box. Everything is escaped; the document has no script and loads nothing.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import type {
  Content,
  ContentTable,
  DynamicContent,
  TableCell,
  TDocumentDefinitions,
} from 'pdfmake/interfaces';

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A CSS string literal. */
const cssString = (s: string) =>
  `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\A ')}"`;

type Node = Record<string, unknown>;
const isNode = (value: unknown): value is Node =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Inline text: a string, a run `{ text, bold }`, or an array of those. */
function inline(value: unknown): string {
  if (value === undefined || value === null) return '';
  if (typeof value === 'string' || typeof value === 'number') return escapeHtml(String(value));
  if (Array.isArray(value)) return value.map(inline).join('');
  if (isNode(value)) {
    const inner = inline(value['text']);
    return value['bold'] === true ? `<strong>${inner}</strong>` : inner;
  }
  return '';
}

function cell(tag: 'td' | 'th', value: TableCell, className = ''): string {
  if (!isNode(value)) return `<${tag}>${inline(value)}</${tag}>`;
  if ('canvas' in value)
    return `<${tag} class="chk"><span class="box" aria-hidden="true"></span></${tag}>`;
  const classes = [className];
  if (value['alignment'] === 'right') classes.push('r');
  if (value['bold'] === true && tag === 'td') classes.push('b');
  const span = typeof value['colSpan'] === 'number' ? ` colspan="${value['colSpan']}"` : '';
  const cls = classes.filter(Boolean).join(' ');
  return `<${tag}${span}${cls ? ` class="${cls}"` : ''}>${inline(value['text'])}</${tag}>`;
}

function table(node: ContentTable): string {
  const { body, headerRows = 0, widths } = node.table;
  if (headerRows === 0 && body.length === 1 && body[0]?.length === 1) {
    // The legend: one boxed paragraph.
    const only = body[0][0] as TableCell;
    return `<div class="legend">${inline(isNode(only) ? only['text'] : only)}</div>`;
  }
  const cols = Array.isArray(widths)
    ? `<colgroup>${widths
        .map((w) => (typeof w === 'number' ? `<col style="width:${w}pt">` : '<col>'))
        .join('')}</colgroup>`
    : '';
  const rows = (from: number, to: number, tag: 'td' | 'th') =>
    body
      .slice(from, to)
      .map((row) => {
        const cells: string[] = [];
        // pdfmake writes a placeholder cell for every column a colSpan covers: skip those.
        for (let i = 0; i < row.length; i += 1) {
          const c = row[i] as TableCell;
          cells.push(cell(tag, c, isNode(c) && c['style'] === 'h2' ? 'loc' : ''));
          if (isNode(c) && typeof c['colSpan'] === 'number') i += c['colSpan'] - 1;
        }
        return `<tr>${cells.join('')}</tr>`;
      })
      .join('');
  return `<table>${cols}<thead>${rows(0, headerRows, 'th')}</thead><tbody>${rows(headerRows, body.length, 'td')}</tbody></table>`;
}

function block(node: Content): string {
  if (typeof node === 'string') return `<p>${escapeHtml(node)}</p>`;
  if (!isNode(node)) return '';
  if ('table' in node) return table(node as unknown as ContentTable);
  const style = node['style'];
  const tag = style === 'h1' ? 'h1' : style === 'h2' ? 'h2' : 'p';
  return `<${tag}>${inline(node['text'])}</${tag}>`;
}

/** The footer's text and its page-number template ("Page {page} of {pages}") as CSS `content`. */
function footerParts(footer: TDocumentDefinitions['footer']): {
  text: string;
  pageContent: string;
} {
  if (typeof footer !== 'function') return { text: '', pageContent: '' };
  // Distinct single digits stand for the page numbers; they are swapped for CSS counters.
  const result = (footer as DynamicContent)(7, 8, { width: 0, height: 0, orientation: 'portrait' });
  const columns = isNode(result) && Array.isArray(result['columns']) ? result['columns'] : [];
  const texts = columns.map((c) => (isNode(c) && typeof c['text'] === 'string' ? c['text'] : ''));
  const [text = '', page = ''] = texts;
  const a = page.indexOf('7');
  const b = page.indexOf('8', a + 1);
  if (a < 0 || b < 0) return { text, pageContent: cssString(page) };
  const pageContent = [
    cssString(page.slice(0, a)),
    'counter(page)',
    cssString(page.slice(a + 1, b)),
    'counter(pages)',
    cssString(page.slice(b + 1)),
  ].join(' ');
  return { text, pageContent };
}

const FONT_STACK = {
  ja: `system-ui, -apple-system, 'Hiragino Sans', 'Hiragino Kaku Gothic ProN', 'Noto Sans CJK JP', 'Noto Sans JP', 'Yu Gothic', Meiryo, sans-serif`,
  zh: `system-ui, -apple-system, 'PingFang SC', 'Noto Sans CJK SC', 'Noto Sans SC', 'Microsoft YaHei', sans-serif`,
};

/** The sheet's CSS, scoped to `.mp-sheet` so the web platform can print it inside the app page. */
export function sheetCss(lang: string, pageContent: string): string {
  const font = lang.startsWith('ja') ? FONT_STACK.ja : FONT_STACK.zh;
  return `
@page { size: A4 portrait; margin: 15mm 15mm 20mm 15mm;${pageContent ? ` @bottom-right { content: ${pageContent}; font: 10pt ${font}; color: #444; }` : ''} }
.mp-sheet { font-family: ${font}; font-size: 12pt; line-height: 1.4; color: #111; background: #fff; }
.mp-sheet h1 { font-size: 22pt; margin: 0 0 8pt; line-height: 1.2; }
.mp-sheet h2 { font-size: 15pt; margin: 18pt 0 4pt; break-after: avoid; }
.mp-sheet p { margin: 4pt 0 0; }
.mp-sheet .legend { border: 0.75pt solid #111; padding: 8pt 9pt; margin-top: 12pt; }
.mp-sheet table { width: 100%; border-collapse: collapse; table-layout: fixed; margin-top: 6pt; }
.mp-sheet thead { display: table-header-group; }
.mp-sheet tr { break-inside: avoid; }
.mp-sheet th { text-align: left; padding: 4pt 8pt 4pt 0; vertical-align: bottom; }
.mp-sheet th.loc { font-size: 15pt; padding-top: 18pt; }
.mp-sheet thead tr:last-child th { border-bottom: 1.5pt solid #111; }
.mp-sheet td { padding: 4pt 8pt 4pt 0; border-bottom: 0.75pt solid #777; vertical-align: top; overflow-wrap: anywhere; }
.mp-sheet .r { text-align: right; }
.mp-sheet .b { font-weight: 700; }
.mp-sheet .chk { text-align: right; padding-right: 0; }
.mp-sheet .box { display: inline-block; width: 14pt; height: 14pt; border: 1.2pt solid #111; }
.mp-sheet .foot { margin-top: 18pt; font-size: 10pt; color: #444; }
`.trim();
}

export interface PrintableSheet {
  /** A complete HTML document (shared as a file on native). */
  html: string;
}

/** The document definition as a complete, print-styled HTML document in `lang`. */
export function sheetHtml(definition: TDocumentDefinitions, lang: string): PrintableSheet {
  const content = Array.isArray(definition.content) ? definition.content : [definition.content];
  const { text: footerText, pageContent } = footerParts(definition.footer);
  const title = definition.info?.title ?? '';
  const body = [
    ...content.map(block),
    footerText ? `<p class="foot">${escapeHtml(footerText)}</p>` : '',
  ].join('\n');
  const html = `<!doctype html>
<html lang="${escapeHtml(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
${sheetCss(lang, pageContent)}
</style>
</head>
<body>
<main class="mp-sheet">
${body}
</main>
</body>
</html>
`;
  return { html };
}
