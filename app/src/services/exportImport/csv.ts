// SPDX-License-Identifier: GPL-3.0-only
// CSV text: writer and parser (docs/architecture.md 10.5.2). UTF-8 with a BOM, comma separated, CRLF
// line ends, RFC 4180 quoting. Cells that start with `=`, `+`, `-`, `@`, a tab or a carriage return
// are prefixed with `'` so a spreadsheet does not run them as formulas; the parser removes that
// prefix again.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.

export const BOM = '﻿';

const TRIGGERS = /^[=+\-@\t\r]/;
const GUARDED = /^'[=+\-@\t\r]/;

/** Spreadsheet formula injection guard for a text cell. */
export function guardFormula(value: string): string {
  return TRIGGERS.test(value) ? `'${value}` : value;
}

/** Undoes `guardFormula`. */
export function unguardFormula(value: string): string {
  return GUARDED.test(value) ? value.slice(1) : value;
}

function quote(cell: string): string {
  return /[",\r\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell;
}

/** Rows of already guarded cells to CSV text: BOM first, CRLF after every row. */
export function writeCsv(rows: ReadonlyArray<ReadonlyArray<string>>): string {
  return BOM + rows.map((r) => r.map(quote).join(',') + '\r\n').join('');
}

/** CSV text to rows of cells. Accepts a BOM, CRLF, LF or CR line ends and quoted cells with line breaks. */
export function parseCsv(input: string): string[][] {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let started = false; // anything seen on this line, so the end of a file is not an empty row
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i] as string;
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else quoted = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"' && cell === '') {
      quoted = true;
      started = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
      started = true;
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      if (started || cell !== '') {
        row.push(cell);
        rows.push(row);
      }
      row = [];
      cell = '';
      started = false;
    } else {
      cell += ch;
      started = true;
    }
  }
  if (started || cell !== '') {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}
