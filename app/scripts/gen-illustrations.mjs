// SPDX-License-Identifier: GPL-3.0-only
// Generates the in-app illustration set (docs/architecture.md section 13, task T30):
// src/ui/illustrations/assets/<id>-light.svg and <id>-dark.svg, optimised with SVGO.
// Run with `npm run gen:illustrations` after changing a drawing or the palette.
//
// Art direction ("one bay of the rack"): every illustration is a single piece of gear standing on
// a steel shelf in front of a pine-tinted back panel, the flat 2D counterpart of the storage rack
// on the marketing site. One 120 x 120 grid, flat fills in two tones per object, 4-unit round
// strokes for straps and handles, corner radii of 3 to 8 on objects and 18 on the panel. Colours
// are the Quiet Ledger tokens (docs/design/canvas/kit.css) plus a kraft and an amber accent.
// No text, no logos, nothing that depends on page styles.
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { optimize } from 'svgo';
import { SVGO_CONFIG } from './check-illustrations.mjs';

const outDir = fileURLToPath(new URL('../src/ui/illustrations/assets/', import.meta.url));

/** Role -> colour, per theme. The first rows are kit.css tokens (pinet, ink3, pine, pined ...). */
const PALETTES = {
  light: {
    panel: '#DBEAE4',
    under: '#C5DAD1',
    shelf: '#33403B',
    pine: '#0F5C4D',
    deep: '#0A4338',
    teal: '#2F8F7A',
    mint: '#9FE0CD',
    water: '#8ECCC1',
    white: '#FFFFFF',
    grey: '#C9D1CC',
    steel: '#77837D',
    ink: '#14201C',
    cream: '#F4EED3',
    kraft: '#DCC998',
    kraftD: '#B9A36A',
    amber: '#E9B45C',
    amberD: '#B5761F',
  },
  dark: {
    panel: '#1F3D35',
    under: '#172E28',
    shelf: '#7C8782',
    pine: '#6FCDB5',
    deep: '#3E9C87',
    teal: '#2F8F7A',
    mint: '#BFEBDD',
    water: '#A5D6CE',
    white: '#F1F5F3',
    grey: '#A9B5AF',
    steel: '#7C8782',
    ink: '#0E1412',
    cream: '#EFE6B0',
    kraft: '#C9B983',
    kraftD: '#96865A',
    amber: '#E9B45C',
    amberD: '#C9933A',
  },
};

