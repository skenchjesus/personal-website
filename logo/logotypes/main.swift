// Draws 50 logotypes to sit beside the logo. Run from this folder:
//   swiftc -O ../variants/ideas/shapes.swift letters.swift main.swift -o /tmp/logotypes && /tmp/logotypes . /tmp/logotype-pictures
// svg/ gets each name on its own, with-logo/ gets the logo and name together, and the second folder gets PNGs for sheet.py.
import CoreGraphics
import CoreText
import Foundation

let out = CommandLine.arguments[1], pics = CommandLine.arguments[2]
let fm = FileManager.default
for d in ["\(out)/svg", "\(out)/with-logo", pics] { try! fm.createDirectory(atPath: d, withIntermediateDirectories: true) }
let n = "michael ottiger", N = "MICHAEL OTTIGER"

/// The logo, exactly as in logo/mo.svg.
let logo: S = (fin(rect(0, 0, 8, 4) - rect(2, 1, 4, 3) - rect(3, 2.9, 4, 9) - rect(-1, 1, 1, 9), 0.25)) - disc(6, 2, 1)

var count = 0, list = ""
func keep(_ name: String, _ kind: String, _ s: S, _ both: S) {
  count += 1; let id = String(format: "%02d", count), file = "\(id)-" + name.lowercased().replacingOccurrences(of: ",", with: "").replacingOccurrences(of: "'", with: "").replacingOccurrences(of: " ", with: "-")
  try! svg(s).write(toFile: "\(out)/svg/\(file).svg", atomically: true, encoding: .utf8); try! svg(both).write(toFile: "\(out)/with-logo/\(file).svg", atomically: true, encoding: .utf8)
  png(both, "\(pics)/\(file).png", side: 2000); list += "\(file)\t\(name)\t\(kind)\n" }
/// Logo on the left, `times` as tall as `tall`, centred on the band from y0 to y1.
func beside(_ s: S, _ y0: Double, _ y1: Double, height: Double) -> S {
  let k = height / 4, x = Double(s.boundingBoxOfPath.minX) / U, m = CGMutablePath()
  m.addPath(shift(scaled(logo, k), x - 8 * k - 1.35 * k, (y0 + y1) / 2 - height / 2)); m.addPath(s); return m }
func one(_ name: String, _ kind: String, _ s: S, X: Double, up: Double, times: Double = 0) { keep(name, kind, s, beside(s, -up, X, height: (X + up) * (times > 0 ? times : up > 0 ? 1.3 : 1.8))) }
func pair(_ a: S, _ b: S) -> S { let m = CGMutablePath(); m.addPath(a); m.addPath(b); return m }
/// Two words, one above the other; the logo spans both.
func two(_ name: String, _ kind: String, _ a: S, _ b: S, drop: Double, dx: Double = 0, top: Double, X: Double) {
  let s = pair(a, shift(b, dx, drop)); keep(name, kind, s, beside(s, top, drop + X, height: drop + X - top)) }

func block(_ name: String, _ kind: String, _ k: Block, _ t: String = n, gap: Double = 0.6, space: Double = 2.4, times: Double = 0) {
  one(name, kind, word(t, gap: gap, X: k.X, space: space) { k.glyph($0) }, X: k.X, up: t == N ? 0 : k.up, times: times) }
func ring(_ name: String, _ k: Ring, gap: Double = 0.6, space: Double = 2.2) { one(name, "Round", word(n, gap: gap, X: k.X, space: space) { k.glyph($0) }, X: k.X, up: k.up) }

