// SPDX-License-Identifier: GPL-3.0-only
// Reminders end to end (docs/architecture.md 10.3, 19 T17) on the test-flag build, as a native
// target: a fake platform reporting iOS and the fake notification backend (`fake=platform,
// notifications`). From a clean profile: onboarding never asks; the first dated add opens the
// pre-permission sheet; "Not now" leaves reminders in the app, on the Dashboard; nothing leaves
// localhost. Then Settings > Reminders, with notifications refused in the system.
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { FLAGS, FLAGS_HOST } from './ports';

const NATIVE = `${FLAGS}/?fake=platform,notifications,off&platform=ios&mode=ios`;

function recordHosts(context: BrowserContext) {
  const hosts = new Set<string>();
  context.on('request', (request) => {
    const url = new URL(request.url());
    if (['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol)) hosts.add(url.host);
  });
  return hosts;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Three days from now in the browser's zone (the same machine): only the 7-day threshold has passed. */
function inThreeDays(): { year: number; month: number; day: number } {
  const d = new Date();
  d.setDate(d.getDate() + 3);
  return { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() };
}

async function onboard(page: Page) {
  await page.goto(NATIVE);
  await page.getByTestId('get-started').click();
  await page.getByTestId('continue').click();
  await page.getByTestId('finish').click();
  await expect(page.getByTestId('page-dashboard')).toBeVisible();
}

/** "Add without barcode" → An item → Leite, Food, an exact date in 3 days, 2 units, Pantry. */
async function addDatedItem(page: Page) {
  await page.getByTestId('tab-scan').click();
  await expect(page.getByTestId('page-scan')).toBeVisible();
  await page.getByTestId('scan-no-barcode').click();
  await page.getByRole('button', { name: 'An item' }).click();
  await page.getByTestId('add-name').fill('Leite meio-gordo');
  await page.getByTestId('add-continue').click();
  await page.getByTestId('cat-cat_food').click();
  // The label check (docs/design/label-check.md §3.1): no size or kcal for this item, so Skip.
  await page.getByTestId('chk-skip').click();
  await page.getByTestId('exact-toggle').click();
  const target = inThreeDays();
  // The month pager starts on next year.
  const shown = Number(await page.getByTestId('year').textContent());
  for (let y = shown; y > target.year; y--) await page.getByRole('button', { name: 'Previous year' }).click();
  await expect(page.getByTestId('year')).toHaveText(String(target.year));
  await page.getByTestId(`month-${pad(target.month)}`).click();
  await page.getByTestId(`day-${target.day}`).click();
  await page.getByTestId('qty-plus').click();
  await page.getByTestId('qty-done').click();
  await page.getByTestId('loc-loc_pantry').click();
  await expect(page.getByTestId('add-saved')).toBeVisible();
}

test('first dated add → the pre-permission sheet; "Not now" → reminders in the app, on the Dashboard', async ({
  page,
  context,
}) => {
  const hosts = recordHosts(context);
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));

  await onboard(page);
  // Onboarding never asks (§10.3.5 rule 1).
  await expect(page.getByTestId('prepermission-sheet')).toHaveCount(0);
  expect(
    await page.evaluate(
      () => (window as unknown as { __mpFakeNotifications: { calls: { requests: number } } }).__mpFakeNotifications.calls.requests,
    ),
  ).toBe(0);

  await addDatedItem(page);
  const sheet = page.getByTestId('prepermission-sheet');
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole('heading')).toHaveText('Want a reminder before this expires?');
  await expect(page.getByTestId('prepermission-preview')).toContainText('Use soon: Leite meio-gordo');
  await expect(page.getByTestId('prepermission-preview')).toContainText('2 units in Pantry expire in 30 days.');
  // The list follows the device locale ("90, 30, and 7" in en-US).
  await expect(sheet).toContainText(/90, 30,? and 7 days before an item expires/);

  await page.getByTestId('prepermission-not-now').click();
  await expect(sheet).toHaveCount(0);
  // Nothing was asked of the system and nothing is scheduled.
  const backend = await page.evaluate(() => {
    const b = (window as unknown as {
      __mpFakeNotifications: { calls: { requests: number; scheduled: number[][] }; pending: Map<number, unknown> };
    }).__mpFakeNotifications;
    return { requests: b.calls.requests, scheduled: b.calls.scheduled.length, pending: b.pending.size };
  });
  expect(backend).toEqual({ requests: 0, scheduled: 0, pending: 0 });

  // Done returns to Scan, where the add started.
  await page.getByTestId('saved-done').click();
  await page.getByTestId('tab-dashboard').click();
  await expect(page.getByTestId('page-dashboard')).toBeVisible();
  const area = page.getByTestId('dashboard-reminders');
  await expect(area).toBeVisible();
  await expect(area.getByTestId('reminder-row')).toHaveCount(1);
  await expect(area.getByTestId('reminder-row')).toContainText('Leite meio-gordo');
  await expect(area.getByTestId('reminder-row')).toContainText('Expires in 3 days');

  // A second dated add does not ask again.
  await addDatedItem(page);
  await page.waitForTimeout(500);
  await expect(page.getByTestId('prepermission-sheet')).toHaveCount(0);
  await page.getByTestId('saved-done').click();

  // The row opens Expiring; ✕ dismisses it.
  await page.getByTestId('tab-dashboard').click();
  await expect(page.getByTestId('page-dashboard')).toBeVisible();
  await area.getByTestId('reminder-row').first().getByRole('link').click();
  await expect(page.getByTestId('page-expiring')).toBeVisible();
  await page.getByTestId('tab-dashboard').click();
  await area.getByTestId('reminder-dismiss').first().click();
  await expect(area).toBeHidden();

  expect([...hosts].filter((h) => h !== FLAGS_HOST)).toEqual([]);
  expect(problems).toEqual([]);
});

