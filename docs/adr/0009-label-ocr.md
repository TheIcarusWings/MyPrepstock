# ADR-0009: Reading energy and net quantity from a label photo, on the device

**Status:** accepted and implemented, 27 Nov 2026 (owner: "lets build that"). Proposed 26 Nov 2026 (research spike); owner decisions at the end; as built in "Implementation" below. The field test with real photos follows on this build.

## Context
The owner asked on 26 Nov 2026 for a way to "scan the product details with the camera to get that info easier", because Open Food Facts is sometimes wrong about calories, size and weight. The fields we need are few: energy per 100 g/ml (and per serving or per pack when that is all the label gives), and the net quantity, including multipacks ("6 x 1,5 L").

The binding rules from `CLAUDE.md` and `architecture.md` limit the options:
- the reading runs on the device and offline (after any first-use download);
- no Google code (no ML Kit, no Play Services), so Android works on de-Googled phones;
- no upload or cloud OCR, so the App Store privacy label stays **Data Not Collected**;
- dependencies must be GPL-3.0-compatible and must not block App Store distribution under `LICENSE-APPSTORE-EXCEPTION.md`;
- budgets (§18.1): measured on `main` today, initial JS is 326.1 of 350 KB (24 KB left) and the PWA precache is 4,271 of 4,608 KB (337 KB left). An OCR engine cannot go into either one;
- labels come in 10 languages and three script families: Latin (en, pt-PT, es, fr, de, it, pl), Cyrillic (ru) and CJK (ja, zh-Hans).

ADR-0003 already settled the same trade-off for barcodes: one WASM engine in the WebView, with assets served locally and never from a CDN.

## Options

Versions and dates come from the npm registry and the vendors' own documentation, checked on 26 Nov 2026. "gz" means the gzip transfer size, measured here.

| # | Platform | Engine | Licence | Offline | Size | Languages | Accuracy notes | Effort |
|---|---|---|---|---|---|---|---|---|
| 1 | iOS | Apple Vision `VNRecognizeTextRequest`, accurate level (iOS 13+; revision 3 from iOS 16) | System framework | Yes, on the device | 0 bytes | en, fr, it, de, es, pt, zh-Hans/Hant, plus ja and ko from iOS 16; ru/uk reported in iOS 16+ lists. Check with `supportedRecognitionLanguages()` at run time. Polish is not listed, but it is Latin script and reads with `en`. | Best of all the options on photos: deskew, perspective and glare handling are built in, and it returns line boxes. | Small custom plugin: about 150 lines of Swift plus about 40 of TS, 2–3 days. No suitable plugin exists (see below). |
| 1b | iOS | VisionKit `DataScannerViewController` (live, iOS 16+, A12 chip or newer) | System framework | Yes | 0 bytes | Same as Vision | Good, but it is a full-screen native UI on top of the WebView and gives less control. Not needed for a single still photo. | 3–4 days |
| 2 | Android | Tesseract 5 through Tesseract4Android 4.8.0 (JitPack, Tesseract 5.5.0) | Apache-2.0 | Yes | Native libraries about 3–4 MB per ABI (estimate) plus traineddata | Any tessdata language | Same engine as option 4, about 2× faster natively. | 4–6 days: a new plugin, JNI artefact and native file management |
| 2x | Android | ML Kit Text Recognition v2, bundled (`com.google.mlkit:text-recognition`) | Proprietary (ML Kit terms) | Yes | About 4 MB per script per ABI | Latin, zh, ja, ko, Devanagari; no Cyrillic model | Good | **Forbidden.** It is Google's closed SDK and carries Google client libraries even in the bundled form. The unbundled form needs Play Services. ADR-0003 already ruled it out. (Google Maven was not reachable from the research container, so the dependency tree was not re-checked today.) |
| 3 | Any (WebView) | PaddleOCR PP-OCR mobile on ONNX Runtime Web 1.31.1 (released 26 Oct 2026) | Apache-2.0 models; MIT runtime | Yes, after download | Runtime wasm 14.8 MB (3.8 MB gz). PP-OCRv4 mobile det 4.7 MB (4.4 MB gz) plus zh/en/ja rec 10.8 MB (10.0 MB gz). Latin and East-Slavic rec models are separate. First use: about 9–18 MB per script. | PP-OCRv5 mobile rec covers zh/en/ja; Latin and East-Slavic have their own models | Better than Tesseract on photos, because the DB text detector handles skew and glare | 6–10 days: detector post-processing, CTC decoding and dictionaries in TS |
| 4 | Any (WebView) | **tesseract.js 7.0.0** (15 Dec 2025) with tesseract.js-core 6.1.2, LSTM-only build | Apache-2.0; traineddata Apache-2.0 (npm `@tesseract.js-data/*` 1.0.0, MIT packaging) | Yes, after download | Engine: SIMD LSTM wasm 2.86 MB (**1.06 MB gz**) + glue 24 KB gz + worker 34 KB gz + API 10 KB gz. Traineddata: see the table below. | 100+ languages, including all 10 | Clean images: 12/12 fields. Phone-like photos: 1/12 raw, 10/12 after preprocessing (prototype below). | 3–5 days for the engine service and downloads, plus the capture UI |
| 5 | Any (WebView) | Scribe.js 0.18.3 (15 Nov 2026) | **AGPL-3.0** | Yes | 47 MB package; built on Tesseract | Same as Tesseract | Better layout handling | **Rejected.** AGPL third-party code cannot take our App Store additional permission, and its network clause adds obligations. |
| 6 | Any (WebView) | tesseract-wasm 0.11.0 (BSD-2-Clause) | BSD-2 | Yes | Smaller than tesseract.js | Tesseract languages | Same engine; single maintainer; slower release pace | Possible substitute for option 4 if tesseract.js stalls |
| 7 | Browser | Shape Detection API `TextDetector` | n/a | n/a | 0 bytes | Unspecified | Behind a flag in Chromium only; missing from WebKit and Firefox; on Android it is backed by Play Services | **Rejected:** not standard, and Google-backed where it exists |

