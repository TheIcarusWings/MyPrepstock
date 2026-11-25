# ADR-0006: Notification scheduling strategy

**Status:** accepted, 24 Nov 2026.

## Context
Reminders must work offline with no server and no Google services, so they are local notifications. iOS keeps at most 64 pending local notifications per app. Android needs `POST_NOTIFICATIONS` at runtime from Android 13, and exact alarms need a permission that Google Play policy and users treat as sensitive. Data changes constantly (items added, used, dates edited), so whatever was scheduled goes stale. The PWA has no reliable offline notifications without a push server.

## Decision
- **Plan, then reconcile.** A pure function turns the current data into the full list of reminders. A scheduler compares it with what the OS has pending and cancels or schedules the difference. Nothing is patched incrementally.
- **Budget of 60** on every platform: the kit review is always kept, then the soonest reminders. The rest are picked up by later reconciles.
- **Reconcile often:** app start, resume, data change (debounced), settings change, permission change, local midnight. After a reboot the plugin restores its alarms; the next app open reconciles.
- **Stable ids** from a hash of a readable key (`exp:2027-03-31:30`), so scheduling is idempotent.
- **Grouping:** one notification per due date and threshold.
- **One time of day:** every reminder fires at the user's chosen time; that is the quiet-hours rule.
- **Inexact alarms on Android;** the exact-alarm permission is removed from the manifest.
- **Permission is asked in context,** after the first dated save, through a pre-permission sheet; never in onboarding.
- **PWA:** in-app reminders only, shown on the dashboard. The same in-app list is the fallback on native when notifications are denied.

## Consequences
- Scheduling bugs become diffing bugs in a pure function with a fake backend, which are easy to test.
- A user who never opens the app for months gets the soonest 60 reminders and the kit review, which brings them back.
- Android reminders can arrive late under battery optimisation; Settings explains it.
- Notification text is fixed when scheduled; a language change triggers a reconcile.
- No push infrastructure, no Firebase.
