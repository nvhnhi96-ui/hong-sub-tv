// What Apple's reader really gives for drawn screens with icons beside the labels: the same request as NatOcr.swift, run on
// the Mac that builds the app. Prints one JSON per picture and way of reading. The pictures are drawn by us, not taken from a game.
import Foundation
import Vision
import ImageIO
for path in CommandLine.arguments.dropFirst() {
    guard let src = CGImageSourceCreateWithURL(URL(fileURLWithPath: path) as CFURL, nil), let cg = CGImageSourceCreateImageAtIndex(src, 0, nil) else { print("no image", path); continue }
    for fast in [false, true] {
        let req = VNRecognizeTextRequest()
        req.recognitionLevel = fast ? .fast : .accurate
        req.usesLanguageCorrection = false
        req.recognitionLanguages = ["en-US"]
        req.minimumTextHeight = 0
        do { try VNImageRequestHandler(cgImage: cg, options: [:]).perform([req]) } catch { print("err", error); continue }
        var lines: [[String: Any]] = []
        for o in req.results ?? [] {
            guard let c = o.topCandidates(1).first else { continue }
            let s = c.string
            func pt(_ p: CGPoint) -> [Double] { [Double(p.x), Double(1 - p.y)] }
            var words: [[Any]] = []
            s.enumerateSubstrings(in: s.startIndex..<s.endIndex, options: .byWords) { _, r, _, _ in
                if let bb = try? c.boundingBox(for: r) {
                    words.append([s.distance(from: s.startIndex, to: r.lowerBound), s.distance(from: s.startIndex, to: r.upperBound), Double(bb.topLeft.x), Double(bb.topRight.x)])
                }
            }
            lines.append(["t": s, "c": Double(c.confidence), "tl": pt(o.topLeft), "tr": pt(o.topRight), "bl": pt(o.bottomLeft), "br": pt(o.bottomRight), "w": words])
        }
        let d = try! JSONSerialization.data(withJSONObject: ["f": (path as NSString).lastPathComponent, "fast": fast, "lines": lines])
        print("VISION " + String(data: d, encoding: .utf8)!)
    }
}
