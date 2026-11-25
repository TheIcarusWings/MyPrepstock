# Manual device test matrix

Results of the manual real-device checks of `docs/architecture.md` §17. The owner runs these on
real hardware; each row records the device, OS version, app build, date and the result. Status is
one of: **not yet run**, **pass**, **fail** (with a note or issue link).

Devices:

- **iPhone:** a real iPhone on the current iOS, plus the oldest supported device available.
- **De-Googled Android:** GrapheneOS or LineageOS without Play Services.

## Scanning (T14)

| # | Check | Real iPhone | De-Googled Android | Notes |
|---|---|---|---|---|
| S1 | Scan an EAN-13 (for example a Portuguese 560… pack) | not yet run | not yet run | |
| S2 | Scan an EAN-8 | not yet run | not yet run | |
| S3 | Scan a UPC-A (12 digits are kept) | not yet run | not yet run | |
| S4 | Scan a UPC-E (stored as its 12-digit UPC-A form) | not yet run | not yet run | |
| S5 | Time to first decode of a clear EAN-13 after opening Scan, engine preloaded (budget ≤ 1.5 s; camera visible ≤ 1 s) | not yet run | not yet run | |
| S6 | Poor light: a dim kitchen cupboard | not yet run | not yet run | |
| S7 | Torch: button shown only where supported; turns the light on and off | not yet run | not yet run | iOS WebViews may not expose the torch: the button is then hidden |
| S8 | Airplane mode: Scan opens, the engine loads and codes are read; Offline chip/card shown | not yet run | not yet run | |
| S9 | Leaving Scan (other tab, background, lock) releases the camera (indicator off) | not yet run | not yet run | |
| S10 | "Enter barcode manually": bad check digit shows the error and "Use it anyway" | not yet run | not yet run | |
| S11 | No Google: scanning works with no Play Services installed | n/a | not yet run | |

## Camera permission (T14)

| # | Check | Real iPhone | De-Googled Android | Notes |
|---|---|---|---|---|
| P1 | First visit to Scan shows the system prompt over the viewfinder (R1); text in en and pt-PT | not yet run | not yet run | |
| P2 | Allow: the camera starts and codes are read | not yet run | not yet run | |
| P3 | Deny: "Camera access is off", Open Settings, Enter barcode manually (R2) | not yet run | not yet run | |
| P4 | Open Settings opens the app's page in system Settings | not yet run | not yet run | |
| P5 | Re-enable in Settings, return to the app: the camera starts without restarting the app | not yet run | not yet run | |
| P6 | Camera in use by another app shows "The camera is busy" (R3) | not yet run | not yet run | |

## Notifications (T17)

Local notifications only: nothing goes through a server, FCM or Play Services (§10.3, ADR-0006).
Use an item that expires soon so a threshold falls within minutes: set "Notify at" a few minutes
ahead and a threshold that matches the item (for example 3 days for an item dated 3 days ahead).

| # | Check | Real iPhone | De-Googled Android | Notes |
|---|---|---|---|---|
| N1 | Onboarding asks nothing about notifications (no sheet, no system prompt) | not yet run | not yet run | §10.3.5 rule 1 |
| N2 | First item saved with a date: the reminder sheet opens over Saved and previews that item's notification (R4); text in en and pt-PT | not yet run | not yet run | |
| N3 | "Allow reminders": the system prompt follows (iOS; Android 13+ `POST_NOTIFICATIONS`); allowed → Settings > Reminders shows the switch on | not yet run | not yet run | Android ≤ 12 grants without a prompt |
| N4 | "Not now": no system prompt; the sheet never appears again; the Dashboard shows the due reminders in the app | not yet run | not yet run | |
| N5 | A reminder arrives at the chosen time of day, with the title and body of §10.3.1 | not yet run | not yet run | Android: inexact alarm, may be a few minutes late |
| N6 | Two items with the same expiry date arrive as one notification ("Use soon: 2 items") | not yet run | not yet run | |
| N7 | Tapping a reminder opens the right screen: expiry and refill → Expiring; "Remind me in 7 days" → the item; kit review → Kit review. Also with the app closed (cold start) | not yet run | not yet run | |
| N8 | Changing "Notify at", a threshold or the language replaces what is pending (no duplicates, no stale text) | not yet run | not yet run | |
| N9 | Deny in the system settings: the Reminders banner and "Open Settings" (R5); returning to the app reads the permission again; nothing is delivered | not yet run | not yet run | |
| N10 | Notification cap: 80 dated batches → 60 pending (kit review among them); open the app after the first ones fire → the list tops back up to 60 | not yet run | not yet run | Count pending with Xcode / `adb shell dumpsys alarm` |
| N11 | Delete all data cancels every pending reminder | not yet run | not yet run | |
| N12 | Reboot with reminders pending: they still arrive (the plugin restores its alarms on Android; iOS keeps them) | not yet run | not yet run | §10.3.4 "Reboot" |
| N13 | Doze: phone idle and unplugged (or `adb shell dumpsys deviceidle force-idle`), a reminder still arrives, possibly late | n/a | not yet run | `allowWhileIdle`, inexact |
| N14 | Battery optimisation on and off: delivery with "Unrestricted" and with "Optimised"; the Settings help row opens the app's system page (R7) | n/a | not yet run | |
| N15 | No exact-alarm permission is requested or listed in the app's system permissions (`SCHEDULE_EXACT_ALARM`, `USE_EXACT_ALARM` removed) | n/a | not yet run | CI manifest check (T3) |
| N16 | No Google: reminders work with no Play Services installed | n/a | not yet run | |
| N17 | Android: the small notification icon renders (not a white square) and the "Reminders" channel appears in the app's notification settings | n/a | not yet run | The plugin's default icon is used until a monochrome icon exists |
