// SPDX-License-Identifier: GPL-3.0-only
// Minimal CSS reader used by gen-theme.mjs and by the token-parity test.
// It understands rule blocks, one level of @media nesting and `--custom: value;` declarations.

/** Removes /* comments *\/. */
export function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

/**
 * Parses a stylesheet into `[{ media, selector, decls }]` where `decls` maps every declaration
 * name to its trimmed value. `media` is '' for top-level rules.
 */
export function parseBlocks(css) {
  const src = stripComments(css);
  const out = [];
  let i = 0;
  function readUntil(chars) {
    let j = i;
    while (j < src.length && !chars.includes(src[j])) j++;
    const text = src.slice(i, j);
    i = j;
    return text;
  }
  function parseDecls(body) {
    const decls = {};
    // Values never contain ';' in the files we read (no data: URLs), so a plain split is enough.
    for (const part of body.split(';')) {
      const idx = part.indexOf(':');
      if (idx < 0) continue;
      const name = part.slice(0, idx).trim();
      if (!name) continue;
      decls[name] = part.slice(idx + 1).trim();
    }
    return decls;
  }
  function parseLevel(media) {
    while (i < src.length) {
      const header = readUntil(['{', '}']).trim();
      if (i >= src.length) return;
      if (src[i] === '}') {
        i++;
        return;
      }
      i++; // '{'
      if (header.startsWith('@media')) {
        parseLevel(header.replace(/\s+/g, ' '));
      } else {
        const start = i;
        const end = src.indexOf('}', start);
        out.push({
          media,
          selector: header.replace(/\s+/g, ' '),
          decls: parseDecls(src.slice(start, end)),
        });
        i = end + 1;
      }
    }
  }
  parseLevel('');
  return out;
}

/** The declarations of the first block with exactly this selector (and media), or undefined. */
export function findBlock(blocks, selector, media = '') {
  return blocks.find((b) => b.selector === selector && b.media === media)?.decls;
}

/** Only the `--custom` properties of a declaration map. */
export function customProps(decls) {
  return Object.fromEntries(Object.entries(decls).filter(([k]) => k.startsWith('--')));
}
