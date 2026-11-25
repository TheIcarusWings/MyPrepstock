// SPDX-License-Identifier: GPL-3.0-only
// The Expiring screen in a real browser on the test-flag build (docs/architecture.md 19 T11): the
// canvas sample household (`?seed=sample`, which also completes onboarding), the tab badge, a
// press-and-hold on a row, Used from the menu, Undo, and no request to any host but localhost.
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { completeOnboarding } from './onboarding-helper';
import { FLAGS, FLAGS_HOST } from './ports';

function recordHosts(context: BrowserContext) {
  const hosts = new Set<string>();
  context.on('request', (request) => {
    const url = new URL(request.url());
    if (['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol)) hosts.add(url.host);
  });
  return hosts;
}

const row = (page: Page, batchId: string) => page.locator(`[data-batch-id="${batchId}"]`);

for (const mode of ['ios', 'md'] as const) {
  test(`expiring (${mode}): counts, badge, long-press menu, Used, Undo`, async ({ page, context }) => {
    const hosts = recordHosts(context);
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(error.message));

    // The sample household is dated 24 Nov 2026: the page's clock is fixed there (timers still run).
    await page.clock.setFixedTime(new Date('2026-11-24T10:00:00'));
    await page.goto(`${FLAGS}/?seed=sample&fake=off&mode=${mode}`);
    await expect(page.getByTestId('page-dashboard')).toBeVisible();
    // The tab badge counts expired + within 7 days.
    await expect(page.getByTestId('expiring-badge')).toHaveText(/^3/);

    await page.getByTestId('tab-expiring').click();
    await expect(page.getByTestId('page-expiring')).toBeVisible();
    await expect(page.getByTestId('expiring-count')).toHaveText(
      '8 batches to act on in the next 90 days',
    );
    await expect(page.getByTestId('section-expired')).toHaveText('Expired1');
    await expect(page.getByTestId('section-d7')).toHaveText('Within 7 days2');
    await expect(page.getByTestId('section-d30')).toHaveText('Within 30 days2');
    await expect(page.getByTestId('section-d90')).toHaveText('Within 90 days3');
    await expect(page.getByTestId('section-later')).toHaveText('Next after that');
    await expect(row(page, 'b_jerrican')).toContainText('Refill 18 days');

    // Press and hold the Leite row: the menu opens; Used takes the whole batch.
    const leite = row(page, 'b_leite_a');
    const box = await leite.boundingBox();
    if (!box) throw new Error('row has no box');
    await page.mouse.move(box.x + 40, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(800);
    await page.mouse.up();
    const menu = page.getByTestId('expiring-menu');
    await expect(menu).toBeVisible();
    await menu.getByTestId('menu-used').click();

    await expect(leite).toHaveCount(0);
    const toast = page.getByTestId('undo-toast');
    await expect(toast).toContainText('Used 2 × Leite UHT meio-gordo 1 L');
    await expect(page.getByTestId('expiring-count')).toHaveText(
      '7 batches to act on in the next 90 days',
    );
    await expect(page.getByTestId('expiring-badge')).toHaveText(/^2/);

    await toast.getByRole('button', { name: 'Undo' }).click();
    await expect(leite).toHaveCount(1);
    await expect(page.getByTestId('expiring-count')).toHaveText(
      '8 batches to act on in the next 90 days',
    );
    await expect(page.getByTestId('expiring-badge')).toHaveText(/^3/);

    expect([...hosts].filter((h) => h !== FLAGS_HOST)).toEqual([]);
    expect(problems).toEqual([]);
  });
}

test('expiring: empty state on a new install, no badge', async ({ page }) => {
  await completeOnboarding(page);
  await expect(page.getByTestId('expiring-badge')).toHaveCount(0);
  await page.getByTestId('tab-expiring').click();
  await expect(page.getByTestId('expiring-empty')).toContainText('Nothing to act on');
});