/* Small shape helpers; `c` is the palette of the theme being drawn. */
const r = (x, y, w, h, rx, fill) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}"${rx ? ` rx="${rx}"` : ''} fill="${fill}"/>`;
const circ = (cx, cy, rad, fill) => `<circle cx="${cx}" cy="${cy}" r="${rad}" fill="${fill}"/>`;
const p = (d, fill) => `<path d="${d}" fill="${fill}"/>`;
const line = (d, stroke, w = 4) =>
  `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

/** The shared bay: tinted back panel, steel shelf at y = 94, a soft shadow under it. */
const bay = (c) =>
  r(0, 0, 120, 120, 18, c.panel) + r(0, 100, 120, 4, 0, c.under) + r(0, 94, 120, 6, 0, c.shelf);

const DRAWINGS = {
  // Backpack with a bedroll on top and a water bottle in the side pocket.
  goBag: (c) =>
    r(21, 54, 13, 36, 4, c.water) +
    r(24, 47, 7, 9, 2, c.teal) +
    r(20, 74, 16, 20, 4, c.teal) +
    r(38, 20, 44, 15, 7.5, c.kraft) +
    r(47, 20, 5, 15, 0, c.kraftD) +
    r(68, 20, 5, 15, 0, c.kraftD) +
    r(32, 33, 56, 61, 13, c.pine) +
    p('M32 46a13 13 0 0 1 13-13h30a13 13 0 0 1 13 13v9a6 6 0 0 1-6 6H38a6 6 0 0 1-6-6z', c.deep) +
    r(41, 66, 38, 22, 6, c.deep) +
    line('M48 73h24', c.mint, 3) +
    r(45, 40, 6, 26, 2, c.mint) +
    r(69, 40, 6, 26, 2, c.mint) +
    r(44, 56, 8, 7, 2, c.cream) +
    r(68, 56, 8, 7, 2, c.cream),

  // Jerrican: the self-filled water container.
  waterTank: (c) =>
    r(34, 22, 16, 12, 3, c.deep) +
    p('M30 40a8 8 0 0 1 8-8h30l22 14v40a8 8 0 0 1-8 8H38a8 8 0 0 1-8-8z', c.teal) +
    r(56, 40, 24, 8, 4, c.panel) +
    p('M60 54c-6 8-10 13-10 18a10 10 0 0 0 20 0c0-5-4-10-10-18z', c.mint) +
    r(36, 58, 4, 28, 2, c.deep) +
    r(80, 58, 4, 28, 2, c.deep),

  // Three bottles from a pack.
  bottledWater: (c) =>
    [22, 49, 76]
      .map(
        (x) =>
          r(x + 6, 34, 10, 7, 2, c.pine) +
          p(
            `M${x + 7} 41h8v5c4 2 7 6 7 11v31a6 6 0 0 1-6 6h-10a6 6 0 0 1-6-6V57c0-5 3-9 7-11z`,
            c.water,
          ) +
          r(x, 62, 22, 14, 0, c.white) +
          r(x, 66, 22, 4, 0, c.teal),
      )
      .join(''),

  // A small stack of tins.
  cans: (c) => {
    const can = (x, y, label, band) =>
      r(x, y, 32, 28, 3, c.grey) +
      r(x, y + 6, 32, 16, 0, label) +
      r(x, y + 12, 32, 4, 0, band) +
      r(x, y, 32, 3, 1.5, c.steel);
    return (
      can(26, 66, c.pine, c.mint) + can(62, 66, c.cream, c.amber) + can(44, 38, c.teal, c.cream)
    );
  },

  // Food-grade bucket with a pine lid, as on the rack.
  riceBucket: (c) =>
    line('M33 52q27 40 54 0', c.steel, 3) +
    p('M32 46h56l-5 44a4 4 0 0 1-4 4H41a4 4 0 0 1-4-4z', c.white) +
    p('M78 46h10l-5 44a4 4 0 0 1-4 4h-6z', c.grey) +
    r(27, 36, 66, 12, 4, c.pine) +
    r(27, 44, 66, 4, 2, c.deep) +
    r(45, 58, 26, 24, 5, c.mint) +
    `<g fill="${c.pine}"><ellipse cx="51" cy="65" rx="1.8" ry="4" transform="rotate(-35 51 65)"/><ellipse cx="59" cy="63" rx="1.8" ry="4" transform="rotate(20 59 63)"/><ellipse cx="66" cy="68" rx="1.8" ry="4" transform="rotate(-20 66 68)"/><ellipse cx="54" cy="74" rx="1.8" ry="4" transform="rotate(65 54 74)"/><ellipse cx="63" cy="76" rx="1.8" ry="4" transform="rotate(40 63 76)"/></g>`,

  // Hard case with the cross in pine (no red, as in the rest of the product).
  firstAidKit: (c) =>
    line('M48 44v-5a5 5 0 0 1 5-5h14a5 5 0 0 1 5 5v5', c.steel) +
    r(22, 42, 76, 52, 8, c.white) +
    p('M22 82h76v4a8 8 0 0 1-8 8H30a8 8 0 0 1-8-8z', c.grey) +
    r(33, 42, 8, 10, 2, c.steel) +
    r(79, 42, 8, 10, 2, c.steel) +
    r(55, 50, 10, 30, 2, c.pine) +
    r(45, 60, 30, 10, 2, c.pine),

  // Three cells with amber caps.
  batteries: (c) =>
    [26, 50, 74]
      .map(
        (x) =>
          r(x + 6, 38, 8, 6, 2, c.steel) +
          r(x, 42, 20, 52, 5, c.pine) +
          p(`M${x} 47a5 5 0 0 1 5-5h10a5 5 0 0 1 5 5v11H${x}z`, c.amber) +
          r(x, 58, 20, 3, 0, c.amberD) +
          r(x + 13, 64, 3, 24, 1.5, c.deep),
      )
      .join(''),

  // Head torch: elastic band and the lamp unit.
  headlamp: (c) =>
    `<ellipse cx="60" cy="58" rx="36" ry="22" fill="none" stroke="${c.pine}" stroke-width="9"/>` +
    `<ellipse cx="60" cy="58" rx="36" ry="22" fill="none" stroke="${c.mint}" stroke-width="2" stroke-dasharray="6 7"/>` +
    r(40, 56, 40, 34, 9, c.ink) +
    r(44, 50, 32, 10, 4, c.steel) +
    circ(60, 74, 11, c.amber) +
    circ(60, 74, 6, c.cream),

  // Crank radio: speaker, tuning window, antenna and crank.
  radio: (c) =>
    line('M84 50l14-28', c.steel, 3) +
    circ(98, 22, 3, c.steel) +
    line('M98 72h8v-12', c.steel) +
    circ(106, 58, 3.5, c.ink) +
    r(20, 48, 78, 46, 8, c.pine) +
    r(20, 48, 78, 8, 4, c.deep) +
    circ(46, 74, 14, c.deep) +
    circ(46, 74, 9, c.mint) +
    circ(46, 74, 4, c.deep) +
    r(68, 62, 22, 9, 2, c.cream) +
    r(77, 62, 2, 9, 0, c.amberD) +
    circ(79, 82, 6, c.mint),

  // Single burner on a gas canister.
  stove: (c) =>
    p('M60 22c8 8 11 13 11 18a11 11 0 0 1-22 0c0-5 3-10 11-18z', c.amber) +
    p('M60 33c4 4 5 6 5 9a5 5 0 0 1-10 0c0-3 1-5 5-9z', c.cream) +
    line('M40 48l-6-8M80 48l6-8', c.steel) +
    r(36, 48, 48, 6, 3, c.ink) +
    r(54, 54, 12, 8, 0, c.steel) +
    p('M38 76a14 14 0 0 1 14-14h16a14 14 0 0 1 14 14v12a6 6 0 0 1-6 6H44a6 6 0 0 1-6-6z', c.teal) +
    r(38, 74, 44, 12, 0, c.cream) +
    r(38, 78, 44, 4, 0, c.amber),

  // Filter cartridge with a cup of clean water.
  waterFilter: (c) =>
    r(41, 20, 14, 10, 3, c.deep) +
    r(34, 28, 28, 58, 7, c.teal) +
    r(34, 42, 28, 26, 0, c.cream) +
    line('M39 49h18M39 55h18M39 61h18', c.kraftD, 2) +
    r(43, 86, 10, 8, 0, c.steel) +
    p('M76 62h24l-3 28a4 4 0 0 1-4 4H83a4 4 0 0 1-4-4z', c.white) +
    p('M77 72h22l-2 18a4 4 0 0 1-4 4H83a4 4 0 0 1-4-4z', c.water) +
    p('M88 36c-4 5-6 8-6 11a6 6 0 0 0 12 0c0-3-2-6-6-11z', c.water),

  // The inventory checklist.
  clipboard: (c) =>
    r(30, 22, 60, 72, 6, c.kraft) +
    r(30, 86, 60, 8, 0, c.kraftD) +
    r(36, 32, 48, 56, 3, c.white) +
    r(47, 16, 26, 14, 4, c.steel) +
    circ(60, 22, 3, c.panel) +
    [42, 58]
      .map((y) => r(42, y, 10, 10, 3, c.pine) + line(`M44.5 ${y + 5}l2 2 3.5-4`, c.white, 2))
      .join('') +
    r(42, 74, 10, 10, 3, c.grey) +
    r(57, 44.5, 21, 5, 2.5, c.grey) +
    r(57, 60.5, 15, 5, 2.5, c.grey) +
    r(57, 76.5, 19, 5, 2.5, c.grey),

  // Kraft bag with a paw badge, and a bowl.
  petFood: (c) =>
    r(22, 28, 50, 12, 3, c.kraftD) +
    p('M22 38h50v50a6 6 0 0 1-6 6H28a6 6 0 0 1-6-6z', c.kraft) +
    r(22, 38, 50, 3, 0, c.kraftD) +
    circ(47, 66, 16, c.deep) +
    `<g fill="${c.white}"><ellipse cx="47" cy="70.5" rx="6.5" ry="5"/><circle cx="38.5" cy="64" r="2.6"/><circle cx="44" cy="59.500" r="2.6"/><circle cx="50" cy="59.500" r="2.6"/><circle cx="55.5" cy="64" r="2.6"/></g>` +
    p('M78 78h26l-3 12a5 5 0 0 1-5 4H86a5 5 0 0 1-5-4z', c.teal) +
    r(76, 75, 30, 5, 2.5, c.deep),

  // Steel toolbox with pine latches.
  toolbox: (c) =>
    line('M44 50v-8a6 6 0 0 1 6-6h20a6 6 0 0 1 6 6v8', c.steel, 5) +
    r(20, 62, 80, 32, 6, c.teal) +
    p('M20 56a8 8 0 0 1 8-8h64a8 8 0 0 1 8 8v10H20z', c.pine) +
    r(20, 64, 80, 3, 0, c.deep) +
    r(30, 58, 10, 16, 3, c.cream) +
    r(80, 58, 10, 16, 3, c.cream) +
    r(52, 74, 16, 6, 3, c.deep),
};

mkdirSync(outDir, { recursive: true });
for (const f of readdirSync(outDir)) if (f.endsWith('.svg')) rmSync(outDir + f);

let total = 0;
for (const [id, draw] of Object.entries(DRAWINGS)) {
  for (const [theme, c] of Object.entries(PALETTES)) {
    const raw = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">${bay(c)}${draw(c)}</svg>`;
    // Two passes so the output is a fixed point of SVGO (the CI check re-optimises and compares).
    const once = optimize(raw, SVGO_CONFIG).data;
    const data = optimize(once, SVGO_CONFIG).data;
    writeFileSync(`${outDir}${id}-${theme}.svg`, data);
    total += Buffer.byteLength(data);
  }
}
console.log(
  `Wrote ${Object.keys(DRAWINGS).length * 2} illustrations, ${(total / 1024).toFixed(1)} KB.`,
);
