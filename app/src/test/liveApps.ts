// SPDX-License-Identifier: GPL-3.0-only
// The apps that tests started (test/boot.ts). Repositories find the database through one global
// context (data/context.ts), so a snapshot write or a reminder reconcile of an app a test has
// already unmounted would otherwise land in the next test's database and change what that test
// sees. Unmounting stops every trigger and timer (App.tsx `begin()`); this waits for the work
// already under way, after each test (test/setup.ts).

interface Idle {
  whenIdle(): Promise<void>;
}

const live = new Set<{ backup: Idle; notifications: Idle }>();

export function trackTestApp(services: { backup: Idle; notifications: Idle }): void {
  live.add(services);
}

/** Resolves once every tracked app has finished its writes; forgets them. */
export async function settleTestApps(): Promise<void> {
  const apps = [...live];
  live.clear();
  for (const app of apps) {
    await app.backup.whenIdle().catch(() => undefined);
    await app.notifications.whenIdle().catch(() => undefined);
  }
}
