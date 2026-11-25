"""Cut the generated gear photos out of their grey backgrounds and write transparent WebP files.

Input:  docs/site/gear-originals/*.png  (the images as generated; see SOURCES.md there)
Output: site/public/img/gear/<name>.webp (480 px, transparent), rack-hero.webp (not cut out).
        headlamp and clipboard are kept as originals only; the page does not use them.
Needs:  pip install rembg onnxruntime pillow   (build-time only; nothing from here ships)
"""
import pathlib, sys
import numpy as np
from PIL import Image
from rembg import remove, new_session

def clear_plastic(im, cut):
    """Clear bottles keep the studio background inside them, which shows as a pale slab on dark pages.
    Rebuild them as real transparency: highlights become white, shadows a dark blue-grey, and whatever
    matched the backdrop becomes see-through. Coloured parts (the caps) stay opaque."""
    rgb = np.asarray(im, dtype=np.float32) / 255.0
    mask = np.asarray(cut, dtype=np.float32)[..., 3] / 255.0
    h, w, _ = rgb.shape
    # backdrop: a vertical gradient estimated from the left and right edges
    edge = np.concatenate([rgb[:, :12], rgb[:, -12:]], axis=1).mean(axis=1)  # (h, 3)
    bg = np.repeat(edge[:, None, :], w, axis=1)
    lum = rgb.mean(axis=2)
    bl = bg.mean(axis=2)
    sat = rgb.max(axis=2) - rgb.min(axis=2)
    light = np.clip((lum - bl) / np.maximum(1.0 - bl, 1e-3), 0, 1)  # brighter than the backdrop
    dark = np.clip((bl - lum) / np.maximum(bl - 0.22, 1e-3), 0, 1)  # darker than the backdrop
    opaque = np.clip((sat - 0.05) / 0.07, 0, 1)                      # caps and anything coloured
    a = np.clip(np.maximum(light * 1.6, dark * 1.5) + 0.14, 0, 1)
    a = np.maximum(a, opaque)
    white = np.ones(3, dtype=np.float32)
    shade = np.array([0.30, 0.38, 0.40], dtype=np.float32)
    tint = np.array([0.80, 0.90, 0.90], dtype=np.float32)
    wl = (light / np.maximum(light + dark + 0.14, 1e-3))[..., None]
    wd = (dark / np.maximum(light + dark + 0.14, 1e-3))[..., None]
    glass = wl * white + wd * shade + (1 - wl - wd) * tint
    col = opaque[..., None] * rgb + (1 - opaque[..., None]) * glass
    out = np.dstack([col, a * mask])
    return Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8), "RGBA")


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
    if f.stem == "water-pack":
        cut = clear_plastic(im, cut)
    box = cut.getbbox()
    cut = cut.crop(box)
    side = max(cut.size)
    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    canvas.paste(cut, ((side - cut.width) // 2, side - cut.height))  # sit on the bottom edge
    canvas.resize((480, 480), Image.LANCZOS).save(out / f"{f.stem}.webp", "WEBP", quality=84, method=6)
    print(f.stem, box)