Existing Capacitor OCR plugins, inspected from their npm tarballs:
- `@jcesarmobile/capacitor-ocr` 0.3.0 (7 Feb 2026, MIT): Vision on iOS, `com.google.mlkit:text-recognition` on Android.
- `capacitor-vision` 0.0.16 (2023): `play-services-mlkit-text-recognition`.
- `@capacitor-community/image-to-text` 8.0.0 (23 Nov 2026): Firebase ML Vision and Analytics on Android, under the Hippocratic License, which is not GPL-compatible.

All three link Google code on Android, so none can be used as is. Their iOS halves (60–130 lines of Swift) confirm the size estimate for our own iOS-only plugin.

## Prototype (26 Nov 2026, in the research container)
Setup: tesseract.js 7.0.0 in Node 22 with the local core and `4.0.0_best_int` traineddata from npm; no network at run time. Labels were HTML tables in en, pt-PT, ru, ja and zh-Hans, screenshotted with headless Chrome. Variants:
- **clean:** the screenshot as is;
- **photo:** rotated 3°, ×1.5, blurred, with noise, a glossy highlight and JPEG q60;
- **photo + preprocessing (p2):** grayscale, 3×3 median, auto-contrast, deskew by projection profile, then page-segmentation mode 6 (a single block);
- **tiny:** the photo at 0.6×, about 5 px x-height.

Scoring counts the expected non-null fields (kcal per 100, kcal per serving, net quantity) that `parseLabelText` returned exactly. Times are for one image on one core of a 2.1 GHz server CPU; worker start-up was 0.15–0.4 s per language.

