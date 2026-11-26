# SPDX-License-Identifier: GPL-3.0-only
"""Builds the in-app hero photographs from the generated gear originals.

Input:  docs/site/gear-originals/*.png   (generated images; provenance in SOURCES.md there and in
                                          app/THIRD-PARTY-ASSETS.md)
Output: app/src/ui/illustrations/photo-assets/<photo>-<width>.webp (widths: SIZES below)
        Transparent cut-outs on a square canvas, the object standing on a common baseline with a
        baked contact shadow. The panel behind them is CSS (ImageSlot.css), so one file serves the
        light and the dark theme.

Needs:  pip install rembg onnxruntime pillow numpy scipy     (build-time only; nothing from here
        ships, and CI does not run it: the WebP files are committed and checked by
        `npm run check:illustrations`)
Run:    python3 app/scripts/gen-photos.py [--preview DIR] [--only name,name]

What it repairs, compared with the website cut-outs (site/scripts/cut-gear.py):
  buckets    the rear bucket's white body was lost against the grey backdrop; its outline is
             recovered from the original's edges.
  clipboard  the paper was lost; the u2net model keeps it.
  tins       the stacked tower reads oddly; only the top tin is kept.
  stove      the two gas canisters read as small bottles; only the stove is kept.
"""
import pathlib
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from rembg import new_session, remove
from scipy import ndimage

ROOT = pathlib.Path(__file__).resolve().parents[2]
SRC = ROOT / "docs/site/gear-originals"
OUT = ROOT / "app/src/ui/illustrations/photo-assets"
QUALITY = 78
# Widths per photo. Every photo has 320 (the 72 px tile at 2x and 3x, the 160 px empty slot at 2x).
# The empty-state photos add 480 (160 px at 3x); only the 240 px Welcome hero needs 640.
SIZES = {"welcome": (320, 640), "water": (320, 480), "riceBucket": (320, 480), "clipboard": (320, 480)}
DEFAULT_SIZES = (320,)
WORK = 1280  # working canvas, px

_sessions = {}


def session(model):
    if model not in _sessions:
        _sessions[model] = new_session(model)
    return _sessions[model]


def original(name):
    return Image.open(SRC / f"{name}.png").convert("RGB")


def cut(name, model="isnet-general-use"):
    return remove(original(name), session=session(model), post_process_mask=True)


def with_alpha(im, alpha):
    out = im.convert("RGBA")
    out.putalpha(Image.fromarray(np.clip(alpha, 0, 255).astype(np.uint8), "L"))
    return out


def clear_plastic(im, cutout):
    """Same treatment as site/scripts/cut-gear.py: clear bottles keep the studio backdrop inside
    them, so rebuild them as real transparency (highlights white, shadows blue-grey, backdrop
    see-through); coloured parts (the caps) stay opaque."""
    rgb = np.asarray(im, dtype=np.float32) / 255.0
    mask = np.asarray(cutout, dtype=np.float32)[..., 3] / 255.0
    _, w, _ = rgb.shape
    edge = np.concatenate([rgb[:, :12], rgb[:, -12:]], axis=1).mean(axis=1)
    bg = np.repeat(edge[:, None, :], w, axis=1)
    lum = rgb.mean(axis=2)
    bl = bg.mean(axis=2)
    sat = rgb.max(axis=2) - rgb.min(axis=2)
    light = np.clip((lum - bl) / np.maximum(1.0 - bl, 1e-3), 0, 1)
    dark = np.clip((bl - lum) / np.maximum(bl - 0.22, 1e-3), 0, 1)
    opaque = np.clip((sat - 0.05) / 0.07, 0, 1)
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


