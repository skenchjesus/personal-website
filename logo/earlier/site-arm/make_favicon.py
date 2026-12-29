#!/usr/bin/env python3
"""Make the logo's files for the site: the footer stamp, and the tab and home-screen icons.

The logo is your initials in one shape, on a grid 8 units wide and 4 tall. Every stroke is 1 unit and
both spaces are 2 x 2. The first space opens at the bottom, which makes the M; the second is a circle,
the O. An arm at the top left, the same size as the foot under the first space and pointing the other
way, keeps it from reading as "no". (The files to use anywhere else, logo/mo.svg and the rest, are
drawn from the same numbers. Earlier versions are in logo/earlier.)

It writes, in the site folder:

  images/mark.svg       the footer stamp: just the logo (style.css: .sign)
  favicon.svg           the tab icon: the logo cut out of an orange square tile
  favicon.ico           16, 32 and 48 px pictures of it, for browsers that don't take the SVG
  favicon-32.png        a 32 px picture
  apple-touch-icon.png  180 px, for an iPhone home screen (iOS rounds its corners itself)

In every icon, one unit of the grid is a whole number of pixels (the ICONS), so the straight edges land
exactly on pixels. An edge that stops partway across a pixel can only be shown as grey, and at 16 px,
where a stroke is 2 px wide, that's enough to make the whole logo look soft.

Run it from the site folder:   python3 tools/make_favicon.py
"""
import math

import numpy as np
from PIL import Image

INK = "#0a0a0c"        # the site's ink (--accent in style.css)
PAPER = "#ffffff"
TILE = "#ff5c00"       # the icons' tile: the site's original orange. It reads on light and dark tabs alike,
                       # so (unlike the old black tile) it doesn't change with the browser's dark mode

ROUND = 0.25        # the corners' radius, in units

# Each icon: how many pixels one unit is, where the logo's top left goes, and the tile's corner radius.
# The O's side is heavier than the arm's, so the logo sits about 3% of the tile left of the middle (1 px
# at 32), which puts its weight nearer the center.
# At 16 px the whole logo would be exactly as wide as the tile, with no margin. So there the arm and the
# foot are 1 px long instead of 2 and the first space 3 px wide instead of 4: still sharp, and it fits
ICONS = {
    16: dict(unit=2, x=1, y=4, corner=3, arm=1, space=3, foot=1),
    32: dict(unit=3, x=3, y=10, corner=6),
    48: dict(unit=4, x=7, y=16, corner=9),
    180: dict(unit=16, x=20, y=58, corner=0.001),    # a full square
}


def places(unit, x=0, arm=None, space=None, **_):
    """The logo's upright edges from left to right: the stem's two sides, the first space's far side,
    the O's two sides, and the right edge. Lengths left out are the grid's own: the arm 1 unit, the
    space 2."""
    stem = x + (unit if arm is None else arm)
    gap = stem + unit
    side = gap + (2 * unit if space is None else space)
    return stem, gap, side, side + unit, side + 3 * unit, side + 4 * unit


def block(unit, x=0, y=0, foot=None, **sizes):
    """The logo's corners at this size and place, clockwise from its top left. Each is (x, y, radius)."""
    stem, gap, side, _, _, right = places(unit, x, **sizes)
    toe = gap + (unit if foot is None else foot)
    under, feet, base = y + unit, y + 3 * unit, y + 4 * unit      # the bar's underside, the foot's top, the bottom
    return [(a, b, ROUND * unit) for a, b in [
        (x, y), (right, y), (right, base), (side, base), (side, under), (gap, under), (gap, feet),
        (toe, feet), (toe, base), (stem, base), (stem, under), (x, under)]]


def ring(unit, x=0, y=0, **sizes):
    """The O at this size and place: its middle and radius."""
    near, far = places(unit, x, **sizes)[3:5]
    return (near + far) / 2, y + 2 * unit, unit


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


def logo_path(**place):
    """The whole logo as one SVG path: its outline, then the O as two half circles. Filled evenodd, a shape
    inside another is a hole in it, so the O is cut out and whatever is behind shows through."""
    x, y, r = ring(**place)
    half = f"A{fmt(r)} {fmt(r)} 0 1 0 "
    return (path(block(**place)) + f"M{fmt(x - r)} {fmt(y)}{half}{fmt(x + r)} {fmt(y)}{half}{fmt(x - r)} {fmt(y)}Z")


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


def coverage(points, px, size, rows=16):
    """How much of each pixel the shape covers, 0 to 1, for a picture px wide of something size wide.
    Each pixel row is measured at 16 heights, and on each the shape's stretches are measured exactly.
    (Pillow's own polygon fill counts the pixels on an edge once too often, which leaves a faint grey
    line beside a stem that should end exactly on a pixel.)"""
    k = px / size
    pts = np.array(points) * k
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


def picture(px, ink=TILE, paper=PAPER, background=None):
    """The icon px wide: a tile with the logo on it."""
    place = ICONS[px]
    x, y, r = ring(**place)
    circle = [(x + r * math.cos(t), y + r * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 360, endpoint=False)]

    def mask(amount):
        return Image.fromarray(np.round(np.clip(amount, 0, 1) * 255).astype(np.uint8))
    out = Image.new("RGBA", (px, px), background or (0, 0, 0, 0))
    fill = Image.new("RGBA", (px, px), ink)
    logo = coverage(polygon(block(**place)), px, px) - coverage(circle, px, px)
    fill.paste(Image.new("RGBA", (px, px), paper), mask=mask(logo))
    fill.putalpha(mask(coverage(polygon(box_outline(px, px, place["corner"])), px, px)))
    out.alpha_composite(fill)
    return out


def main():
    # the footer stamp: the logo alone, 100 to a unit, used as a stencil
    with open("images/mark.svg", "w") as f:
        f.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 400">'
                f'<path fill-rule="evenodd" fill="{INK}" d="{logo_path(unit=100)}"/></svg>\n')

    # the tab icon: the 32 px one as a vector, so it's exact on a high-resolution screen too
    style = f".t{{fill:{TILE}}}.m{{fill:{PAPER}}}"
    with open("favicon.svg", "w") as f:
        f.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><style>{style}</style>'
                f'<path class="t" d="{path(box_outline(32, 32, ICONS[32]["corner"]))}"/>'
                f'<path class="m" fill-rule="evenodd" d="{logo_path(**ICONS[32])}"/></svg>\n')

    # pictures of it, each on its own grid
    icons = {px: picture(px) for px in (16, 32, 48)}
    icons[48].save("favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)], append_images=[icons[16], icons[32]])
    icons[32].save("favicon-32.png")
    picture(180, background=TILE).convert("RGB").save("apple-touch-icon.png")
    print("made images/mark.svg, favicon.svg, favicon.ico, favicon-32.png, apple-touch-icon.png")


if __name__ == "__main__":
    main()