| Variant | en | pt-PT | ru | ja | zh-Hans | Total | Time per image |
|---|---|---|---|---|---|---|---|
| clean | 3/3 | 3/3 | 2/2 | 2/2 | 2/2 | **12/12** | 0.25–0.5 s |
| photo, raw (default page segmentation) | 0/3 | 0/3 | 1/2 | 0/2 | 0/2 | 1/12 | 0.1–0.35 s |
| photo + p2 (mode 6) | 3/3 | 1/3 | 2/2 | 2/2 | 2/2 | **10/12** | 0.4–0.9 s |
| tiny | 0 | 0 | 0 | 0 | 0 | 0/12 | — (no text found) |

What the prototype shows:
- **Preprocessing decides the outcome.** Without it, Tesseract finds almost no text on a photo that a person reads easily. Deskew plus single-block segmentation is the biggest gain. A local-mean (adaptive) threshold *hurt* on these images, and so did a naive table-rule removal; neither should be applied blindly.
- **Resolution matters.** Text below about 10 px x-height is lost. The capture should crop the full-resolution photo to the framing box, not downscale the whole frame.
- **Typical OCR errors** were 365 for 385, 干焦 for 千焦, 能重 for 能量, `kcai` for `kcal`, and a header row turned to noise. The parser now handles the confusions it can, and the kJ/kcal cross-check flags the rest (the pt case returned 365 with an `energyMismatch` warning).
- Mid-range phones are about 2–4× slower than this core, so expect 1–3 s per photo, which is fine for a single still. Apple Vision is expected to do clearly better on real glossy and curved packs. That has to be confirmed on a device; the container has no iOS.
- Limits: the labels are synthetic, there are 5 of them, they are flat, and they use one typeface. A test with real photos is a required step before shipping (see Risks).

Scripts and images: `gen.mjs`, `shoot.sh`, `degrade.py`, `prep2.py` and `ocr.mjs` in the spike's scratchpad. They are not committed, because they are throw-away tools.

## Is full OCR needed?
Yes, recognition has to read whole lines, because the engines are line recognisers. A character whitelist (digits plus `kJ kcal g ml`) breaks the keywords and CJK text. What is *not* needed is layout understanding: the extractor works on lines in reading order, keywords and numbers. The narrowing happens in the capture instead:
- the user frames **only the nutrition table** in one shot, and the **net quantity** (often on the front) in an optional second shot;
- each shot is cropped to the framing box at full sensor resolution;
- the image is preprocessed: grayscale, light denoise, auto-contrast and deskew; upscale only when the x-height is under about 20 px; no global binarisation;
- the language data loaded is the app language plus `eng` (kcal, kJ and g are Latin even on CJK labels).

## The extractor (`app/src/domain/labelText.ts`, proof of concept)
It is pure TypeScript with no I/O, and is not wired into the UI. `parseLabelText(text)` returns `kcalPer100`, `kcalBasis` (g or ml), `kcalPerServing` with `servingSize`, `kcalPerPack`, `net {count, amount, unit}` and `warnings`.
- **Normalisation:** NFKD fold, diacritics removed and lower case, applied to keywords and text alike, so "Énergie", full-width digits, ㎏ and ℓ all match. Fixes O→0 and l/I/|→1 inside numbers, `kcaI`/`kcai`, I→l after a number, and 干焦/干卡.
- **Numbers:** decimal commas ("1,5"), thousands with a dot, comma or space when exactly 3 digits follow ("1.500", "1 530"), and "0,750" kept as a decimal.
- **Energy:** kJ and kcal tokens in every script (кДж, ккал, 千焦, 千卡/大卡, キロカロリー), a combined "kJ/kcal 180/42" header, and US "Calories 230". kJ is converted to kcal by dividing by 4.184. Plausibility limits: at most 900 kcal per 100. kJ and kcal are cross-checked within 2 kcal or 2.5 %. The reference-intake footnote is ignored.
- **Columns:** "per 100 g/ml", serving ("per serving (30 g)", "1食(30g)当たり", "por porção", "порция", "每份"…) and pack ("per can", "1本", "每包"…) headers are taken in the order they appear before the energy row, and the n-th value is matched to the n-th header. With no header, the first value is taken as per 100 and the result carries `per100Assumed`.
- **Net quantity:** first the keywords in all 10 languages (net weight, peso líquido, Füllmenge, poids net (but not *égoutté*), масса нетто, 内容量, 净含量…). Then the ℮ mark. Then multipacks in either order ("6 x 1,5 L", "1,5 L x 6", "500ml×24本", Cyrillic х). Last, a guessed largest quantity, which sets `netQuantityGuessed`. US-only units are converted (`netQuantityConverted`); a metric value in parentheses is preferred.
- **Tests:** `app/tests/unit/domain/labelText.test.ts` has 46 cases. They cover realistic tables in all 10 languages, OCR noise, and three outputs copied verbatim from the prototype's degraded photos. All pass, along with the domain purity test.