// ---- 1 to 8: the same bones. Strokes, corners and round O come straight from the logo.
var kind = "Same bones"
block("Grid", kind, Block())
block("Grid, taller", kind, Block(X: 5, h: 1, c: 1.6, up: 2, hole: 0.9))
block("Grid, medium", kind, Block(v: 0.75, h: 0.62, r: 0.18, hole: 1.15))
block("Grid, light", kind, Block(v: 0.42, h: 0.38, c: 2.5, r: 0.13, hole: 0), gap: 0.95, space: 3)
block("Grid, wide", kind, Block(c: 3.3, hole: 1.1), gap: 0.7, space: 3)
block("Grid, narrow", kind, Block(X: 6.4, v: 0.95, h: 0.9, c: 1.0, up: 2.2, dn: 2.2, r: 0.2, hole: 0), gap: 0.55, space: 1.8, times: 1.05)
block("Grid, sharp", kind, Block(r: 0.03))
block("Grid, soft", kind, Block(r: 0.39), gap: 0.65)
// ---- 9 to 12: the arm and the foot
kind = "Arm and foot"
block("Every letter gets the arm", kind, Block(arm: 0.8, foot: 0.8), gap: 0.65)
block("Arm, medium", kind, Block(v: 0.72, h: 0.6, r: 0.18, hole: 1.1, arm: 0.8, foot: 0.8), gap: 0.7)
do { let k = Block(); one("Joined double t", kind, word("michael owiger", gap: 0.6, X: 4) { k.glyph($0) }, X: 4, up: k.up) }
do { let k = Block(), a = Block(arm: 0.9, foot: 0.9); one("Arm on the first letter only", kind, word("Michael ottiger", gap: 0.6, X: 4) { $0 == "M" ? a.glyph("m") : k.glyph($0) }, X: 4, up: k.up) }
// ---- 13 to 15: one bar
kind = "One bar"
func barred(_ k: Block, gap: Double) -> S { let parts = ["michael", "ottiger"].map { w -> S in let s = word(w, gap: gap, X: k.X, pull: 0.2) { k.glyph($0) }; return s + rect(0.3, 0, width(s) - 0.3, k.h) }
  return pair(parts[0], shift(parts[1], width(parts[0]) + 1.8, 0)) }
one("Hung from one bar", kind, barred(Block(), gap: 0.7), X: 4, up: 1.8)
one("Hung from one bar, medium", kind, barred(Block(v: 0.75, h: 0.62, r: 0.18, hole: 1.15), gap: 0.8), X: 4, up: 1.8)
do { let k = Block(X: 4, v: 0.72, h: 0.6, c: 1.7, r: 0.18, hole: 0.85), s = scaled(word(N, gap: 0.75, X: 4, space: 2) { k.glyph($0) }, 0.5), w = width(s), m = CGMutablePath()
  m.addPath(logo + rect(7, 0, 9 + w, 1, 0.25)); m.addPath(shift(s, 9, 2)); keep("The logo's bar runs over the name", kind, s, m) }
// ---- 16 to 22: capitals
kind = "Capitals"
block("Capitals", kind, Block(), N, gap: 0.8, space: 2.6)
block("Capitals, medium", kind, Block(v: 0.72, h: 0.62, r: 0.18, hole: 1.15), N, gap: 0.95, space: 2.8)
block("Capitals, light and open", kind, Block(v: 0.4, h: 0.4, c: 2.7, r: 0.13, hole: 0), N, gap: 2, space: 5)
block("Capitals, tall", kind, Block(X: 6.4, h: 0.95, c: 1.15, r: 0.22, hole: 0), N, gap: 0.65, space: 2, times: 1.3)
block("Capitals, wide", kind, Block(h: 0.85, c: 3.6, hole: 1.1), N, gap: 0.9, space: 3.4)
block("Capitals, slits", kind, Block(v: 1.55, h: 1.05, c: 0.45, inset: 1.2, r: 0.12, hole: 0.75), N, gap: 0.42, space: 1.8)
do { let k = Block(); one("One height, mixed letters", kind, word("MICHaeL OTTIGeR", gap: 0.75, X: 4) { k.glyph($0) }, X: 4, up: 0) }
// ---- 23 to 28: solid
kind = "Solid"
block("Slits", kind, Block(v: 1.5, h: 1.08, c: 0.45, inset: 1.2, up: 1.6, dn: 1.6, r: 0.12, hole: 0.75), gap: 0.42, space: 1.8)
do { let k = Holes(); one("Round holes", kind, word(n, gap: 0.5, X: 4, space: 2) { k.glyph($0) }, X: 4, up: k.up) }
do { let k = Holes(v: 1.2, hole: 0.62, slit: 0.34, r: 0.2); one("Small round holes", kind, word(n, gap: 0.36, X: 4, space: 1.8) { k.glyph($0) }, X: 4, up: k.up) }
do { let k = Block(X: 4, v: 0.95, h: 0.8, c: 1.8, r: 0.2, hole: 0.95), s = shift(word(N, gap: 0.75, X: 4, space: 2) { k.glyph($0) }, 2, 2), w = width(s), p = rect(0, 0, w + 4, 8, 0.5) - s
  keep("Cut out of a plate", kind, p, beside(p, 0, 8, height: 8)) }
