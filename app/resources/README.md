# Icon and splash sources (T23)

The MyPrepstock icon is **the tin-stack photograph**: three banded food tins in pine, cream and
amber on a light studio backdrop, one of the pictures already used in the app (icon v2, chosen by the
owner on 1 Dec 2026; `docs/design/icon-v2.md`). No text, so it needs no translation. Where a
photograph cannot be used (one colour only), a **drawn tin stack** stands in for it.

The files here are written by `scripts/gen-icon-sources.py` from
`docs/site/gear-originals/tins.png`: do not edit them by hand. The photograph is a generated
third-party asset, not GPL: see `NOTICE.txt`.

| File | Used for |
|---|---|
| `icon.svg` | iOS app icon (1024, full bleed), `apple-touch-icon`, store listing icons |
| `icon-dark.svg`, `icon-tinted.svg` | iOS 18+ dark appearance (the cut-out on a dark ground) and tinted appearance (the drawn stack in greys) |
| `icon-foreground.svg` | Android adaptive foreground: the cut-out on transparency, inside the 66 dp safe circle. The background layer is the colour `ic_launcher_background` (the photo's backdrop, `#DDDCDD`) |
| `icon-monochrome.svg` | Android 13+ themed icon layer (the drawn stack) |
| `notification.svg` | Android status-bar icon `ic_stat_myprepstock` (the drawn stack without label bands, white on transparency) |
| `icon-tile.svg`, `icon-maskable.svg` | PWA icons (192, 512, maskable 512) |
| `mark.svg`, `mark-dark.svg` | The cut-out alone: splash screens (light, dark); also fit for the website |
| `../../selfhost/assets/icon.svg`, `icon-512.png` | Self-hosted packages: StartOS (SVG, 40 KiB or less) and the Umbrel store icon |

The drawn stack is on a 100 × 100 box, scaled and centred like the old mark.

## Regenerating

Run in `app/`. A local Chromium is needed (`PW_CHROMIUM_PATH`, or Playwright's own); nothing is
downloaded and the generated files are committed, so builds never run these.

```
npm run gen:icon-sources  # resources/*.svg and selfhost/assets/ from the photograph (needs rembg)
npm run gen:icons          # icons and splash for iOS, Android and the PWA
npm run check:icons        # the adaptive foreground is not a solid colour (Zapstore)
npm run store:screenshots  # docs/release/screenshots/{ios,android}/<language>/ and the review sheets
```

Store screenshots (T34): six screens for each of the ten languages, App Store 6.9" (1320 × 2868) and
Android (1080 × 2400). Folder names are the App Store Connect codes of
`docs/release/app-store-metadata/` (`en`, `pt-PT`, `es-ES`, `fr-FR`, `de-DE`, `it`, `pl`, `ru`, `ja`,
`zh-Hans`). The captions are in `scripts/store-captions.json`; the sample household's product names
in each language are in `tests/fixtures/store/names.json` (`?seed=store`, test-flag builds only).
`review-sheet-ios.png` and `review-sheet-android.png` show every set; `review-sheet.png` the icon
and splash. Japanese and Chinese need the Noto Sans CJK fonts installed (`fonts-noto-cjk`,
`fonts-noto-cjk-extra`); with `optipng` installed the PNGs are recompressed losslessly. One language
or platform: `node scripts/store-screenshots.mjs --lang=de --platform=ios`.

Splash: iOS uses `Splash.imageset` (light and dark, shown aspect-fill by `LaunchScreen.storyboard`);
Android uses the splash-screen theme attributes in `res/values/styles.xml` with `splash_icon` and
the colour `splash_background`, each with a night variant. Both stay up until `hideSplash()`.