The result is always shown in a review sheet for the user to confirm field by field (the same pattern as the Open Food Facts suggestion, §10.2 rule 5). It never overwrites a product unseen.

## Decision (recommendation): (c) hybrid, shipped in two steps
1. **A single WebView engine first: tesseract.js** on Android, on the PWA, and initially on iOS too. It sits behind a `LabelReaderService` interface in `services/labelReader/` (the same shape as `ScannerService`), lazy-loaded, with `corePath`, `workerPath` and `langPath` all pointing at our own origin. It never falls back to jsDelivr, and a Playwright test asserts that, as for zxing. One implementation means one test surface, and it works on de-Googled phones and in the PWA.
2. **Then Apple Vision on iOS**, through a small in-repo Capacitor plugin (iOS only, like the purchases plugin). It downloads nothing and reads photos more accurately; the same interface is used and the extractor is shared.

Native Tesseract on Android is **not** recommended. It is the same engine and accuracy as the WASM build, a new native artefact to maintain, and only about 2× faster on a one-off still. PaddleOCR on ONNX stays the fallback if real-photo tests show Tesseract is not good enough. Its cost is about 9–18 MB per script and roughly twice the engineering.

## First-use download design
- **What is downloaded:**
  - the engine (SIMD LSTM wasm plus glue, about 1.13 MB gz; the non-SIMD wasm only if SIMD is missing);
  - the language data for the scripts the user needs.
- **When:** only when the user first taps "Read label". A sheet states the size and asks to continue; "Not now" keeps manual entry.
- **From where:**
  - PWA: our own origin, as static assets left out of the precache (`globIgnores`) and runtime-cached CacheFirst, the same as the Cyrillic font cut. `connect-src 'self'` already allows it. The existing `worker-src blob:` and `'wasm-unsafe-eval'` cover the tesseract worker and wasm, so the CSP does not change.
  - Native: the files ship inside the app binary, so nothing is downloaded. Alternatively they are fetched from the same origin to keep the binary small (an owner decision).
- **Storage:** Cache Storage. tesseract.js's own IndexedDB cache is turned off (`cacheMethod: 'none'`). The file is checked against a hash. "Delete all data" removes it.
- **Offline:** after the first download, everything works offline. Before it, the button explains that the download needs a connection, once.

Sizes per pack (`4.0.0_best_int`, gz as served):

| Pack | Files | Size |
|---|---|---|
| Engine (always) | core wasm + JS | 1.13 MB |
| Latin, minimal | `eng` | 2.95 MB |
| Latin, per language (optional with `eng`) | `por` 1.39, `spa` 2.10, `fra` 0.71, `deu` 1.33, `ita` 1.66, `pol` 2.64 | 0.7–2.6 MB each |
| Cyrillic | `rus` (+ `eng`) | 2.68 MB (5.63 MB with `eng`) |
| Japanese | `jpn` (+ `eng`) | 2.03 MB (4.98 MB) |
| Chinese (Simplified) | `chi_sim` (+ `eng`) | 1.72 MB (4.67 MB) |
| **Typical first use** | engine + `eng` + app language | **about 4–6 MB** |
| Everything (all 10) | engine + all 10 | about 20.3 MB |

With the parser's diacritic-insensitive matching, `eng` alone reads the Latin-script labels well enough for the numbers and keywords. The per-language Latin files are an accuracy option, not a requirement.