let narrow = { (c: Character) -> S in (c == "m" ? Block(v: 0.72, h: 0.8, c: 0.92) : c == "M" ? Block(v: 0.72, h: 0.8, c: 0.92) : Block()).glyph(c) }
/// One letter centred in a cell 4 wide.
func cell(_ c: Character) -> S { let s = narrow(c), b = s.boundingBoxOfPath; return shift(s, 2 - Double(b.midX) / U, 0) }
func cells(_ t: String, _ pitch: Double) -> S { let m = CGMutablePath(); for (i, c) in t.enumerated() { m.addPath(shift(cell(c), Double(i) * pitch, 0)) }; return m }
do { let m = CGMutablePath(); for (r, t) in ["MICHAEL", "OTTIGER"].enumerated() { for (i, c) in t.enumerated() { m.addPath(shift(rect(-0.9, -0.9, 4.9, 4.9, 0.4) - cell(c), Double(i) * 6.1, Double(r) * 6.1)) } }
  keep("Fourteen tiles", kind, m, beside(m, -0.9, 11, height: 11.9)) }
two("Seven over seven", "Stacked", cells("MICHAEL", 4.9), cells("OTTIGER", 4.9), drop: 4.9, top: 0, X: 4)
// ---- 29 to 33: more stacked
kind = "Stacked"
func fit(_ t: String, _ k: Block, gap: Double, to w: Double) -> S { let s = word(t, gap: gap, X: k.X) { k.glyph($0) }, slack = w - width(s)   // open the gaps until both words are as wide
  return word(t, gap: gap + slack / Double(t.count - 1), X: k.X) { k.glyph($0) } }
do { let k = Block(), a = word("michael", gap: 0.6, X: 4) { k.glyph($0) }, b = word("ottiger", gap: 0.6, X: 4) { k.glyph($0) }; two("Stacked", kind, a, b, drop: 6.5, top: -1.8, X: 4) }
do { let k = Block(), a = word("michael", gap: 0.6, X: 4) { k.glyph($0) }, b = word("ottiger", gap: 0.6, X: 4) { k.glyph($0) }; two("Stepped, like the arm", kind, a, b, drop: 6.5, dx: width(a) - width(b), top: -1.8, X: 4) }
do { let l = Block(v: 0.42, h: 0.4, c: 2.6, r: 0.13, hole: 0), k = Block(), b = word("OTTIGER", gap: 0.8, X: 4) { k.glyph($0) }; two("Light over heavy", kind, fit("MICHAEL", l, gap: 1, to: width(b)), b, drop: 5.2, top: 0, X: 4) }
do { let sq = { (c: Character) in bitmap(c) { rect($0 + 0.05, $1 + 0.05, $0 + 0.95, $1 + 0.95, 0.2) } }, f = { (t: String) -> S in var x = 0.0; let m = CGMutablePath(); for c in t { let w = Double(bits[c]!.map(\.count).max()!); m.addPath(shift(sq(c), x, 0)); x += w + 1 }; return m }
  let a = f("michael"), b = f("ottiger"), s = pair(a, shift(b, width(a) + 3.2, 0)); one("Squares", "Modular", s, X: 5, up: 2)
  let dt = { (t: String) -> S in var x = 0.0; let m = CGMutablePath(); for c in t { let w = Double(bits[c]!.map(\.count).max()!); m.addPath(shift(bitmap(c) { disc($0 + 0.5, $1 + 0.5, 0.44) }, x, 0)); x += w + 1 }; return m }
  let c = dt("michael"), d = dt("ottiger"); one("Dots", "Modular", pair(c, shift(d, width(c) + 3.2, 0)), X: 5, up: 2) }
