// SPDX-License-Identifier: GPL-3.0-only
// The few glyphs of the onboarding screens, copied from the artboards (24 px grid, 1.75 stroke; the
// stroke style comes from onboarding.css). Inline SVG: no icon font and no network (CSP, §15.2).
import type { ReactNode } from 'react';

function Glyph({ size, children }: { size: number; children: ReactNode }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24">
      {children}
    </svg>
  );
}

export const BackGlyph = () => (
  <Glyph size={22}>
    <path d="m15 6-6 6 6 6" />
  </Glyph>
);
export const MinusGlyph = () => (
  <Glyph size={20}>
    <path d="M5 12h14" />
  </Glyph>
);
export const PlusGlyph = () => (
  <Glyph size={20}>
    <path d="M12 5v14M5 12h14" />
  </Glyph>
);
export const ChevronGlyph = () => (
  <Glyph size={18}>
    <path d="m9 6 6 6-6 6" />
  </Glyph>
);
export const CheckGlyph = () => (
  <Glyph size={20}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </Glyph>
);
export const BrandGlyph = () => (
  <Glyph size={20}>
    <path d="M21 8 12 3 3 8v8l9 5 9-5zM3 8l9 5 9-5M12 13v8" />
  </Glyph>
);
export const NoAccountGlyph = () => (
  <Glyph size={22}>
    <circle cx="12" cy="12" r="9" />
    <path d="m8 12.5 2.8 2.8L16 9.8" />
  </Glyph>
);
export const OfflineGlyph = () => (
  <Glyph size={22}>
    <path d="M7 18a4 4 0 0 1-.6-7.95A6 6 0 0 1 9 6.8M12.5 6A6 6 0 0 1 18 10a4 4 0 0 1 2.5 6.5M17 18H7M3 3l18 18" />
  </Glyph>
);
export const LockGlyph = () => (
  <Glyph size={22}>
    <rect x="5" y="11" width="14" height="9" rx="2" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </Glyph>
);