## Consequences
- **Budgets:** nothing is added to the initial JS (dynamic import) or the precache (runtime cache). The lazy OCR chunk is about 1.13 MB plus language data, so §18.1 needs a new row: "Lazy OCR engine ≤ 1.3 MB gz, loaded on first label read". On native, putting the language data in the binary adds 3–20 MB to the app size, depending on the packs.
- **Privacy:** the images are processed on the device, never stored (the photo is dropped after reading) and never sent. The App Store label stays **Data Not Collected**. Things to update:
  - `architecture.md` §15.3 item 4: the camera is "used to read barcodes and, when you ask, the text of a label, on the device";
  - if packs are downloaded, §15.1 gains a static-file download from our own host, covered by item 8 (the hosting provider sees the IP address);
  - the `NSCameraUsageDescription` text, in en and pt-PT;
  - `docs/release/app-privacy-answers.md` gets re-checked.

  No new permission is needed.
- **Licences:** tesseract.js, its core and its traineddata are Apache-2.0, which is compatible with GPL-3.0; Apache-2.0 code under the App Store additional permission has no conflict. Apple Vision is a system framework. No AGPL or Hippocratic code is used, and no Google code.
- **Scanner ADR:** unchanged. The label reader reuses the camera stream code, but it is a separate service and a separate lazy chunk.

## Risks
- **Real-world accuracy** on curved, glossy, low-contrast or tiny-print packs is unproven: the prototype used synthetic labels only. Before a build task, run a field test with about 30 real photos from 3+ countries, on a mid-range Android and an iPhone, with a target of at least 80 % of fields correct after preprocessing. If it fails, re-evaluate PaddleOCR.
- **Column assignment:** tables without readable headers fall back to "first value = per 100" and flag it. The review sheet must show the basis clearly, and the user can switch per 100 / per serving / per pack.
- **Memory and speed on low-end Android:** a tesseract worker with a CJK model uses roughly 100–200 MB. Run one worker at a time, terminate it after reading, and time out at 15 s with a manual-entry fallback.
- **Vision languages vary by iOS version:** check `supportedRecognitionLanguages()` at run time, and fall back to the WASM engine for a language Vision does not offer.
- **Upstream pace:** the traineddata packages are static (2023). tesseract.js had a major release in Dec 2025. tesseract-wasm is a drop-in candidate if needed.
- **App Store 4.2:** the feature is a real native-feeling capture with an editable result, not a placeholder. No "coming soon" entry until it ships.

## Owner decisions needed
1. **Go / no-go** on the feature for v1.x, given about 2–3 weeks of work in total: engine service, capture and review UI (design by Fable), iOS Vision plugin, i18n, tests.
2. **Download size:** is about 4–6 MB on first use acceptable on the PWA (engine + `eng` + app language)?
3. **Native:** bundle the language data in the app binary (no download; +3–20 MB) or download on first use there too?
4. **Scripts at launch:** Latin only (`eng`, +`por` for pt-PT), or all three script families from the start?
5. **Hosting:** language packs served from our own web origin (adds one static download to the network inventory and privacy policy) — confirm.
6. **iOS step 2:** approve the small in-repo Swift plugin for Apple Vision (iOS only).
7. **Field test:** owner to provide or approve about 30 real label photos (not committed if they show brands, or only with permission).

