#!/usr/bin/env python3
"""Make the site's tab icons from the M of your handwritten name.

It reads handwriting/name.svg (made by trace_handwriting.py), takes the leftmost letter outline
(the M), and writes, in the site folder:

  favicon.svg           the M as a vector: dark ink, light ink when the browser is in dark mode
  favicon.ico           16, 32 and 48 px pictures of it, for browsers that don't take the SVG
  favicon-32.png        a 32 px picture
  apple-touch-icon.png  180 px, dark M on white, for an iPhone home screen

Run it from the site folder:   python3 tools/make_favicon.py
Options:  --bold 2.5   how much thicker than the name to draw it (in the name's units; a tab icon is
                       tiny, so a little extra weight keeps the strokes from vanishing at 16 px)
          --pad 5      empty space around the M, in the same units
"""
import argparse
import re

from PIL import Image, ImageDraw, ImageFilter

INK = "#0a0a0c"        # the site's ink (--accent in style.css)
INK_DARK = "#f1efe9"   # ...and in dark mode
PAPER = (255, 255, 255)


def subpaths(d):
    """Split an SVG path's d attribute into its separate outlines (each starts with M)."""
    return re.findall(r"M[^M]*", d)


def points(sp, steps=8):
    """Turn one outline (M x y, then Q cx cy x y ..., then Z) into a list of points on its edge."""
    nums = [float(v) for v in re.findall(r"-?\d+\.?\d*", sp)]
    x0, y0 = nums[0], nums[1]
    pts = [(x0, y0)]
    for k in range(2, len(nums) - 3, 4):
        cx, cy, x1, y1 = nums[k:k + 4]
        for s in range(1, steps + 1):  # a quadratic curve, sampled: (1-t)² P0 + 2(1-t)t C + t² P1
            t = s / steps
            u = 1 - t
            pts.append((u * u * x0 + 2 * u * t * cx + t * t * x1, u * u * y0 + 2 * u * t * cy + t * t * y1))
        x0, y0 = x1, y1
    return pts


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--src", default="handwriting/name.svg")
    ap.add_argument("--bold", type=float, default=2.5)
    ap.add_argument("--pad", type=float, default=5)
    args = ap.parse_args()

    svg = open(args.src).read()
    d = re.search(r' d="([^"]+)"', svg).group(1)
    # the M is the outline that starts furthest left
    outlines = subpaths(d)
    m = min(outlines, key=lambda sp: min(x for x, _ in points(sp, 1)))
    pts = points(m)
    xs = [x for x, _ in pts]
    ys = [y for _, y in pts]
    # a square around it, the M in the middle
    edge = args.pad + args.bold
    side = max(max(xs) - min(xs), max(ys) - min(ys)) + 2 * edge
    ox = (min(xs) + max(xs)) / 2 - side / 2
    oy = (min(ys) + max(ys)) / 2 - side / 2

    # 1. the vector icon: the same outline, moved into the square. The stroke in the ink colour
    #    (round at the joins) thickens it by --bold on every side.
    view = f"{ox:.1f} {oy:.1f} {side:.1f} {side:.1f}"
    style = (f"path{{fill:{INK};stroke:{INK}}}"
             f"@media (prefers-color-scheme:dark){{path{{fill:{INK_DARK};stroke:{INK_DARK}}}}}")
    with open("favicon.svg", "w") as f:
        f.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{view}"><style>{style}</style>'
                f'<path stroke-width="{2 * args.bold:g}" stroke-linejoin="round" d="{m.strip()}"/></svg>\n')

    # 2. pictures of it. Drawn 16x too big and then shrunk, so the edges come out smooth.
    def picture(px, background=None):
        big = px * 16
        k = big / side
        mask = Image.new("L", (big, big), 0)
        ImageDraw.Draw(mask).polygon([((x - ox) * k, (y - oy) * k) for x, y in pts], fill=255)
        grow = int(round(args.bold * k)) * 2 + 1  # (the same thickening as the stroke above)
        if grow > 1:
            mask = mask.filter(ImageFilter.MaxFilter(min(grow, 51)))
        mask = mask.resize((px, px), Image.LANCZOS)
        ink = tuple(int(INK[i:i + 2], 16) for i in (1, 3, 5))
        if background:
            im = Image.new("RGB", (px, px), background)
            im.paste(Image.new("RGB", (px, px), ink), mask=mask)
            return im
        im = Image.new("RGBA", (px, px), ink + (0,))
        im.putalpha(mask)
        return im

    # (each size drawn on its own, rather than one shrunk, so the small ones stay as crisp as they can)
    picture(48).save("favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)],
                     append_images=[picture(16), picture(32)])
    picture(32).save("favicon-32.png")
    # the home-screen icon: iOS fills see-through parts with black, so it gets white paper, and a
    # wider margin (iOS rounds the corners off)
    touch = Image.new("RGB", (180, 180), PAPER)
    touch.paste(picture(132, PAPER), (24, 24))
    touch.save("apple-touch-icon.png")
    print(f"M: {max(xs) - min(xs):.1f} x {max(ys) - min(ys):.1f} units, icon square {side:.1f}")


if __name__ == "__main__":
    main()
