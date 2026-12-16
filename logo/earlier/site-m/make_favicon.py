#!/usr/bin/env python3
"""Make the M's files: the footer stamp and the site's tab and home-screen icons.

The M: three stems hanging from one bar, each with a foot pointing right, in a rounded box. Its
numbers (MARK, below) were measured from the final drawing, in units where the box is 620.5 wide.
At this size the box is drawn filled, with the M cut out of it (the outline version, with the box as
a ring, is for big sizes: small, its ring and gaps blur together).

It writes, in the site folder:

  images/mark.svg       the footer stamp, filled box with the M cut out (style.css: .sign)
  favicon.svg           the tab icon: a square tile with the M, light when the browser is in dark mode
  favicon.ico           16, 32 and 48 px pictures of it, for browsers that don't take the SVG
  favicon-32.png        a 32 px picture
  apple-touch-icon.png  180 px, for an iPhone home screen (iOS rounds its corners itself)

The tab icons are drawn on whole pixels at each size (the GRIDS), not shrunk from the big drawing:
at 16 px a stem only a pixel or two wide has to land exactly on a pixel, or it goes grey and soft.

Everywhere, the M is centred by its weight, not by its edges. Its last foot sticks out to the right
but weighs little, so centred by its edges the three stems sit left of the middle, and small, where
the stems are most of what you see, the whole M seems to lean that way.

Run it from the site folder:   python3 tools/make_favicon.py
"""
import math

import numpy as np
from PIL import Image

INK = "#0a0a0c"        # the site's ink (--accent in style.css)
PAPER = "#ffffff"
INK_DARK = "#ecebe7"   # the tile in the browser's dark mode

# The M as drawn: box size, its corner, and the M's own numbers. (stem: how thick the strokes are,
# pitch: from one stem to the next, foot: how far a foot reaches past its stem, drop: bar to feet,
# r: the corners' radius. x, y: the M's top left corner in the box, as drawn for the outline version,
# where the ring leaves the last foot less room. The filled one is centred by weight: see centred)
MARK = dict(w=620.5, h=370, corner=55, x=97, y=87.5, stem=52, pitch=165.75, foot=56.5, drop=91, r=12)

# The same M on a whole-pixel grid, for each tab size: a square tile, and the M on exact pixels (x: the
# whole pixel that puts its weight nearest the middle)
GRIDS = {
    16: dict(corner=3, x=2, y=4, stem=2, pitch=5, foot=1, drop=3, r=0.4),
    32: dict(corner=6, x=5, y=10, stem=3, pitch=9, foot=3, drop=5, r=0.7),
    48: dict(corner=9, x=8, y=16, stem=4, pitch=13, foot=4, drop=7, r=0.9),
}


def m_outline(x, y, stem, pitch, foot, drop, r, **_):
    """The M's corners in order, clockwise from its top left. Each is (x, y, radius)."""
    under = y + stem                 # the bar's underside
    feet = under + drop              # the feet's top edge
    base = feet + stem               # the bottom of the stems and feet
    s1, s2, s3 = x, x + pitch, x + 2 * pitch
    pts = [(s1, y), (s3 + stem, y), (s3 + stem, feet), (s3 + stem + foot, feet), (s3 + stem + foot, base),
           (s3, base), (s3, under)]
    for s in (s2, s1):               # the gaps between the stems, right to left: in, round the foot, and out
        pts += [(s + stem, under), (s + stem, feet), (s + stem + foot, feet), (s + stem + foot, base), (s, base)]
        if s == s2:
            pts.append((s, under))
    return [(px, py, r) for px, py in pts]


def centred(m, w):
    """The M moved sideways so its weight is in the middle of something w wide. The bar and the stems
    balance on the middle stem; the feet, all on the right of their stems, pull the balance point a
    little to the right of it, by their share of the whole area."""
    stem, pitch, foot = m["stem"], m["pitch"], m["foot"]
    body = (2 * pitch + stem) * stem + 3 * stem * (m["drop"] + stem)    # the bar, and the stems below it
    feet = 3 * foot * stem
    balance = pitch + stem / 2 + (stem + foot) / 2 * feet / (body + feet)
    return {**m, "x": w / 2 - balance}


def box_outline(w, h, corner):
    return [(0, 0, corner), (w, 0, corner), (w, h, corner), (0, h, corner)]


def fmt(v):
    return f"{v:.3f}".rstrip("0").rstrip(".")


def path(corners):
    """Corners to an SVG path: straight lines, with each corner rounded by an arc."""
    out, n = [], len(corners)
    for i, (x, y, r) in enumerate(corners):
        px, py, _ = corners[i - 1]
        nx, ny, _ = corners[(i + 1) % n]
        ax, ay = px - x, py - y
        bx, by = nx - x, ny - y
        la, lb = math.hypot(ax, ay), math.hypot(bx, by)
        a = (x + ax / la * r, y + ay / la * r)                # where the curve starts, before the corner
        b = (x + bx / lb * r, y + by / lb * r)                # and ends, after it
        turn = 1 if (x - px) * (ny - y) - (y - py) * (nx - x) > 0 else 0   # (which way it bends)
        out.append(f"{'L' if i else 'M'}{fmt(a[0])} {fmt(a[1])}A{fmt(r)} {fmt(r)} 0 0 {turn} {fmt(b[0])} {fmt(b[1])}")
    return "".join(out) + "Z"