## Sources (checked 26 Nov 2026)
- npm registry: `tesseract.js` 7.0.0 (2025-12-15), `tesseract.js-core` 6.1.2 (2025-12-15), `@tesseract.js-data/*` 1.0.0 (2023-09-04), `onnxruntime-web` 1.31.1 (2026-10-26), `scribe.js-ocr` 0.18.3 (AGPL-3.0, 2026-11-15), `tesseract-wasm` 0.11.0, `@gutenye/ocr-models` 1.4.2 (PP-OCRv4 ONNX), `@jcesarmobile/capacitor-ocr` 0.3.0, `capacitor-vision` 0.0.16, `@capacitor-community/image-to-text` 8.0.0, `@capacitor-mlkit/text-recognition` 8.2.2. Sizes measured from the packages.
- tesseract.js v7.0.0 release notes (relaxed-SIMD build, 15–35 % faster than v6): https://github.com/naptha/tesseract.js/releases
- Apple: VNRecognizeTextRequest and `supportedRecognitionLanguages(for:revision:)`: https://developer.apple.com/documentation/vision/vnrecognizetextrequest — Recognizing text in images: https://developer.apple.com/documentation/vision/recognizing-text-in-images — DataScannerViewController (iOS 16, A12+): https://developer.apple.com/documentation/visionkit/datascannerviewcontroller — WWDC22 "Capture machine-readable codes and text with VisionKit": https://developer.apple.com/videos/play/wwdc2022/10025
- Google ML Kit text recognition v2 on Android (bundled vs Play Services; about 4 MB per script per architecture): https://developers.google.com/ml-kit/vision/text-recognition/v2/android
- Tesseract4Android (Apache-2.0): https://github.com/adaptech-cz/Tesseract4Android — version mapping 4.8.0 = Tesseract 5.5.0 from the F-Droid listing of "OCR (Tesseract)": https://f-droid.org/packages/org.totschnig.ocr.tesseract/
- PaddleOCR 3.0 technical report (PP-OCRv5): https://arxiv.org/abs/2507.05595 — PP-OCRv5 mobile rec ONNX: https://huggingface.co/PaddlePaddle/PP-OCRv5_mobile_rec_onnx
- Not reachable from the research container (proxy refused): Google Maven, Hugging Face API, several blogs. The ML Kit dependency tree and the exact PP-OCRv5 file sizes were therefore not re-measured.

## Owner decisions (26 Nov 2026)

The owner accepted the recommendations:

1. **Build the feature:** yes, after a field test with about 30 real label photos from the owner
   (pending).
2. **First-use download on the PWA:** accepted. It only happens on the first tap of "Read from
   label", with the size shown first.
3. **Android language data:** downloaded on first use, not bundled, and kept for offline use.
4. **Scripts at launch:** the app language plus English. Others download when needed.
5. **Hosting:** language packs are served from app.myprepstock.com. The privacy texts gain one
   line about it.
6. **iPhone:** the in-repo Apple Vision plugin ships from the start, so there is no download
   on iPhone.

## Implementation (27 Nov 2026, updated 1 Dec 2026)

Built on the `label-ocr` branch, following the decisions above. Where it differs from the text
above, this section is the record.

- **Service:** `app/src/services/labelReader/` (`LabelReaderService`, lazy, one engine at a time,
  terminated after each reading, 15 s limit), architecture §10.9. Extractor
  `app/src/domain/labelText.ts` (extended: kJ of the per-100 column, drained weight, Dutch and Greek
  words, more OCR confusions) and `app/src/domain/labelRead.ts` (rows, confidence, marks on the photo,
  `applyRead` into the check card with the source `label`).
- **tesseract.js-core 7.0.0, not 6.1.2.** tesseract.js 7.0.0 declares `tesseract.js-core ^7.0.0`
  (both published 15 Dec 2025; 6.1.2 is the 6.x maintenance release). The worker and the core speak
  one protocol, so the core the library depends on is the one served; the prototype in Node already
  resolved 7.0.0. The core 7 adds a relaxed-SIMD build: the app picks relaxed SIMD, SIMD or plain at
  run time and downloads only that one. Sizes as served (gzip): engine 1.10 MB in total (wasm
  1.08 MB, glue 24 KB, worker 34 KB, API chunk 8 KB); language data as in the table above
  (`eng` 2.95 MB, `por` 1.39 MB …). Typical first use: 4.1 MB (en) to 5.5 MB (pt-PT).