def buckets():
    """isnet keeps the front bucket and both lids but drops the rear bucket's body (white on light
    grey). Its left edge and base are found as the strongest edges of the original in the bands
    where they lie, fitted with a line and a parabola, and the enclosed area is added to the mask."""
    im = original("buckets")
    alpha = np.asarray(cut("buckets"), dtype=np.float32)[..., 3]
    lum = ndimage.gaussian_filter(np.asarray(im.convert("L"), dtype=np.float32), 1.5)
    gx = np.abs(np.gradient(lum, axis=1))
    gy = np.abs(np.gradient(lum, axis=0))
    # Left edge: one x per row between the lid and the base.
    rows = np.arange(260, 600)
    xs = np.array([100 + np.argmax(gx[y, 100:200]) for y in rows])
    k = np.polyfit(rows, xs, 1)
    for _ in range(3):  # drop outliers, refit
        keep = np.abs(np.polyval(k, rows) - xs) < 4
        k = np.polyfit(rows[keep], xs[keep], 1)
    # Base: one y per column, left of the front bucket.
    cols = np.arange(190, 330)
    ys = np.array([600 + np.argmax(gy[600:700, x]) for x in cols])
    b = np.polyfit(cols, ys, 2)
    for _ in range(3):
        keep = np.abs(np.polyval(b, cols) - ys) < 4
        b = np.polyfit(cols[keep], ys[keep], 2)
    # Polygon: down the left edge, round the bottom-left corner, along the base to the front bucket.
    scale = 4
    mask = Image.new("L", (1024 * scale, 1024 * scale), 0)
    pts = [(np.polyval(k, y), y) for y in range(200, 611, 10)]
    corner_x = np.polyval(k, 640)
    pts += [(corner_x + 6, 632), (corner_x + 22, np.polyval(b, corner_x + 22) - 1)]
    pts += [(x, np.polyval(b, x)) for x in range(int(corner_x) + 40, 421, 10)]
    pts += [(420, 300), (300, 200)]
    ImageDraw.Draw(mask).polygon([(x * scale, y * scale) for x, y in pts], fill=255)
    body = np.asarray(mask.resize((1024, 1024), Image.LANCZOS), dtype=np.float32)
    return with_alpha(im, np.maximum(alpha, body))


def top_tin():
    """Only the top tin of the tower: everything above the rim of the tin it stands in."""
    im = original("tins")
    rgb = np.asarray(im, dtype=np.float32)
    alpha = np.asarray(cut("tins"), dtype=np.float32)[..., 3].copy()
    # The amber band is the only strongly warm area; per column, the tin ends where it ends.
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    amber = (r - b > 50) & (r > 110) & (r > g + 25)
    cols = np.where(amber.any(axis=0))[0]
    low = np.array([np.where(amber[:, x])[0].max() for x in cols])
    fit = np.polyfit(cols, low, 2)
    for _ in range(3):
        keep = np.abs(np.polyval(fit, cols) - low) < 3
        fit = np.polyfit(cols[keep], low[keep], 2)
    yy, xx = np.mgrid[0:1024, 0:1024]
    limit = np.polyval(fit, xx) + 1.0
    alpha *= np.clip(limit - yy + 0.5, 0, 1)
    alpha[:, : cols.min() - 1] = 0
    alpha[:, cols.max() + 2 :] = 0
    return with_alpha(im, alpha)


def stove_only():
    """The stove without its two canisters: the largest connected part of the mask."""
    im = original("stove")
    alpha = np.asarray(cut("stove"), dtype=np.float32)[..., 3]
    labels, n = ndimage.label(alpha > 100)
    sizes = ndimage.sum(np.ones_like(alpha), labels, range(1, n + 1))
    main = labels == (1 + int(np.argmax(sizes)))
    main = ndimage.binary_dilation(main, iterations=3)
    return with_alpha(im, alpha * main)


def trimmed(im):
    """Crop to the object and pull the mask in a little, so no backdrop fringe shows on dark."""
    a = np.asarray(im, dtype=np.float32)[..., 3]
    a = np.clip((a - 40) * (255 / 215), 0, 255)
    im = with_alpha(im.convert("RGB"), a)
    return im.crop(im.getbbox())


