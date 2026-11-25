# ADR-0003: One WASM barcode scanner instead of ML Kit plugins

**Status:** accepted; the owner should confirm, because it changes a line of `CLAUDE.md`.

## Context
`CLAUDE.md` and two canvas notes (Scan, Scan-Android) say: native Capacitor scanner plugin on iOS and Android, ZXing WebAssembly only as the PWA fallback. The research of 24 Nov 2026 found that every ready-made Capacitor 8 scanner plugin links Google ML Kit on Android (`@capacitor/barcode-scanner`, `@capacitor-mlkit/barcode-scanning`, `capacitor-barcode-scanner`), and one also needs Play Services. That breaks the binding "no Google dependencies" rule. The browser's own `BarcodeDetector` is backed by Play Services on Android and does not exist on iOS.

## Decision
- Use `barcode-detector/ponyfill` (zxing-wasm, MIT) with `getUserMedia` inside the WebView on **iOS, Android and the PWA**. Always the ponyfill, never the native `BarcodeDetector`.
- Bundle the `.wasm` as an app asset and point the library at it; it is never fetched from a CDN.
- Hide it behind `ScannerService` so an implementation can be swapped per platform.
- T24 may evaluate Apple Vision on iOS only (plugin restricted with `ios.includePlugins`), if WASM scanning on iPhone proves too slow.

Where the plan and the earlier rule conflict, the "no Google" rule wins, and the plan (confirmed later than the canvas notes) already reflects that.

## Consequences
- One scanner implementation and one test surface; the PWA and the native apps behave the same.
- No Google code in the Android build; CI checks the dependency tree.
- About 1 MB of WASM in the bundle, loaded lazily.
- Decoding is slower than a native scanner but adequate for EAN and UPC; torch support depends on the WebView (hidden where unavailable).
- Camera permission goes through the WebView (`NSCameraUsageDescription`, Android `CAMERA`), which Capacitor 8 supports without a second prompt.
- `CLAUDE.md`'s barcode line should be reworded to match (open question Q4).
