// SPDX-License-Identifier: GPL-3.0-only
// The layout check shared by tests/e2e/overflow.spec.ts (long languages, T31) and
// tests/e2e/large-text.spec.ts (200 % text, T20). `findProblems` runs in the page.
export interface Problem {
  kind: 'page-scroll' | 'outside' | 'clipped' | 'spills';
  what: string;
  detail: string;
}

/**
 * Runs in the page. Looks at every visible element of the shown screen (and open sheets):
 * - the document must not scroll horizontally;
 * - no element may reach past the viewport's left or right edge, unless it sits in a container that
 *   scrolls sideways on purpose;
 * - an element that clips its overflow (`overflow: hidden | clip`, or an ellipsis) must not have text
 *   wider or taller than its box, and no element's own text may spill out of its box.
 */
export function findProblems(): Problem[] {
  const problems: Problem[] = [];
  const vw = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > vw + 1) {
    problems.push({
      kind: 'page-scroll',
      what: 'document',
      detail: `${document.documentElement.scrollWidth} > ${vw}`,
    });
  }
  const describe = (el: Element) => {
    const id = el.closest('[data-testid]')?.getAttribute('data-testid') ?? '';
    const cls = typeof el.className === 'string' ? el.className.split(' ')[0] : '';
    const text = (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 60);
    return `${el.tagName.toLowerCase()}${cls ? `.${cls}` : ''}${id ? ` in [${id}]` : ''} "${text}"`;
  };
  const scrollsSideways = (el: Element) => {
    for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
      const o = getComputedStyle(a).overflowX;
      if ((o === 'auto' || o === 'scroll') && a.scrollWidth > a.clientWidth + 1) return true;
    }
    return false;
  };
  const visible = (el: Element) =>
    el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) &&
    !el.closest('.ion-page-hidden, [aria-hidden="true"], .ion-page-invisible');
  const hasOwnText = (el: Element) =>
    Array.from(el.childNodes).some(
      (n) => n.nodeType === Node.TEXT_NODE && /\S/.test(n.textContent ?? ''),
    );

  for (const el of Array.from(document.body.querySelectorAll('*'))) {
    if (!(el instanceof HTMLElement) || !visible(el)) continue;
    const style = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) continue; // visually hidden helpers
    if (style.position === 'absolute' && style.clip !== 'auto') continue;
    if (style.clipPath !== 'none') continue;
    if ((rect.right > vw + 1 || rect.left < -1) && !scrollsSideways(el) && hasOwnText(el)) {
      problems.push({
        kind: 'outside',
        what: describe(el),
        detail: `x ${Math.round(rect.left)}…${Math.round(rect.right)} of ${vw}`,
      });
    }
    const clipsX =
      ['hidden', 'clip'].includes(style.overflowX) || style.textOverflow === 'ellipsis';
    const clipsY = ['hidden', 'clip'].includes(style.overflowY);
    // Text that sticks out of its own box (and so over its neighbours) is a break too.
    if (
      !clipsX &&
      style.display !== 'inline' &&
      hasOwnText(el) &&
      el.clientWidth > 0 &&
      el.scrollWidth > el.clientWidth + 1
    ) {
      problems.push({
        kind: 'spills',
        what: describe(el),
        detail: `scrollWidth ${el.scrollWidth} > ${el.clientWidth}`,
      });
    }
    if (!clipsX && !clipsY) continue;
    if (!(el.textContent ?? '').trim()) continue;
    if (el.closest('ion-content') === el) continue;
    const wide = clipsX && el.scrollWidth > el.clientWidth + 1;
    const tall = clipsY && el.scrollHeight > el.clientHeight + 2;
    if ((wide || tall) && el.clientWidth > 0 && el.clientHeight > 0) {
      problems.push({
        kind: 'clipped',
        what: describe(el),
        detail: `${wide ? `scrollWidth ${el.scrollWidth} > ${el.clientWidth}` : ''}${
          tall ? ` scrollHeight ${el.scrollHeight} > ${el.clientHeight}` : ''
        }`.trim(),
      });
    }
  }
  return problems;
}
