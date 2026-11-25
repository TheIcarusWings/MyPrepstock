"""Cut the generated gear photos out of their grey backgrounds and write transparent WebP files.

Input:  docs/site/gear-originals/*.png  (the images as generated; see SOURCES.md there)
Output: site/public/img/gear/<name>.webp (480 px, transparent), rack-hero.webp (not cut out).
        headlamp and clipboard are kept as originals only; the page does not use them.
Needs:  pip install rembg onnxruntime pillow   (build-time only; nothing from here ships)
"""
import pathlib, sys
from PIL import Image
from rembg import remove, new_session

root = pathlib.Path(__file__).resolve().parents[2]
src = root / "docs/site/gear-originals"
out = root / "site/public/img/gear"
out.mkdir(parents=True, exist_ok=True)
session = new_session("isnet-general-use")
for f in sorted(src.glob("*.png")):
    im = Image.open(f).convert("RGB")
    if f.stem in ("headlamp", "clipboard"):
        continue
    if f.stem == "rack-hero":
        im.resize((1248, 832)).save(out / "rack-hero.webp", "WEBP", quality=80, method=6)
        continue
    cut = remove(im, session=session, post_process_mask=True)
    box = cut.getbbox()
    cut = cut.crop(box)
    side = max(cut.size)
    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    canvas.paste(cut, ((side - cut.width) // 2, side - cut.height))  # sit on the bottom edge
    canvas.resize((480, 480), Image.LANCZOS).save(out / f"{f.stem}.webp", "WEBP", quality=84, method=6)
    print(f.stem, box)
