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
