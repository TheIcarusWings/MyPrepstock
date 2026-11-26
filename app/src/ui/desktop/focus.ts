// SPDX-License-Identifier: GPL-3.0-only
// Focus helpers of the desktop layout (docs/design/desktop-web.md §7): the visible page, its heading,
// the inventory search and a row of a table. Pages stay mounted in Ionic's outlets, so "visible"
// means the page that is not hidden.

/** The tab page on screen (Ionic hides the others with `.ion-page-hidden`). */
export function visiblePage(doc: Document = document): HTMLElement | null {
  const pages = Array.from(doc.querySelectorAll<HTMLElement>('.mp-tabs .ion-page:not(.ion-page-hidden):not(.mp-tabs)'));
  return pages.find((p) => !p.closest('.ion-page-hidden') && !p.closest('.mp-embed')) ?? null;
}

/** Retries `fn` on the next frames until it returns true (a lazy page may still be loading). */
export function retry(fn: () => boolean, tries = 30): void {
  if (fn() || tries <= 0) return;
  window.setTimeout(() => retry(fn, tries - 1), 33);
}

/** The skip link: focus the page's heading, else its first focusable element. */
export function focusVisiblePage(): void {
  retry(() => {
    const page = visiblePage();
    if (!page) return false;
    const target =
      page.querySelector<HTMLElement>('[data-desk-heading]') ??
      page.querySelector<HTMLElement>('h1') ??
      page.querySelector<HTMLElement>('a, button, input');
    if (!target) return false;
    if (!target.hasAttribute('tabindex') && !/^(A|BUTTON|INPUT)$/.test(target.tagName)) target.tabIndex = -1;
    target.focus();
    return document.activeElement === target;
  });
}

/** `/`: the inventory search field (§6). */
export function focusInventorySearch(): void {
  retry(() => {
    const field = document.querySelector<HTMLInputElement>(
      '.mp-tabs .ion-page:not(.ion-page-hidden) [data-testid="inventory-search"]',
    );
    if (!field || field.offsetParent === null) return false;
    field.focus();
    field.select();
    return document.activeElement === field;
  });
}
