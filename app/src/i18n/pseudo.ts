// SPDX-License-Identifier: GPL-3.0-only
// The en-XA pseudo-locale (docs/architecture.md 14.5): dev and test builds only (`?pseudo=1`). Every
// translated string comes out about 40% longer, accented and in brackets, so layouts can be checked
// for overflow and clipped text before real translations exist, and a string that skipped i18n stands
// out (no brackets). Applied as an i18next post-processor on the final text.

export const PSEUDO_LOCALE = 'en-XA';

const PLAIN = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const ACCENTS = [...'áƀçðéƒĝĥîĵķļɱñöþǫŕšţûṽŵẋýžÅƁÇÐÉƑĜĤÎĴĶĻṀÑÖÞǪŔŠŢÛṼŴẌÝŽ'];
const ACCENTED: ReadonlyMap<string, string> = new Map(
  [...PLAIN].map((ch, i) => [ch, ACCENTS[i] ?? ch]),
);

/**
 * Padding words. One of them is twelve letters long, like the compound nouns of German or Polish
 * that cannot break, so a container that only fits short words shows up too.
 */
const FILLER = ['ļöñĝéŕ', 'ţéẋţ', 'Ŵéîţéŕšţüƒƒé', 'šţŕîñĝ', 'ŵöŕð', 'þáðð'];

/** "Cancel" → "[Çáñçéļ ļöñ]": accented, about 40% longer, bracketed. Digits and spaces are kept. */
export function pseudoLocalize(text: string): string {
  if (text.trim() === '') return text;
  const accented = [...text].map((ch) => ACCENTED.get(ch) ?? ch).join('');
  const letters = [...text.replace(/\s/g, '')].length;
  let extra = Math.ceil(letters * 0.4);
  const pad: string[] = [];
  for (let i = 0; extra > 0; i += 1) {
    const word = FILLER[i % FILLER.length] ?? '';
    const piece = [...word].slice(0, extra).join('');
    pad.push(piece);
    extra -= [...piece].length;
  }
  return `[${accented} ${pad.join(' ')}]`;
}

let enabled = false;

/** Turns the pseudo-locale on or off (dev flag `?pseudo=1`, tests). */
export function setPseudoLocale(on: boolean): void {
  enabled = on;
}

export function pseudoLocaleEnabled(): boolean {
  return enabled;
}
