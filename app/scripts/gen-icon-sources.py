# SPDX-License-Identifier: GPL-3.0-only
"""Builds the icon sources in app/resources/ and selfhost/assets/ from the tin-stack photograph.

Input:  docs/site/gear-originals/tins.png (generated image; provenance in SOURCES.md there and in
        app/resources/NOTICE.txt)
Output: app/resources/*.svg   the photograph (whole, or cut out) embedded in SVG wrappers, plus the
                              drawn one-colour mark; scripts/gen-icons.mjs turns them into every
                              platform file
        selfhost/assets/icon.svg (40 KiB or less, StartOS) and icon-512.png (Umbrel)

Needs:  pip install rembg onnxruntime pillow     (build-time only, like scripts/gen-photos.py)
Run:    python3 app/scripts/gen-icon-sources.py, then npm run gen:icons and npm run check:icons
"""
import base64
import io
import pathlib

from PIL import Image
from rembg import new_session, remove

ROOT = pathlib.Path(__file__).resolve().parents[2]
SRC = ROOT / "docs/site/gear-originals/tins.png"
RES = ROOT / "app/resources"
SELFHOST = ROOT / "selfhost/assets"
STARTOS_LIMIT = 40 * 1024

# The studio backdrop of the photograph, as flat colours for the layers that need one. BACKDROP is
# also the Android colour ic_launcher_background and ICON_BG in scripts/gen-icons.mjs.
BACKDROP = "#DDDCDD"
HEAD = (
    "<!-- SPDX-License-Identifier: GPL-3.0-only -->\n"
    "<!-- MyPrepstock icon: {what}. Written by scripts/gen-icon-sources.py; source for\n"
    "     scripts/gen-icons.mjs.{note} -->\n"
)
PHOTO_NOTE = (
    " The embedded photograph is a generated third-party asset, not GPL:\n"
    "     see NOTICE.txt in this folder."
)


def data_uri(im, fmt, **options):
    buffer = io.BytesIO()
    im.save(buffer, fmt, **options)
    return f"data:image/{fmt.lower()};base64,{base64.b64encode(buffer.getvalue()).decode()}"


def svg(size, body, what, photo=True):
    head = HEAD.format(what=what, note=PHOTO_NOTE if photo else "")
    return (
        f'{head}<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}" '
        f'width="{size}" height="{size}">\n{body}\n</svg>\n'
    )


def stack(uri, aspect, size, height, shadow, lift=0.0):
    """The cut-out stack `height` (fraction of the canvas) tall, centred, on a soft contact shadow."""
    h = size * height
    w = h * aspect
    x = (size - w) / 2
    y = (size - h) / 2 - size * lift
    return (
        f'  <radialGradient id="s"><stop offset="0" stop-color="#000" stop-opacity="{shadow}"/>'
        f'<stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>\n'
        f'  <ellipse cx="{size / 2:.1f}" cy="{y + h * 0.975:.1f}" rx="{w * 0.62:.1f}" '
        f'ry="{h * 0.06:.1f}" fill="url(#s)"/>\n'
        f'  <image x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" href="{uri}"/>'
    )


def piece(xl, xr, y1, y2, ry, lid):
    """One band of a tin: curved edges, the top one bulging up only where it is the lid."""
    rx = (xr - xl) / 2
    top = 1 if lid else 0
    return (
        f"M{xl} {y1}A{rx} {ry} 0 0 {top} {xr} {y1}L{xr} {y2}A{rx} {ry} 0 0 1 {xl} {y2}Z"
    )


def drawn(simple, fill="#FFFFFF"):
    """The one-colour mark on the shared 100 x 100 box: three stacked tins. `simple` drops the
    label bands (status bar, 24 dp)."""
    tins = [(23, 77, 8, 33, True), (18, 82, 39.5, 62.5, False), (13, 87, 69, 92, False)]
    paths = []
    for xl, xr, y1, y2, lid in tins:
        if simple:
            paths.append(piece(xl, xr, y1, y2, 3.6, lid))
        else:
            mid = y1 + (y2 - y1) * 0.42
            paths.append(piece(xl, xr, y1, mid - 1.9, 3.6, lid))
            paths.append(piece(xl, xr, mid + 1.9, y2, 3.6, False))
    return f'<path fill="{fill}" d="{"".join(paths)}"/>'


