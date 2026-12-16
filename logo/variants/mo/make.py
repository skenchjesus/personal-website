"""Draws the 15 variants that read more like an M and an O (numbers 51 to 65).

The drawing tools come from ../make.py. Every stroke is still 1 unit unless noted.
Run:  python3 logo/variants/mo/make.py
"""
import os, sys
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import make as kit
from make import P, R, E, B, O, INK, Image, ImageDraw, font, fit, mask, box, svg, slug, put, GREY, RULE, LIGHT, NOW

FIRST = 51
W = []
def add(group, name, shapes):
    W.append(dict(group=group, name=name, shapes=shapes, clip=None, lean=0))

def m(legs, right, bar=1, H=4, mid=None, spur=0, spur_h=.8):
    """An m from the left: legs = [(x0, x1), ...], `right` = where the shape ends on the right."""
    pts = [(0 if spur else legs[0][0], 0), (right, 0), (right, H)]
    for n in range(len(legs) - 1, -1, -1):
        x0, x1 = legs[n]; foot = mid if (mid and n == 1) else H
        pts += ([] if n == len(legs) - 1 and x1 in (None, right) else [(x1, bar), (x1, foot)]) + [(x0, foot)]
        if n: pts.append((x0, bar))
    if spur: pts += [(legs[0][0], spur_h), (0, spur_h)]
    return pts

def vee(x, w, depth, right, H=4, under=2 ** .5, arm=0):
    """A capital M: legs 1 unit wide, w between them, a V hanging `depth` from the top."""
    a, b = x + 1, x + 1 + w; mid = (a + b) / 2
    pts = [(x - arm, 0), (a, 0), (mid, depth), (b, 0), (right, 0), (right, H)]
    pts += [(b, H), (b, under), (mid, depth + under), (a, under), (a, H), (x, H)]
    return pts + ([(x, 1), (x - arm, 1)] if arm else [])

# CLOSEST TO YOURS: the arm and foot change jobs
add("Closest to yours", "Arm becomes a leg", [P(m([(0, 1), (2, 3), (4, None)], 8)), O])
add("Closest to yours", "Foot moves up", [P(m([(0, 1), (2, 3), (4, None)], 8, mid=2.5)), O])
add("Closest to yours", "Arm becomes a spur", [P(m([(.4, 1.4), (2.6, 3.6), (4.8, None)], 8.8, spur=1), .25, c4=.6, c5=.6, c8=.6, c9=.6), E(6.8, 2, 1)])
add("Closest to yours", "V in the bar", [P(vee(1, 3, 1.5, 9, arm=1)), E(7, 2, 1)])
add("Closest to yours", "Arm stays, one more leg", [P(m([(1, 2), (3, 4), (5, None)], 9, spur=1, spur_h=1)), E(7, 2, 1)])

# ONE SHAPE: a fuller M that still shares a wall with the O
add("One shape", "Capital M", [P(vee(0, 3, 1.5, 8)), O])
add("One shape", "Lowercase, round O", [P(m([(.4, 1.4), (2.6, 3.6), (4.8, None)], 8.8, spur=1), .25, c1=2, c2=2, c3=2, c4=.6, c5=.6, c8=.6, c9=.6), E(6.8, 2, 1)])
add("One shape", "O inside the M", [P(m([(0, 1), (2, 3), (6, 7)], 7)), E(4.5, 3, 1)])
add("One shape", "Shared roof", [P([(0, 0), (8.5, 0), (8.5, 1)] + [(5, 1), (5, 4), (4, 4), (4, 1), (3, 1), (3, 4), (2, 4), (2, 1), (1, 1), (1, 4), (0, 4)]), E(7.25, 2.75, 1.25)])

# TWO LETTERS: a gap, so each one is complete
three = [(0, 0), (5, 0), (5, 4), (4, 4), (4, 1), (3, 1), (3, 4), (2, 4), (2, 1), (1, 1), (1, 4), (0, 4)]
add("Two letters", "M and ring", [P(three), E(7.5, 2, 2), E(7.5, 2, 1)])
add("Two letters", "Capital M and ring", [P(vee(0, 3, 1.5, 5)), E(7.5, 2, 2), E(7.5, 2, 1)])
add("Two letters", "M and disc", [P(three), E(7.5, 2, 2)])
s = .8
add("Two letters", "Two square tiles", [P([(0, 0), (4, 0), (4, 4), (4 - s, 4), (4 - s, 1), (4 - 2 * s, 1), (4 - 2 * s, 4), (2 * s, 4), (2 * s, 1), (s, 1), (s, 4), (0, 4)]), R(4.3, 0, 8.3, 4), E(6.3, 2, 1)])
add("Two letters", "Square tiles, V cut", [P([(0, 0), (.9, 0), (2, 1.3), (3.1, 0), (4, 0), (4, 4), (3, 4), (3, 1.75), (2, 2.95), (1, 1.75), (1, 4), (0, 4)], .2), R(4.3, 0, 8.3, 4), E(6.3, 2, 1)])

add("Two letters", "M on top of O", [P(vee(0, 3, 1.5, 5)), R(0, 4.4, 5, 8.4), E(2.5, 6.4, 1)])

IDEAS = {"Closest to yours": "Same grid, the arm and foot change jobs", "One shape": "A fuller M, still one piece with the O",
         "Two letters": "A gap, so each letter is complete"}

def sheet():
    left, cw, ch, top = 60, 370, 330, 260
    im = Image.new("RGB", (left + 6 * cw + 60, top + 3 * ch + 30), "white"); D = ImageDraw.Draw(im)
    put(im, NOW, 170, 130, 200, 110); D.text((330, 130), "Your logo now", fill=GREY, font=font(28), anchor="lm")
    for row, (group, idea) in enumerate(IDEAS.items()):
        y = top + row * ch; D.line([(60, y), (im.width - 60, y)], fill=RULE, width=2)
        D.text((60, y + 26), group, fill=INK, font=font(30)); D.text((60 + D.textlength(group, font=font(30)) + 20, y + 34), idea, fill=GREY, font=font(22))
        for col, (i, v) in enumerate([(i, v) for i, v in enumerate(W, FIRST) if v["group"] == group]):
            x = left + col * cw + 125
            put(im, v, x, y + 170, 250, 130); D.text((x, y + 280), f"{i}  {v['name']}", fill=GREY, font=font(22), anchor="mm")
    im.save(f"{HERE}/sheet.png", optimize=True)

if __name__ == "__main__":
    assert len(W) == 15
    for f in os.listdir(f"{HERE}/svg"): os.remove(f"{HERE}/svg/{f}")
    for i, v in enumerate(W, FIRST): open(f"{HERE}/svg/{slug(i, v)}.svg", "w").write(svg(v))
    sheet(); kit.shortlist([(i, W[i - FIRST]) for i in (51, 56, 57, 60, 61)], f"{HERE}/shortlist.png")
    print("15 SVGs, sheet.png and shortlist.png written")
