import UIKit
import Vision

/* Reading the text on the game picture with the iPhone's own reader (Apple Vision), 12/2026.
   The page's own reader (two neural networks run in WebAssembly, ~10 MB of models) needed a lot of memory and time on a
   phone: reading a screen full of text (a phone in the game) took ~2.6 s, the PS picture stood still and iOS closed the
   app's page ("iPhone bị out"). Vision runs on the phone's own chip, beside the page.
   In: a JPEG of the part of the picture to read. Out: one entry per line of text: its words, how sure, the four corners
   (0..1 of the picture, top-left origin), and where each word starts and ends along the line. */
enum NatOcr {
    private static let queue = DispatchQueue(label: "hongsub.ocr", qos: .userInitiated)

    static func read(_ b64: String, langs: [String], fast: Bool, done: @escaping ([String: Any]) -> Void) {
        queue.async {
            let t0 = Date()
            guard let data = Data(base64Encoded: b64), let img = UIImage(data: data), let cg = img.cgImage else {
                done(["ok": false, "err": "image"]); return
            }
            let req = VNRecognizeTextRequest()
            req.recognitionLevel = fast ? .fast : .accurate
            req.usesLanguageCorrection = false   // game text: names and made-up words stay as they are
            if !langs.isEmpty { req.recognitionLanguages = langs }
            req.minimumTextHeight = 0
            let h = VNImageRequestHandler(cgImage: cg, options: [:])
            #if targetEnvironment(simulator)
            req.usesCPUOnly = true   // the simulator has no chip for it
            #endif
            do { try h.perform([req]) } catch {
                #if targetEnvironment(simulator)
                /* the memory measurement (ios/test/soak.sh): when the simulator cannot read, a made-up line in the place of the subtitles */
                let w = ["bridge", "train", "lantern", "harbor", "ladder", "river", "tower", "captain", "window", "garden"], k = Int(Date().timeIntervalSince1970) / 3
                let s = "We should look for the \(w[k % 10]) near the \(w[(k / 10) % 10]) number \(k % 1000)."
                done(["ok": true, "ms": 1, "lines": [["t": s, "c": 0.95, "tl": [0.2, 0.4], "tr": [0.8, 0.4], "bl": [0.2, 0.6], "br": [0.8, 0.6], "w": [[Any]]()]]]); return
                #else
                done(["ok": false, "err": String(describing: error)]); return
                #endif
            }
            var lines: [[String: Any]] = []
            for o in req.results ?? [] {
                guard let c = o.topCandidates(1).first else { continue }
                let s = c.string
                if s.trimmingCharacters(in: .whitespaces).isEmpty { continue }
                // Vision's corners: 0..1 with the origin at the bottom left; the page wants the top left
                func pt(_ p: CGPoint) -> [Double] { [Double(p.x), Double(1 - p.y)] }
                var words: [[Any]] = []
                s.enumerateSubstrings(in: s.startIndex..<s.endIndex, options: .byWords) { _, r, _, _ in
                    if let bb = try? c.boundingBox(for: r) {
                        let a = s.distance(from: s.startIndex, to: r.lowerBound), b = s.distance(from: s.startIndex, to: r.upperBound)
                        words.append([a, b, Double(bb.topLeft.x), Double(bb.topRight.x)])
                    }
                }
                lines.append(["t": s, "c": Double(c.confidence), "tl": pt(o.topLeft), "tr": pt(o.topRight),
                              "bl": pt(o.bottomLeft), "br": pt(o.bottomRight), "w": words])
            }
            done(["ok": true, "lines": lines, "ms": Int(Date().timeIntervalSince(t0) * 1000)])
        }
    }
}
