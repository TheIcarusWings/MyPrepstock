# App icon v2: the tin stack

Status: chosen by the owner on 1 Dec 2026 ("go with 2E"). Brief: `icon-v2-brief.md`.

## What was shown

Review sheet: <https://claude.ai/artifact/WpJQo7GZ3b1ZMHVLmFh1Js>. Eight directions in two styles.

- Style 1, hand-drawn outline in pine and mint (after the owner's reference sheets): 1A pantry crate,
  1B water jug and tin, 1C go-bag.
- Style 2, the app's photographs: 2A tin, 2B water cans, 2C go-bag (the existing cut-outs on a pale
  tile), 2D the go-bag picture and 2E the tin-stack picture, both whole.

The owner chose **2E**: `docs/site/gear-originals/tins.png` as it is. No new image was generated.

## What a photograph changes

- The sources in `app/resources/` are still SVG, so `npm run gen:icons` is unchanged; they now embed
  the picture and are written by `app/scripts/gen-icon-sources.py` (`npm run gen:icon-sources`).
- Full picture: iOS icon, apple-touch-icon, store icons, PWA tile, self-hosted icons.
- Cut-out (rembg) on a ground: iOS dark (dark ground), Android adaptive foreground (transparent,
  inside the 66 dp safe circle), PWA maskable (inside the 80 % circle), splash mark.
- `ic_launcher_background` changed from pine to the photo's backdrop, `#DDDCDD`: the dark green tins
  would not show on pine.
- A photograph cannot be one colour, so the Android themed icon, the notification icon and the iOS
  tinted icon use a drawn tin stack on the old 100 x 100 box. The notification icon drops the label
  bands so it stays legible at 24 dp.
- PWA precache: the photo icons are about 275 KB heavier than the old ones and broke the 4.5 MB
  budget. The 512 px, maskable and apple-touch icons are left out of the precache (the browser only
  reads them at install); `icon-192.png` stays in, because the reminders sheet shows it offline.
  The budget is 5 MB since the essentials picker landed on main (`docs/architecture.md` §18.1).
- Licence: the picture is a generated third-party asset, not GPL (`app/resources/NOTICE.txt`).

## Not done here

- Store screenshots do not show the icon and were not regenerated.
- The outline style (Style 1) could still be used for category icons and empty states later; that is
  a separate decision for the owner.
- The website still uses its own favicon and images.
