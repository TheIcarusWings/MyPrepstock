// SPDX-License-Identifier: GPL-3.0-only
// Performance pass in the browser (docs/architecture.md 18.1, 19 T20). What a desktop Chromium can
// measure: cold start to an interactive Dashboard, tab switch, Inventory scrolling with 120 products
// (120 batches) and the add-flow step transitions, each without and with 4× CPU throttling (a rough
// stand-in for a mid-range 2020 Android). The numbers go to tests/screenshots/t20/performance.json
// and docs/release/test-matrix.md; the budgets themselves are measured on the real phones listed
// there. The assertions here are loose: they catch a regression of an order of magnitude, not a
// few milliseconds of CI noise.
import { writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { freezeClock } from './clock';
import { FLAGS } from './ports';

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, serviceWorkers: 'block' });

const results: Record<string, Record<string, number>> = {};
const record = (name: string, values: Record<string, number>) => {
  results[name] = { ...results[name], ...values };
};

test.afterAll(() => {
  writeFileSync('tests/screenshots/t20/performance.json', `${JSON.stringify(results, null, 2)}\n`);
});

async function throttle(page: Page, rate: number): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate });
}

/** Records, in the page, when an element with this test id first appears (ms since navigation). */
async function markWhenShown(page: Page, testId: string): Promise<void> {
  await page.addInitScript((id) => {
    const w = window as unknown as { __mpShownAt?: number };
    new MutationObserver((_m, observer) => {
      if (document.querySelector(`[data-testid="${id}"]`)) {
        w.__mpShownAt = performance.now();
        observer.disconnect();
      }
    }).observe(document, { subtree: true, childList: true });
  }, testId);
}

/** 120 products with one batch each: the sample's rows cloned straight into IndexedDB. */
async function grow(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('myprepstock');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(['products', 'batches'], 'readwrite');
          const products = tx.objectStore('products');
          const batches = tx.objectStore('batches');
          const all = products.getAll();
          const allBatches = batches.getAll();
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
          allBatches.onsuccess = () => {
            const sourceProducts = all.result as Array<Record<string, unknown>>;
            const sourceBatches = allBatches.result as Array<Record<string, unknown>>;
            let n = sourceProducts.length;
            for (let i = 0; n < 120; i++, n++) {
              const p = sourceProducts[i % sourceProducts.length]!;
              const b = sourceBatches.find((x) => x.productId === p.id) ?? sourceBatches[0]!;
              const id = `p_perf_${i}`;
              products.put({ ...p, id, name: `${String(p.name)} #${i}`, barcode: null });
              batches.put({ ...b, id: `b_perf_${i}`, productId: id });
            }
          };
        };
      }),
  );
}

for (const rate of [1, 4]) {
  test.describe(`performance, CPU ×${rate}`, () => {
    const key = `cpu${rate}x`;

    test('cold start to the interactive Dashboard, and a tab switch', async ({ page }) => {
      await freezeClock(page);
      await page.goto(`${FLAGS}/?seed=sample&fake=off&mode=md`);
      await expect(page.getByTestId('dashboard')).toBeVisible();
      // A cold start of the onboarded app (no seeding): a fresh load of the page.
      await markWhenShown(page, 'dashboard');
      await throttle(page, rate);
      await page.goto(`${FLAGS}/?fake=off&mode=md`);
      await expect(page.getByTestId('dashboard')).toBeVisible();
      const coldStart = await page.evaluate(() => (window as unknown as { __mpShownAt: number }).__mpShownAt);
      // Tab switch: tap to the Inventory list on screen.
      const tabSwitch = await page.evaluate(
        () =>
          new Promise<number>((resolve) => {
            const t0 = performance.now();
            new MutationObserver((_m, observer) => {
              const page = document.querySelector('[data-testid="page-inventory"]');
              if (page && !page.classList.contains('ion-page-hidden') && page.querySelector('[data-testid="inventory-row"]')) {
                observer.disconnect();
                requestAnimationFrame(() => resolve(performance.now() - t0));
              }
            }).observe(document, { subtree: true, childList: true, attributes: true });
            document.querySelector<HTMLElement>('[data-testid="tab-inventory"]')?.click();
          }),
      );
      record(key, { coldStartToDashboardMs: Math.round(coldStart), tabSwitchMs: Math.round(tabSwitch) });
      expect(coldStart).toBeLessThan(10_000 * rate);
    });

    test('Inventory with 120 products scrolls smoothly', async ({ page }) => {
      await freezeClock(page);
      await page.goto(`${FLAGS}/?seed=sample&fake=off&mode=md`);
      await expect(page.getByTestId('dashboard')).toBeVisible();
      await grow(page);
      await page.goto(`${FLAGS}/tabs/inventory?fake=off&mode=md`);
      await expect(page.getByTestId('inventory-row').first()).toBeVisible();
      await expect(page.getByTestId('inventory-counts')).toContainText('120');
      await throttle(page, rate);
      const frames = await page.evaluate(
        () =>
          new Promise<{ frames: number; ms: number; longest: number; virtual: string | null }>((resolve) => {
            const content = document.querySelector<HTMLElement>('[data-testid="page-inventory"] ion-content');
            const list = document.querySelector('[data-virtual]');
            void (content as unknown as { getScrollElement(): Promise<HTMLElement> })
              .getScrollElement()
              .then((scroller) => {
                const t0 = performance.now();
                let last = t0;
                let longest = 0;
                let frames = 0;
                const step = (now: number) => {
                  longest = Math.max(longest, now - last);
                  last = now;
                  frames += 1;
                  scroller.scrollTop += 40;
                  if (now - t0 < 2000) requestAnimationFrame(step);
                  else resolve({ frames, ms: now - t0, longest, virtual: list?.getAttribute('data-virtual') ?? null });
                };
                requestAnimationFrame(step);
              });
          }),
      );
      const fps = (frames.frames / frames.ms) * 1000;
      record(key, {
        inventoryScrollFps: Math.round(fps),
        inventoryScrollLongestFrameMs: Math.round(frames.longest),
      });
      expect(frames.virtual).toBe('true');
      expect(fps).toBeGreaterThan(rate === 1 ? 30 : 10);
    });

    test('add-flow step transitions', async ({ page }) => {
      await freezeClock(page);
      await page.goto(`${FLAGS}/add?kind=item&seed=sample&fake=off&mode=md`);
      await expect(page.getByTestId('add-name')).toBeVisible();
      await page.getByTestId('add-name').fill('Velas');
      await throttle(page, rate);
      /** Time from the tap to the next step painted. */
      const stepAfter = (testId: string) =>
        page.evaluate(
          (id) =>
            new Promise<number>((resolve) => {
              const flow = document.querySelector('[data-testid="add-flow"]')!;
              const before = flow.getAttribute('data-step');
              const t0 = performance.now();
              new MutationObserver((_m, observer) => {
                if (flow.getAttribute('data-step') !== before) {
                  observer.disconnect();
                  requestAnimationFrame(() => resolve(performance.now() - t0));
                }
              }).observe(flow, { attributes: true });
              document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!.click();
            }),
          testId,
        );
      const steps = [
        await stepAfter('add-continue'),
        await stepAfter('cat-cat_tools_other'),
        await stepAfter('no-expiry'),
        await stepAfter('qty-done'),
      ];
      record(key, {
        addStepMeanMs: Math.round(steps.reduce((a, b) => a + b, 0) / steps.length),
        addStepMaxMs: Math.round(Math.max(...steps)),
      });
      expect(Math.max(...steps)).toBeLessThan(1000 * rate);
    });
  });
}