def place(canvas, obj, height, cx, base, shadow=1.0, lying=False):
    """Paste `obj` scaled to `height` (fraction of the canvas) with its base at (cx, base), on top of
    a soft contact shadow. `lying` objects (seen from above) get an offset shadow of their own
    shape; standing objects get an ellipse under their base as well."""
    side = canvas.width
    h = round(height * side)
    w = round(obj.width * h / obj.height)
    obj = obj.resize((w, h), Image.LANCZOS)
    x = round(cx * side - w / 2)
    y = round(base * side - h)
    sh = Image.new("L", canvas.size, 0)
    mask = obj.getchannel("A")
    if lying:
        sh.paste(mask.point(lambda v: v * 0.42), (x + round(0.006 * side), y + round(0.016 * side)))
        sh = sh.filter(ImageFilter.GaussianBlur(0.014 * side))
    else:
        # Width of the object's footprint: the lowest tenth of its mask.
        foot = np.asarray(mask)[int(h * 0.9) :, :].max(axis=0) > 60
        fx = np.where(foot)[0]
        x0, x1 = x + fx.min(), x + fx.max()
        ry = 0.022 * side + 0.035 * (x1 - x0)
        pad = 0.03 * (x1 - x0)
        ImageDraw.Draw(sh).ellipse(
            [x0 - pad, base * side - ry * 1.15, x1 + pad, base * side + ry * 0.85],
            fill=round(120 * shadow),
        )
        sh = sh.filter(ImageFilter.GaussianBlur(0.012 * side))
    shadow_layer = Image.new("RGBA", canvas.size, (8, 26, 21, 0))
    shadow_layer.putalpha(sh)
    canvas.alpha_composite(shadow_layer)
    canvas.alpha_composite(obj, (x, y))


def scene(*items):
    canvas = Image.new("RGBA", (WORK, WORK), (0, 0, 0, 0))
    for obj, kw in items:
        place(canvas, obj, **kw)
    return canvas


def build():
    go_bag = trimmed(cut("go-bag"))
    jerricans = trimmed(cut("jerricans"))
    first_aid = trimmed(cut("first-aid"))
    water = trimmed(clear_plastic(original("water-pack"), cut("water-pack")))
    BASE = 0.875
    return {
        # Welcome: the go bag, with water behind it and the first aid kit in front.
        "welcome": scene(
            (jerricans, dict(height=0.60, cx=0.245, base=0.80, shadow=0.8)),
            (go_bag, dict(height=0.66, cx=0.55, base=0.845)),
            (first_aid, dict(height=0.215, cx=0.775, base=0.905, lying=True)),
        ),
        # Dashboard, empty: water first, the stored and the bought kind.
        "water": scene(
            (jerricans, dict(height=0.70, cx=0.335, base=0.83, shadow=0.8)),
            (water, dict(height=0.50, cx=0.665, base=BASE + 0.015)),
        ),
        "riceBucket": scene((trimmed(buckets()), dict(height=0.60, cx=0.5, base=BASE))),
        "clipboard": scene(
            (trimmed(cut("clipboard", "u2net")), dict(height=0.70, cx=0.5, base=BASE, lying=True))
        ),
        "headlamp": scene(
            (trimmed(cut("headlamp")), dict(height=0.42, cx=0.5, base=0.74, lying=True))
        ),
        "firstAidKit": scene((first_aid, dict(height=0.46, cx=0.5, base=0.78, lying=True))),
        # Go-bag card and empty state (go-bag feature): the bag alone, from the same original as the
        # Welcome scene. ILLUSTRATIONS.goBag keeps the `welcome` photograph; screens ask for this one.
        "goBag": scene((go_bag, dict(height=0.80, cx=0.5, base=0.885))),
        "bottledWater": scene((water, dict(height=0.66, cx=0.5, base=BASE))),
        "waterTank": scene((jerricans, dict(height=0.72, cx=0.5, base=BASE))),
        "cans": scene((trimmed(top_tin()), dict(height=0.56, cx=0.5, base=0.84))),
        "stove": scene((trimmed(stove_only()), dict(height=0.56, cx=0.5, base=0.84))),
        "petFood": scene((trimmed(cut("dog-food")), dict(height=0.70, cx=0.5, base=BASE))),
    }


def main():
    preview = None
    if "--preview" in sys.argv:
        preview = pathlib.Path(sys.argv[sys.argv.index("--preview") + 1])
        preview.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    total = 0
    only = sys.argv[sys.argv.index("--only") + 1].split(",") if "--only" in sys.argv else None
    for name, canvas in build().items():
        if only and name not in only:
            continue
        if preview:
            canvas.save(preview / f"{name}.png")
        for size in SIZES.get(name, DEFAULT_SIZES):
            path = OUT / f"{name}-{size}.webp"
            canvas.resize((size, size), Image.LANCZOS).save(
                path, "WEBP", quality=QUALITY, alpha_quality=80, method=6
            )
            total += path.stat().st_size
            print(f"{path.name:28} {path.stat().st_size / 1024:6.1f} KB")
    print(f"total {total / 1024:.1f} KB")


main()
