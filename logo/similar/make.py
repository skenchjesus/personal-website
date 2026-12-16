"""Builds index.html: your logo beside eight well known ones. python3 make.py
The pictures are loaded from Wikimedia when the page opens, so it needs the internet. No logo files are saved here:
these are other companies' trademarks, fine to study, not to reuse."""
import html
W = "https://upload.wikimedia.org/wikipedia/"
# name, date and designer, what it shares with yours, picture, page to read, part of the picture to show (width / height of the symbol alone)
L = [
 ("Teenage Engineering", "Design company, founded 2005", "The closest. Solid black, a T-like piece beside a block with a round hole. It’s a bolt and a nut.", W + "en/9/99/Teenage_Engineering_logo.png", "https://en.wikipedia.org/wiki/Teenage_Engineering", None),
 ("TVOntario", "Dick Derhodge, 1975", "Solid letters run together, with an arm hanging off the left and one perfect circle.", W + "commons/f/f9/TVOntario_logo.svg", "https://canadamodern.org/tvontario-tm80/", None),
 ("GO Transit", "Frank Fox and team, 1967", "Two initials made from plain blocks and circles. The gaps make a T on its side.", W + "commons/3/35/GO_Transit_logo.svg", "https://canadamodern.org/go-transit-tm65/", None),
 ("Penn Central", "Railway, 1968", "Two letters packed into one block, one thickness. You have to look twice to read it.", W + "commons/1/11/PennCentral_Logo.svg", "https://www.american-rails.com/pc.html", None),
 ("CN", "Allan Fleming, 1960", "Two initials joined into one shape, with a single thickness as the rule.", W + "commons/1/11/CN_Railway_logo.svg", "https://canadamodern.org/canadian-national-railway-tm08/", None),
 ("MIT Media Lab", "Pentagram, 2014", "Initials built on a small square grid, so they’re half letters and half pattern.", W + "commons/4/45/MIT_Media_Lab_logo.svg", "https://www.pentagram.com/work/mit-media-lab", 1.0),
 ("HBO", "1975, revised 1980", "Heavy block letters that touch, and an O that’s a circle inside a solid shape.", W + "commons/d/de/HBO_logo.svg", "https://en.wikipedia.org/wiki/HBO", None),
 ("Native Instruments", "Symbol, 2023", "Two initials cut down to solid strokes. Some people read NI as AI, like your MO and TO.", W + "commons/e/ec/Native_Instruments_logo_2023.svg", "https://community.native-instruments.com/discussion/13386/native-instruments-new-brand-identity/p10", 1.88),
]
e = html.escape
def card(n, d, t, src, link, crop):
    pic = f'<img src="{e(src)}" alt="{e(n)} logo">' if not crop else f'<span class="crop" style="aspect-ratio:{crop}"><img src="{e(src)}" alt="{e(n)} symbol"></span>'
    name = f'<a href="{e(link)}">{e(n)}</a>' if link else e(n)
    return f'<figure><div class="pic">{pic}</div><figcaption><b>{name}</b> <i>{e(d)}</i><p>{e(t)}</p></figcaption></figure>'
cards = [card("Yours", "M and O", "One solid piece, one thickness, and a circle cut out of a block.", "../mo.svg", "", None)] + [card(*x) for x in L]
open("index.html", "w").write(f'''<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>Logos on the same wavelength</title>
<style>
  body {{ margin: 0; padding: 28px; background: #fff; color: #0a0a0c; font: 13px/1.45 "Helvetica Neue", Helvetica, Arial, sans-serif; }}
  main {{ max-width: 980px; margin: auto; display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 28px 20px; }}
  figure {{ margin: 0; }}
  .pic {{ height: 170px; border: 1px solid #e6e6e6; border-radius: 6px; display: grid; place-items: center; }}
  .pic > img {{ width: 170px; height: 92px; object-fit: contain; }}
  .crop {{ height: 84px; overflow: hidden; display: block; }}          /* shows the symbol and hides the name beside it */
  .crop img {{ height: 100%; width: auto; max-width: none; display: block; }}
  figcaption {{ padding: 10px 2px 0; }} b {{ font-weight: 500; }} i {{ font-style: normal; color: #777; }}
  a {{ color: inherit; text-underline-offset: 3px; text-decoration-color: #bbb; }} p {{ margin: 3px 0 0; color: #555; }}
</style>
<main>{"".join(cards)}</main></html>''')
