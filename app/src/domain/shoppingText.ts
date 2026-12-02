// SPDX-License-Identifier: GPL-3.0-only
// MyPrepstock — the shopping list as plain text (docs/design/shopping-list.md SL 10): what is still to
// buy (not ticked, not left out), in shop order, for messages and notes. No reasons, no emoji, no
// markup. Pure: the words and numbers come in as formatters, so the same function serves every
// language.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.

import { shopOrder, type ShoppingLine } from './shopping';
import type { Category, Id } from './types';

export interface ShoppingTextFormat {
  /** "Shopping list, 24 Nov 2026". */
  heading: string;
  /** The aisle's name as shown in the app ("Water", "Tools & other"). */
  aisle(categoryId: Id): string;
  /** The line's name (product name, checklist label, typed text, or "Water" for a plain amount). */
  name(line: ShoppingLine): string;
  /** A count in the app's number format ("12", "1 000"). */
  count(n: number): string;
  /** A plain amount with its unit ("17.5 L", "5,320 kcal"). */
  plain(line: ShoppingLine): string;
  /** Upper case in the app language (a no-op where the script has no case). */
  upper(text: string): string;
  locale?: string;
}

/** One line of the text: `- 12 × Água mineral 1.5 L`, `- Water, 17.5 L`, or the name alone. */
export function shoppingTextLine(line: ShoppingLine, f: ShoppingTextFormat): string {
  const name = f.name(line);
  if (line.plain) return `- ${name}, ${f.plain(line)}`;
  if (line.count !== null && line.count > 0) return `- ${f.count(line.count)} × ${name}`;
  return `- ${name}`;
}

/** SL 10 "Share as text": heading, a blank line, then aisles in capitals with a blank line between. */
export function shoppingText(
  lines: readonly ShoppingLine[],
  categories: readonly Category[],
  f: ShoppingTextFormat,
): string {
  const open = lines.filter((l) => !l.checked && !l.leftOut);
  const groups = shopOrder(open, categories, f.name, f.locale);
  const parts = [f.heading];
  for (const g of groups) {
    parts.push('', f.upper(f.aisle(g.categoryId)), ...g.lines.map((l) => shoppingTextLine(l, f)));
  }
  return `${parts.join('\n')}\n`;
}