def main():
    photo = Image.open(SRC).convert("RGB")
    assert photo.size == (1024, 1024), photo.size
    cut = remove(photo, session=new_session("isnet-general-use"), post_process_mask=True)
    cut = cut.crop(cut.getbbox())
    aspect = cut.width / cut.height
    full = data_uri(photo, "WEBP", quality=90, method=6)
    cutout = data_uri(cut, "WEBP", quality=90, method=6)
    whole = f'  <image width="1024" height="1024" href="{full}"/>'
    out = {}

    out["icon.svg"] = svg(1024, whole, "the tin stack, full bleed")
    out["icon-tile.svg"] = svg(
        1024,
        '  <clipPath id="c"><rect width="1024" height="1024" rx="232"/></clipPath>\n'
        f'  <g clip-path="url(#c)">\n  {whole}\n  </g>',
        "the tin stack on a rounded tile (PWA)",
    )
    dark = (
        '  <radialGradient id="b" cx=".5" cy=".42" r=".75"><stop offset="0" stop-color="#26332E"/>'
        '<stop offset="1" stop-color="#0B110F"/></radialGradient>\n'
        '  <rect width="1024" height="1024" fill="url(#b)"/>\n'
    )
    out["icon-dark.svg"] = svg(
        1024, dark + stack(cutout, aspect, 1024, 0.78, 0.55), "the tin stack, iOS dark appearance"
    )
    # Android adaptive foreground: 108 dp canvas, everything inside the 66 dp safe circle.
    out["icon-foreground.svg"] = svg(
        1024, stack(cutout, aspect, 1024, 0.5, 0.28), "the tin stack, Android adaptive foreground"
    )
    # Maskable: the stack inside the central 80 % circle, on the backdrop colour.
    light = (
        '  <radialGradient id="b" cx=".5" cy=".45" r=".75"><stop offset="0" stop-color="#ECEBEC"/>'
        f'<stop offset="1" stop-color="{BACKDROP}"/></radialGradient>\n'
        '  <rect width="1024" height="1024" fill="url(#b)"/>\n'
    )
    out["icon-maskable.svg"] = svg(
        1024, light + stack(cutout, aspect, 1024, 0.62, 0.3), "the tin stack, PWA maskable"
    )
    for name in ("mark.svg", "mark-dark.svg"):
        out[name] = svg(100, stack(cutout, aspect, 100, 0.94, 0.3, lift=0.01), "the tin stack alone")

    # One-colour companions: a photograph cannot be tinted or reduced to a silhouette.
    mark = drawn(simple=False)
    out["icon-monochrome.svg"] = svg(
        1024,
        f'  <g transform="translate(297 297) scale(4.3)">{mark}</g>',
        "drawn tin stack, Android themed icon",
        photo=False,
    )
    out["icon-tinted.svg"] = svg(
        1024,
        '  <rect width="1024" height="1024" fill="#000000"/>\n'
        '  <linearGradient id="g" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/>'
        '<stop offset="1" stop-color="#B8B8B8"/></linearGradient>\n'
        f'  <g transform="translate(212 212) scale(6)">{drawn(simple=False, fill="url(#g)")}</g>',
        "drawn tin stack, iOS tinted appearance",
        photo=False,
    )
    out["notification.svg"] = svg(
        96,
        f'  <g transform="translate(6 6) scale(0.84)">{drawn(simple=True)}</g>',
        "drawn tin stack, Android status bar",
        photo=False,
    )
    for name, text in out.items():
        (RES / name).write_text(text, encoding="utf-8")
        print(f"{name:22} {len(text) / 1024:7.1f} KiB")

    # Self-hosted packages: a square SVG within the StartOS limit, and the Umbrel PNG.
    SELFHOST.mkdir(parents=True, exist_ok=True)
    small = data_uri(photo.resize((512, 512), Image.LANCZOS), "JPEG", quality=82, optimize=True)
    startos = svg(
        512, f'  <image width="512" height="512" href="{small}"/>', "the tin stack, self-hosted"
    )
    assert len(startos.encode()) <= STARTOS_LIMIT, len(startos)
    (SELFHOST / "icon.svg").write_text(startos.replace("in this folder", "in app/resources"), encoding="utf-8")
    photo.resize((512, 512), Image.LANCZOS).save(SELFHOST / "icon-512.png", optimize=True)
    print(f"selfhost icon.svg      {len(startos) / 1024:7.1f} KiB (limit 40)")


if __name__ == "__main__":
    main()
