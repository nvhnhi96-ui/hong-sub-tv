import UIKit
import SwiftUI
#if canImport(Translation)
import Translation
#endif

/// Apple's own translator (Translation framework, iOS 18): runs on the iPhone, the text does not leave it, no key.
/// The page asks with "trans:" + JSON (ios/ban1.py, appleAsk):
///   {op:"state",from:"en"}            -> {ok, st:"installed" | "supported" | "unsupported" | "old"}
///   {op:"prepare",from:"en"}          -> iOS asks the person to download the language files, then {ok, st}
///   {op:"text",from:"en",t:[...]}     -> {ok, t:[...]} in the same order
/// A TranslationSession is only handed out by the SwiftUI modifier .translationTask, so an empty 1x1 SwiftUI view sits
/// in the page's controller and keeps the session of the current language pair for as long as the pair stays the same.
/// It does not work in the simulator (Apple): there it answers "unsupported" or an error, the page then says so.
enum AppleTranslate {
    static func run(_ a: [String: Any], on vc: UIViewController, done: @escaping ([String: Any]) -> Void) {
        #if canImport(Translation)
        if #available(iOS 18.0, *) {
            DispatchQueue.main.async { AppleTranslator.shared.run(a, on: vc, done: done) }
            return
        }
        #endif
        done(["ok": (a["op"] as? String) == "state", "st": "old", "err": "Cần iOS 18 trở lên"])
    }
}

#if canImport(Translation)
@available(iOS 18.0, *)
@MainActor
final class AppleTranslator: ObservableObject {
    static let shared = AppleTranslator()

    fileprivate struct Job {
        let texts: [String]?          // nil: only download the language files
        let done: ([String: Any]) -> Void
    }

    @Published fileprivate var config: TranslationSession.Configuration?
    private var from = ""
    private var host: UIViewController?
    private var jobs: [Job] = []
    private var wake: CheckedContinuation<Void, Never>?
    private var gen = 0               // raised when the session in use must not take another job
    private var serving = false

    private func lang(_ s: String) -> Locale.Language {
        // the page's names: en, zh, ja, ko, ... ("auto" is read as English, what the games are played in)
        switch s {
        case "", "auto": return Locale.Language(identifier: "en")
        case "zh", "zh-CN": return Locale.Language(identifier: "zh-Hans")
        case "zh-TW": return Locale.Language(identifier: "zh-Hant")
        default: return Locale.Language(identifier: s)
        }
    }

    private func state(_ f: String) async -> String {
        switch await LanguageAvailability().status(from: lang(f), to: Locale.Language(identifier: "vi")) {
        case .installed: return "installed"
        case .supported: return "supported"
        default: return "unsupported"
        }
    }

    func run(_ a: [String: Any], on vc: UIViewController, done: @escaping ([String: Any]) -> Void) {
        let f = (a["from"] as? String) ?? "en", op = (a["op"] as? String) ?? ""
        Task { @MainActor in
            let st = await state(f)
            if op == "state" { done(["ok": true, "st": st]); return }
            if st == "unsupported" { done(["ok": false, "st": st, "err": "iPhone chưa dịch được ngôn ngữ này sang tiếng Việt"]); return }
            if op == "text" {
                /* never pops Apple's download sheet up over a game: the person downloads it from the settings */
                if st != "installed" { done(["ok": false, "st": st, "err": "Chưa tải gói ngôn ngữ"]); return }
                let t = (a["t"] as? [String]) ?? []
                if t.isEmpty { done(["ok": true, "t": [String]()]); return }
                put(Job(texts: t, done: done), from: f, on: vc)
            } else if op == "prepare" {
                if st == "installed" { done(["ok": true, "st": st]); return }
                put(Job(texts: nil, done: done), from: f, on: vc)
            } else { done(["ok": false, "err": "unknown"]) }
        }
    }

    private func put(_ j: Job, from f: String, on vc: UIViewController) {
        if host == nil {
            let h = UIHostingController(rootView: AppleTranslateView(m: self))
            h.view.backgroundColor = .clear
            h.view.isUserInteractionEnabled = false
            h.view.frame = CGRect(x: 0, y: 0, width: 1, height: 1)
            vc.addChild(h); vc.view.insertSubview(h.view, at: 0); h.didMove(toParent: vc)
            host = h
        }
        if f != from || config == nil {
            /* another language: what still waits was meant for the old session */
            let old = jobs; jobs = []
            old.forEach { $0.done(["ok": false, "err": "đổi ngôn ngữ"]) }
            from = f
            gen += 1; serving = false
            jobs.append(j)
            config = TranslationSession.Configuration(source: lang(f), target: Locale.Language(identifier: "vi"))
        } else {
            jobs.append(j)
            if !serving { gen += 1; config?.invalidate() }   // the session has ended: ask for a new one
        }
        if let w = wake { wake = nil; w.resume() }
    }

    /// called by .translationTask with a session; lives until iOS takes the session back (the task is cancelled)
    fileprivate func serve(_ session: TranslationSession) async {
        let me = gen
        serving = true
        defer { if gen == me { serving = false } }
        while !Task.isCancelled && gen == me {
            if jobs.isEmpty {
                await withTaskCancellationHandler {
                    await withCheckedContinuation { (c: CheckedContinuation<Void, Never>) in
                        if let w = wake { w.resume() }
                        wake = c
                    }
                } onCancel: {
                    Task { @MainActor in if let w = self.wake { self.wake = nil; w.resume() } }
                }
                continue
            }
            let j = jobs.removeFirst()
            do {
                if let t = j.texts {
                    let rq = t.enumerated().map { TranslationSession.Request(sourceText: $0.element, clientIdentifier: String($0.offset)) }
                    var out = [String](repeating: "", count: t.count)
                    for r in try await session.translations(from: rq) {
                        if let c = r.clientIdentifier, let i = Int(c), i < out.count { out[i] = r.targetText }
                    }
                    j.done(["ok": true, "t": out])
                } else {
                    try await session.prepareTranslation()
                    j.done(["ok": true, "st": await state(from)])
                }
            } catch {
                j.done(["ok": false, "st": await state(from), "err": String(error.localizedDescription.prefix(160))])
                /* a session that failed is not used again; what still waits gets a new one */
                if gen == me { gen += 1; serving = false; if !jobs.isEmpty { config?.invalidate() } }
                return
            }
        }
    }
}

@available(iOS 18.0, *)
private struct AppleTranslateView: View {
    @ObservedObject var m: AppleTranslator
    var body: some View {
        Color.clear.frame(width: 1, height: 1)
            .translationTask(m.config) { session in await m.serve(session) }
    }
}
#endif
