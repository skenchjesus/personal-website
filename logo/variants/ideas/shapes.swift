import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

typealias S = CGPath
let U = 100.0
func pt(_ x: Double, _ y: Double) -> CGPoint { CGPoint(x: x * U, y: y * U) }
func rect(_ x0: Double, _ y0: Double, _ x1: Double, _ y1: Double, _ r: Double = 0) -> S {
  let b = CGRect(x: x0 * U, y: y0 * U, width: (x1 - x0) * U, height: (y1 - y0) * U); let r = min(r, (x1 - x0) / 2, (y1 - y0) / 2) * U
  return r > 0 ? CGPath(roundedRect: b, cornerWidth: r, cornerHeight: r, transform: nil) : CGPath(rect: b, transform: nil)
}
func disc(_ x: Double, _ y: Double, _ r: Double) -> S { CGPath(ellipseIn: CGRect(x: (x - r) * U, y: (y - r) * U, width: 2 * r * U, height: 2 * r * U), transform: nil) }
func poly(_ p: [(Double, Double)]) -> S { let m = CGMutablePath(); m.addLines(between: p.map { pt($0.0, $0.1) }); m.closeSubpath(); return m }
func line(_ p: [(Double, Double)], _ w: Double, cap: CGLineCap = .round, join: CGLineJoin = .round) -> S {
  let m = CGMutablePath(); m.addLines(between: p.map { pt($0.0, $0.1) })
  return m.copy(strokingWithWidth: w * U, lineCap: cap, lineJoin: join, miterLimit: 20).normalized(using: .winding)
}
infix operator + : AdditionPrecedence
func + (a: S, b: S) -> S { a.union(b, using: .winding) }
func - (a: S, b: S) -> S { a.subtracting(b, using: .winding) }
func all(_ s: [S]) -> S { s.dropFirst().reduce(s[0]) { $0 + $1 } }
func edge(_ a: S, _ r: Double) -> S { a.copy(strokingWithWidth: 2 * r * U, lineCap: .round, lineJoin: .round, miterLimit: 10).normalized(using: .winding) }
func grow(_ a: S, _ r: Double) -> S { a + edge(a, r) }
func shrink(_ a: S, _ r: Double) -> S { a - edge(a, r) }
/// Fill inner corners and near gaps with curves of radius r (this makes the soft necks).
func melt(_ a: S, _ r: Double) -> S { shrink(grow(a, r), r) }
/// Round outer corners to radius r.
func soften(_ a: S, _ r: Double) -> S { grow(shrink(a, r), r) }
func lean(_ a: S, _ deg: Double) -> S { var t = CGAffineTransform(a: 1, b: 0, c: -tan(deg * .pi / 180), d: 1, tx: 0, ty: 0); return a.copy(using: &t)! }
func shift(_ a: S, _ x: Double, _ y: Double) -> S { var t = CGAffineTransform(translationX: x * U, y: y * U); return a.copy(using: &t)! }

func f(_ v: CGFloat) -> String { String(format: "%g", (Double(v) * 100).rounded() / 100) }
func svg(_ a: S) -> String {
  var d = ""; let b = a.boundingBoxOfPath
  a.applyWithBlock { e in let p = e.pointee.points
    switch e.pointee.type {
    case .moveToPoint: d += "M\(f(p[0].x)) \(f(p[0].y))"
    case .addLineToPoint: d += "L\(f(p[0].x)) \(f(p[0].y))"
    case .addQuadCurveToPoint: d += "Q\(f(p[0].x)) \(f(p[0].y)) \(f(p[1].x)) \(f(p[1].y))"
    case .addCurveToPoint: d += "C\(f(p[0].x)) \(f(p[0].y)) \(f(p[1].x)) \(f(p[1].y)) \(f(p[2].x)) \(f(p[2].y))"
    case .closeSubpath: d += "Z"
    @unknown default: break } }
  return "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"\(f(b.minX)) \(f(b.minY)) \(f(b.width)) \(f(b.height))\"><path fill=\"#0a0a0c\" d=\"\(d)\"/></svg>\n"
}
func png(_ a: S, _ file: String, side: Double = 1200) {
  let b = a.boundingBoxOfPath, k = side / Double(max(b.width, b.height)), w = Int((Double(b.width) * k).rounded(.up)), h = Int((Double(b.height) * k).rounded(.up))
  let c = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: 0)!
  c.setFillColor(gray: 0, alpha: 1); c.fill(CGRect(x: 0, y: 0, width: w, height: h)); c.setFillColor(gray: 1, alpha: 1)
  c.translateBy(x: 0, y: Double(h)); c.scaleBy(x: k, y: -k); c.translateBy(x: -b.minX, y: -b.minY); c.addPath(a); c.fillPath()
  let d = CGImageDestinationCreateWithURL(URL(fileURLWithPath: file) as CFURL, UTType.png.identifier as CFString, 1, nil)!
  CGImageDestinationAddImage(d, c.makeImage()!, nil); CGImageDestinationFinalize(d)
}
func save(_ name: String, _ a: S) { let o = CommandLine.arguments[1]; png(a, "\(o)/\(name).png"); try! svg(a).write(toFile: "\(o)/\(name).svg", atomically: true, encoding: .utf8); print(name, "parts:", a.componentsSeparated(using: .winding).count) }

func turn(_ a: S, _ deg: Double, _ x: Double, _ y: Double) -> S { var t = CGAffineTransform(translationX: x * U, y: y * U).rotated(by: deg * .pi / 180).translatedBy(x: -x * U, y: -y * U); return a.copy(using: &t)! }
/// Keep only the real pieces: drops invisible specks left over from merging.
func clean(_ a: S) -> S {
  let big = a.componentsSeparated(using: .winding).filter { Double($0.boundingBoxOfPath.width) > 0.2 * U }
  return big.dropFirst().reduce(big[0]) { $0 + $1 }
}
/// Points along a circle, angles in degrees (0 is right, 90 is down).
func arc(_ cx: Double, _ cy: Double, _ r: Double, _ a0: Double, _ a1: Double) -> [(Double, Double)] {
  (0...90).map { let a = (a0 + (a1 - a0) * Double($0) / 90) * .pi / 180; return (cx + r * cos(a), cy + r * sin(a)) }
}
