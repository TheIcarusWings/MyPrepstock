// SPDX-License-Identifier: GPL-3.0-only
// The desktop chunk (docs/design/desktop-web.md §12 rule 2): everything the desktop web layout adds,
// loaded lazily by AppShell only while `useLayout() !== 'compact'` on the web. A phone and the native
// builds never request it. Its strings are the `desktop` namespace, loaded with it.
export { DesktopChrome } from './DesktopChrome';
export { default as ExpiringDesk } from './expiring/ExpiringDesk';
export { default as InventoryDesk } from './inventory/InventoryDesk';
export { default as SettingsDesk } from './settings/SettingsDesk';