def polygon(corners, steps=24):
    """The same outline as points on its edge, for drawing pictures (arcs become short straight steps)."""
    pts, n = [], len(corners)
    for i, (x, y, r) in enumerate(corners):
        px, py, _ = corners[i - 1]
        nx, ny, _ = corners[(i + 1) % n]
        la, lb = math.hypot(px - x, py - y), math.hypot(nx - x, ny - y)
        a = (x + (px - x) / la * r, y + (py - y) / la * r)
        b = (x + (nx - x) / lb * r, y + (ny - y) / lb * r)
        c = (a[0] + b[0] - x, a[1] + b[1] - y)                # the middle of the arc's circle
        t0, t1 = math.atan2(a[1] - c[1], a[0] - c[0]), math.atan2(b[1] - c[1], b[0] - c[0])
        if t1 - t0 > math.pi:
            t1 -= 2 * math.pi
        if t0 - t1 > math.pi:
            t1 += 2 * math.pi
        pts += [(c[0] + r * math.cos(t0 + (t1 - t0) * k / steps), c[1] + r * math.sin(t0 + (t1 - t0) * k / steps))
                for k in range(steps + 1)]
    return pts


def coverage(corners, px, size, rows=16):
    """How much of each pixel the shape covers, 0 to 1, for a picture px wide of something size wide.
    Each pixel row is measured at 16 heights, and on each the shape's stretches are measured exactly.
    (Pillow's own polygon fill counts the pixels on an edge once too often, which leaves a faint grey
    line beside a stem that should end exactly on a pixel.)"""
    k = px / size
    pts = np.array(polygon(corners)) * k
    x0, y0 = pts.T
    x1, y1 = np.roll(pts, -1, axis=0).T
    out = np.zeros((px, px))
    for j in range(px * rows):
        y = (j + 0.5) / rows
        hit = (y0 <= y) != (y1 <= y)                             # the edges this line crosses
        xs = np.sort(x0[hit] + (y - y0[hit]) / (y1[hit] - y0[hit]) * (x1[hit] - x0[hit]))
        row = out[j // rows]
        for a, b in zip(xs[::2], xs[1::2]):                     # inside from a to b
            a, b = max(a, 0), min(b, px)
            if b <= a:
                continue
            i, last = int(a), min(int(b), px - 1)
            if i == last:
                row[i] += b - a
            else:
                row[i] += i + 1 - a
                row[i + 1:last] += 1
                row[last] += b - last
    return out / rows


def picture(px, tile, m, size, ink=INK, paper=PAPER, background=None):
    """A tile with the M on it, px wide. size: the tile's width in its own units."""
    def mask(corners):
        return Image.fromarray(np.round(coverage(corners, px, size) * 255).astype(np.uint8))
    out = Image.new("RGBA", (px, px), background or (0, 0, 0, 0))
    fill = Image.new("RGBA", (px, px), ink)
    fill.paste(Image.new("RGBA", (px, px), paper), mask=mask(m))
    fill.putalpha(mask(tile))
    out.alpha_composite(fill)
    return out


def main():
    # the footer stamp: one shape with the M as a hole in it (evenodd), so it can be used as a stencil
    d = path(box_outline(MARK["w"], MARK["h"], MARK["corner"])) + path(m_outline(**centred(MARK, MARK["w"])))
    with open("images/mark.svg", "w") as f:
        f.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {fmt(MARK["w"])} {fmt(MARK["h"])}">'
                f'<path fill-rule="evenodd" fill="{INK}" d="{d}"/></svg>\n')

    # the tab icon: the 32 px grid as a vector, so it's exact on a high-resolution screen too
    g = GRIDS[32]
    style = f".t{{fill:{INK}}}.m{{fill:{PAPER}}}@media (prefers-color-scheme:dark){{.t{{fill:{INK_DARK}}}.m{{fill:{INK}}}}}"
    with open("favicon.svg", "w") as f:
        f.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><style>{style}</style>'
                f'<path class="t" d="{path(box_outline(32, 32, g["corner"]))}"/>'
                f'<path class="m" d="{path(m_outline(**g))}"/></svg>\n')

    # pictures of it, each drawn on its own grid
    icons = {px: picture(px, box_outline(px, px, g["corner"]), m_outline(**g), px) for px, g in GRIDS.items()}
    icons[48].save("favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)], append_images=[icons[16], icons[32]])
    icons[32].save("favicon-32.png")

    # the home-screen icon: big enough for the real drawing. A full square (iOS rounds it), the M two
    # thirds of its width
    size = (2 * MARK["pitch"] + MARK["stem"] + MARK["foot"]) / 0.66
    tall = 2 * MARK["stem"] + MARK["drop"]
    m = m_outline(**centred({**MARK, "y": (size - tall) / 2}, size))
    picture(180, box_outline(size, size, 0.001), m, size, background=INK).convert("RGB").save("apple-touch-icon.png")
    print("made images/mark.svg, favicon.svg, favicon.ico, favicon-32.png, apple-touch-icon.png")


if __name__ == "__main__":
    main()