// ---- 34 to 39: round
ring("Round", Ring()); ring("Round, heavy", Ring(w: 1.3), gap: 0.45, space: 1.9); ring("Round, light", Ring(w: 0.42), gap: 0.95, space: 2.6)
ring("Round, softened", Ring(w: 1, r: 0.25)); ring("Round, stencil", Ring(w: 1.1, gap: 0.24))
do { let k = Ring(w: 0.42), h = Ring(w: 1.25); one("Heavy m, heavy o", "Round", word("Michael Ottiger", gap: 0.85, X: 4, space: 2.4) { $0 == "M" ? h.glyph("m") : $0 == "O" ? h.glyph("o") : k.glyph($0) }, X: 4, up: 1.8) }

// ---- 40 to 50: set in fonts already on this Mac
func type(_ t: String, _ font: String, track: Double = 0, caps: Bool = false, X: Double = 4) -> S {
  let f = CTFontCreateWithName(font as CFString, 1000, nil); precondition(CTFontCopyPostScriptName(f) as String == font, "missing font \(font)")
  let k = X * U / Double(caps ? CTFontGetCapHeight(f) : CTFontGetXHeight(f))
  let a = NSAttributedString(string: t, attributes: [.init(kCTFontAttributeName as String): f, .init(kCTKernAttributeName as String): track * 1000]), m = CGMutablePath()
  for run in CTLineGetGlyphRuns(CTLineCreateWithAttributedString(a)) as! [CTRun] { let c = CTRunGetGlyphCount(run); var g = [CGGlyph](repeating: 0, count: c), p = [CGPoint](repeating: .zero, count: c)
    CTRunGetGlyphs(run, CFRange(), &g); CTRunGetPositions(run, CFRange(), &p); let rf = (CTRunGetAttributes(run) as NSDictionary)[kCTFontAttributeName] as! CTFont
    for i in 0..<c { if let q = CTFontCreatePathForGlyph(rf, g[i], nil) { m.addPath(q, transform: CGAffineTransform(translationX: p[i].x, y: p[i].y)) } } }
  var flip = CGAffineTransform(a: k, b: 0, c: 0, d: -k, tx: 0, ty: X * U); return m.copy(using: &flip)! }
func font(_ name: String, _ t: String, _ f: String, track: Double = 0, times: Double = 0) { let caps = t == N, s = type(t, f, track: track, caps: caps); one(name, "Set in a font", s, X: 4, up: caps ? 0 : 1.6, times: times) }
font("Neue Haas Grotesk, bold", n, "NHaasGroteskDSPro-75Bd", track: -0.015)
font("Neue Haas Grotesk, medium", "Michael Ottiger", "NHaasGroteskDSPro-65Md", track: -0.005)
font("Area Extended, extra bold", n, "AreaExtended-ExtraBold", track: -0.03)
font("Termina, demi", N, "Termina-Demi", track: 0.02)
font("Avant Garde, demi", n, "ITCAvantGardePro-Demi", track: -0.02)
font("Space Grotesk, medium", n, "SpaceGrotesk-Light_Medium", track: -0.02)
font("DIN Alternate", N, "DINAlternate-Bold", track: 0.06)
font("Source Code, medium", n, "SourceCodePro-Medium", track: -0.03)
font("Kaneda Gothic, bold", N, "KanedaGothic-Bold", track: 0.01, times: 1.35)
font("Univers, medium, open", N, "UniversCE-Medium", track: 0.22)
do { let k = Block(), f = { (c: Character) -> S in c == "o" ? k.glyph("o") : fin(type(String(c), "NHaasGroteskDSPro-75Bd"), 0.13) }
  one("Grotesk with your O", "Set in a font", word(n, gap: 0.72, X: 4, space: 2) { f($0) }, X: 4, up: 1.6) }
png(logo, "\(pics)/logo.png", side: 2400)
try! list.write(toFile: "\(pics)/list.tsv", atomically: true, encoding: .utf8); print(count)