- **Where the files live.** `dist/ocr/engine-7.0.0-core-7.0.0/` and `dist/ocr/lang-4.0.0_best_int/`
  (`scripts/ocr-assets.ts`, copied from node_modules at build time, each file's size and SHA-256 in
  `virtual:mp-ocr-assets`; NOTICE and the Apache-2.0 text beside them). Versioned paths, so a native
  build asks for exactly the files it was built with; an engine upgrade must keep the old folder on
  the site for as long as older native builds are in use.
- **After an app update** (owner decision, 1 Dec 2026) the device keeps only the files of the
  current version: on the web the older `ocr/` entries of the `mp-ocr` cache are deleted (the
  reader's own chunks there are left alone), on Android the older folders under
  `Directory.Data/ocr/` and any file the current version does not list (a stale `.part`). It runs
  lazily, once a session after the first status check of "Read from label", never while a reading
  or a download runs; one that starts meanwhile waits for it (`ocrReader.ts`, `AssetStore.prune`).
- **How Android finds the origin:** the web app's own origin, `OCR_ORIGIN` =
  https://app.myprepstock.com (a build may set `VITE_OCR_ORIGIN` for staging). The download runs in
  the `@capacitor/file-transfer` plugin (owner decision, 1 Dec 2026, replacing the deprecated
  Filesystem `downloadFile`; MIT, its native library needs only Kotlin and AndroidX, allowlisted for
  Android only and required by `scripts/check-android-deps.mjs`) into `Directory.Data/ocr/`, with
  progress and the SHA-256 check as before, and the WebView loads the files back through Capacitor's
  file URL, which is on its own origin, so the CSP does not change. `dist/ocr/` is removed from the
  native copies by `scripts/strip-native-ocr.mjs` (`capacitor:copy:after`).
- **PWA precache.** The precache had 45 KB of room, so not only the files but the reader's own chunks
  (screens and strings, service, tesseract.js API, camera) are left out of it and cached at run time
  in `mp-ocr` with the data. Offline before the first download, the check step itself says that a
  one-time download is needed and offers typing.
- **A `.gz` served with `Content-Encoding: gzip`** (vite preview does this; some hosts too) arrives
  unpacked; the reader accepts the file packed or unpacked (both hashes are recorded) and tesseract.js
  reads either.
- **Deskew** projects the ink *edges* rather than dark pixels: on a photo with a dark surround the
  dark-pixel profile followed the background, not the text.
- **iPhone never downloads the reading engine** (owner decision, 1 Dec 2026). Apple Vision covers all
  ten app languages on iOS 16 and later; Polish reads with Vision's English model. The languages are
  checked at run time (`supportedRecognitionLanguages`); when Vision lacks one (iOS 15 has no
  Japanese, Russian or Chinese), the reading ends on the could-not-read screen with "Type it instead"
  and a line saying iOS 16 or later can read that alphabet. There is no WebAssembly engine, no download
  screen and no `ocr/` folder on iPhone: `services/labelReader/visionReader.ts` is the whole iPhone
  service, and the WebAssembly reader is never loaded there. This keeps decision 6 ("no download on
  iPhone") without exception and drops the fallback named under Risks.
- **Languages:** the app language plus English at first use. The design has no "Label language" control
  on the capture or result screen, so another alphabet is chosen on the could-not-read screen
  ("The label uses another alphabet", label-check.md §4.3).
- **Tested:** unit tests for the extractor, the result rows, the preprocessing maths, the reader life
  cycle with a mock engine, the Vision service with a mock plugin (a missing language ends as "could
  not read", never a download), the downloads (Android through a mock of file-transfer) and the
  budget; end to end (`tests/e2e/label-ocr.spec.ts`) with the real engine and a test-flag camera stub
  on synthetic labels. On the synthetic fixtures the field-test helper scores 19/20 fields; it is not
  evidence about real packs. Device checks: `docs/release/test-matrix.md` L1–L10.
- **Field test** (decision 1, still to run): `npm run field-test -- <folder> --lang <app language>`
  (`scripts/field-test.mjs`, development only) prints accuracy per field for a folder of photos and a
  `labels.json` of what each label says.