test('Settings > Reminders with notifications refused: banner, Open Settings, inactive rows', async ({
  page,
  context,
}) => {
  const hosts = recordHosts(context);
  await page.addInitScript(() => {
    (window as unknown as { __mpFakeNotificationsOptions: unknown }).__mpFakeNotificationsOptions = {
      permission: 'denied',
    };
  });
  await page.goto(`${FLAGS}/?seed=sample&fake=platform,notifications,off&platform=ios&mode=ios`);
  await expect(page.getByTestId('page-dashboard')).toBeVisible();
  // Notifications are off, so the reminders are in the app.
  await expect(page.getByTestId('dashboard-reminders')).toBeVisible();
  await page.getByTestId('tab-settings').click();
  await page.getByTestId('row-reminders').click();
  await expect(page.getByTestId('denied-banner')).toContainText('Notifications are off for MyPrepstock');
  await expect(
    page.getByRole('switch', { name: 'First reminder, inactive while notifications are off' }),
  ).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByRole('switch', { name: 'Allow reminders' })).toHaveCount(0);
  await page.getByTestId('denied-open-settings').click();
  expect([...hosts].filter((h) => h !== FLAGS_HOST)).toEqual([]);
});

test('Allow reminders from Settings schedules them; the PWA build never asks', async ({ page, context }) => {
  const hosts = recordHosts(context);
  await page.goto(`${FLAGS}/?seed=sample&fake=platform,notifications,off&platform=ios&mode=ios`);
  await expect(page.getByTestId('page-dashboard')).toBeVisible();
  await page.getByTestId('tab-settings').click();
  await page.getByTestId('row-reminders').click();
  const allow = page.getByRole('switch', { name: 'Allow reminders' });
  await allow.click();
  await expect(allow).toHaveAttribute('aria-checked', 'true');
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as unknown as { __mpFakeNotifications: { pending: Map<number, unknown> } }).__mpFakeNotifications.pending.size,
      ),
    )
    .toBeGreaterThan(0);
  // With notifications delivered by the system, the Dashboard shows no in-app card.
  await page.getByTestId('tab-dashboard').click();
  await expect(page.getByTestId('dashboard-reminders')).toBeHidden();

  // The plain PWA (no fake platform): the browser note, no switch.
  await page.goto(`${FLAGS}/?seed=sample&fake=off&mode=ios`);
  await expect(page.getByTestId('page-dashboard')).toBeVisible();
  await page.getByTestId('tab-settings').click();
  await page.getByTestId('row-reminders').click();
  await expect(page.getByTestId('browser-note')).toBeVisible();
  await expect(page.getByRole('switch', { name: 'Allow reminders' })).toHaveCount(0);
  expect([...hosts].filter((h) => h !== FLAGS_HOST)).toEqual([]);
});
