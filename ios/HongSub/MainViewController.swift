import UIKit
import AVFoundation
import WebKit
import os
import CryptoKit

final class MainViewController: UIViewController, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate {
    private var web: WKWebView!
    private var port: Int32 = 0
    private var token = ""
    private static let runToken = (0..<18).map { _ in String(format: "%02x", UInt8.random(in: 0...255)) }.joined()

    /* 7/12/2026: how the last run ended, for the page's "app bị tắt ngang" note. Reports 2260, 2280 and 2309 (GTA VI):
       the page started again 1-6 s after it stopped and the PS5 let it straight back in, so the app had lived on and
       only the page's own process had been ended by iOS; others came 30-140 s later, after the app was closed by hand.
       The page could not tell these apart. It is now told: how many times the page was opened in this run of the app,
       how many times iOS ended its process, whether the person closed the app last time (AppDelegate), how much memory
       iOS still lets the app use, and how many memory warnings came. */
    private static var loads = 0
    private static var webKills = 0
    private static var memWarns = 0
    private static var afterKill = false   // this opening of the page follows iOS ending the page's process
    private static let closedAt: TimeInterval = {
        let d = UserDefaults.standard, t = d.double(forKey: "hsClosedAt")
        d.removeObject(forKey: "hsClosedAt")
        return t
    }()
    private var appVer = ""
    private func memLeft() -> Int {
        return Int(os_proc_available_memory() / 1_048_576)
    }
    /* 16/12/2026 (audit; shop: "iphone vẫn miễn phí"): the shared library's server (kho/src/index.js) gives the iPhone app
       every game's lines only with this ticket, i.<until>.<sig>: HMAC-SHA256 of "ios|<until>" with KhoKey.secret, in
       base64url, first 32 letters; valid 2.5 days (the server takes 3 at most). The page sends it as kt. */
    static func khoTicket() -> String {
        guard !KhoKey.secret.isEmpty, let key = KhoKey.secret.data(using: .utf8) else { return "" }
        let until = Int(Date().timeIntervalSince1970) + 216_000
        let mac = HMAC<SHA256>.authenticationCode(for: Data("ios|\(until)".utf8), using: SymmetricKey(data: key))
        let b = Data(mac).base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
        return "i.\(until).\(b.prefix(32))"
    }
    private func pageInfo() -> String {
        let closed = Self.closedAt > 0 ? Int(Date().timeIntervalSince1970 - Self.closedAt) : -1
        return "window.HSIOS={port:\(port),token:'\(token)',ver:'\(appVer)',ocr:1,fresh:1,pad:\(UIDevice.current.userInterfaceIdiom == .pad ? 1 : 0),kk:'\(Self.khoTicket())',run:{n:\(Self.loads),again:\(Self.afterKill ? 1 : 0),webKills:\(Self.webKills),closed:\(closed),mem:\(memLeft()),memWarns:\(Self.memWarns)}};"
    }
    override func didReceiveMemoryWarning() {
        super.didReceiveMemoryWarning()
        Self.memWarns += 1
        if web != nil { web.evaluateJavaScript("window.hsMemWarn&&window.hsMemWarn(\(memLeft()))", completionHandler: nil) }
    }
    private let bg = UIColor(red: 16 / 255, green: 18 / 255, blue: 22 / 255, alpha: 1)

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }

    /* full screen for the game picture: the page fills the whole screen (also under the notch and the home bar), the
       status bar and the home bar hidden, and the phone turned sideways */
    private var fullOn = false
    private var safeCons: [NSLayoutConstraint] = []
    private var fullCons: [NSLayoutConstraint] = []
    override var prefersStatusBarHidden: Bool { fullOn }
    override var prefersHomeIndicatorAutoHidden: Bool { fullOn }
    private var fullTurn = false
    private func setFull(_ on: Bool, turn: Bool = true) {
        guard on != fullOn || (on && turn != fullTurn) else { return }
        fullOn = on
        fullTurn = on && turn
        NSLayoutConstraint.deactivate(on ? safeCons : fullCons)
        NSLayoutConstraint.activate(on ? fullCons : safeCons)
        setNeedsStatusBarAppearanceUpdate()
        setNeedsUpdateOfHomeIndicatorAutoHidden()
        if #available(iOS 16.0, *), let sc = view.window?.windowScene {
            sc.requestGeometryUpdate(.iOS(interfaceOrientations: fullTurn ? .landscape : .allButUpsideDown)) { _ in }
            setNeedsUpdateOfSupportedInterfaceOrientations()
        }
    }
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { fullTurn ? .landscape : .allButUpsideDown }

    /* "Tắt màn hình, vẫn dịch": iOS stops an app that is locked or behind another app (no video decoding there), so the
       screen is made dark while Hóng Sub stays in front: brightness at the lowest under a black page, and the
       proximity sensor on, so the screen goes fully off when the phone lies face down (as during a phone call) */
    private var darkBright: CGFloat = -1
    private func dark(_ on: Bool) {
        if on {
            if darkBright < 0 { darkBright = UIScreen.main.brightness }
            UIScreen.main.brightness = 0
            UIDevice.current.isProximityMonitoringEnabled = true
        } else {
            UIDevice.current.isProximityMonitoringEnabled = false
            if darkBright >= 0 { UIScreen.main.brightness = darkBright; darkBright = -1 }
        }
    }
    @objc private func leftApp() {
        guard darkBright >= 0 else { return }
        dark(false)
        web.evaluateJavaScript("window.hsDarkOff&&window.hsDarkOff()", completionHandler: nil)
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = bg
        /* one token for the whole run of the app: iOS may close the window's scene and open it again while the app keeps
           running, and the core keeps the token of its first start (a new one would lock the new page out) */
        token = Self.runToken
        let root = Bundle.main.bundlePath + "/web"
        port = hsrp_start(47123, token, root)

        makeWeb()
        UIApplication.shared.isIdleTimerDisabled = true   // the phone stays awake while translating
        NotificationCenter.default.addObserver(self, selector: #selector(leftApp), name: UIApplication.didEnterBackgroundNotification, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(soundCut(_:)), name: AVAudioSession.interruptionNotification, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(soundBack), name: UIApplication.didBecomeActiveNotification, object: nil)
        load()
    }

    private func makeWeb() {
        let cfg = WKWebViewConfiguration()
        cfg.allowsInlineMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = []
        let short = (Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String) ?? ""
        let build = (Bundle.main.infoDictionary?["CFBundleVersion"] as? String) ?? ""
        // "1.0.1 (1036)": reports say which TestFlight build the customer is on
        appVer = build.isEmpty ? short : "\(short) (\(build))"
        /* what the page is told at its start (window.HSIOS) is written anew before every load, see load() */
        cfg.userContentController.add(self, name: "hs")

        web = WKWebView(frame: .zero, configuration: cfg)
        web.translatesAutoresizingMaskIntoConstraints = false
        web.navigationDelegate = self
        web.uiDelegate = self
        web.isOpaque = false
        web.backgroundColor = bg
        web.scrollView.backgroundColor = bg
        if #available(iOS 16.4, *) { web.isInspectable = true }
        view.addSubview(web)
        let g = view.safeAreaLayoutGuide
        safeCons = [
            web.topAnchor.constraint(equalTo: g.topAnchor),
            web.bottomAnchor.constraint(equalTo: g.bottomAnchor),
            web.leadingAnchor.constraint(equalTo: g.leadingAnchor),
            web.trailingAnchor.constraint(equalTo: g.trailingAnchor)
        ]
        fullCons = [
            web.topAnchor.constraint(equalTo: view.topAnchor),
            web.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            web.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            web.trailingAnchor.constraint(equalTo: view.trailingAnchor)
        ]
        NSLayoutConstraint.activate(fullOn ? fullCons : safeCons)
    }

    /* 31/12/2026 (shop: "iPhone chơi lâu có thể bị tắt ngang"): the page runs in a process of its own with a memory ceiling
       of its own (about 2 GB on today's iPhones, less on older ones), whatever the phone still has free. After a long game the page asks for a
       new one at a quiet moment (psFresh in the page): a still picture of it stays on top, the old web view goes with
       its process, a new one opens and takes the console over (the core keeps it meanwhile, rp/mobile/hsrp.c "hold") */
    private var cover: UIImageView?
    private func fresh() {
        guard cover == nil, web != nil else { return }
        web.takeSnapshot(with: nil) { [weak self] img, _ in
            guard let self = self, self.cover == nil, let old = self.web else { return }
            let iv = UIImageView(image: img)
            iv.frame = old.frame
            iv.autoresizingMask = [.flexibleWidth, .flexibleHeight]
            iv.contentMode = .scaleAspectFit
            iv.backgroundColor = self.darkBright >= 0 ? .black : self.bg
            iv.isUserInteractionEnabled = true   // a touch meant for the old page goes nowhere
            self.cover = iv
            old.navigationDelegate = nil
            old.uiDelegate = nil
            old.stopLoading()
            old.configuration.userContentController.removeScriptMessageHandler(forName: "hs")
            old.configuration.userContentController.removeAllUserScripts()
            NSLayoutConstraint.deactivate(self.safeCons + self.fullCons)
            old.removeFromSuperview()
            self.web = nil
            self.makeWeb()
            self.view.addSubview(iv)
            self.load()
            DispatchQueue.main.asyncAfter(deadline: .now() + 9) { [weak self] in self?.uncover(iv) }   // the page never said it is ready
        }
    }
    private func uncover(_ iv: UIImageView?) {
        guard let iv = iv, iv === cover else { return }
        cover = nil
        UIView.animate(withDuration: 0.25, animations: { iv.alpha = 0 }, completion: { _ in iv.removeFromSuperview() })
    }

    /* 28/12/2026: a phone call, Siri or an alarm takes the sound away; iOS does not give it back by itself */
    @objc private func soundCut(_ n: Notification) {
        guard let v = n.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt, AVAudioSession.InterruptionType(rawValue: v) == .ended else { return }
        DispatchQueue.main.async { self.soundBack() }
    }
    @objc private func soundBack() {
        try? AVAudioSession.sharedInstance().setActive(true)
        if web != nil { web.evaluateJavaScript("window.hsSoundBack&&window.hsSoundBack()", completionHandler: nil) }
    }

    private func load() {
        guard port > 0, let u = URL(string: "http://127.0.0.1:\(port)/index.html") else {
            web.loadHTMLString("<body style='background:#101216;color:#fff;font:17px -apple-system;padding:24px'>Không mở được Hóng Sub. Tắt hẳn app rồi mở lại.</body>", baseURL: nil)
            return
        }
        Self.loads += 1
        let uc = web.configuration.userContentController
        uc.removeAllUserScripts()
        uc.addUserScript(WKUserScript(source: pageInfo(), injectionTime: .atDocumentStart, forMainFrameOnly: true))
        Self.afterKill = false
        web.load(URLRequest(url: u))
    }

    // MARK: what the page asks of the app

    func userContentController(_ uc: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let d = message.body as? [String: Any], let cmd = d["cmd"] as? String, let id = d["id"] as? String else { return }
        switch cmd {
        case "ocr":
            /* the page's text reader on the iPhone's own chip (NatOcr) */
            NatOcr.read(d["img"] as? String ?? "", langs: d["langs"] as? [String] ?? [], fast: (d["fast"] as? Bool) ?? false) { [weak self] res in
                guard let self = self, let data = try? JSONSerialization.data(withJSONObject: res), let s = String(data: data, encoding: .utf8),
                      let idData = try? JSONSerialization.data(withJSONObject: [id]), let ids = String(data: idData, encoding: .utf8) else { return }
                DispatchQueue.main.async { self.web.evaluateJavaScript("window.hsOcrNat&&window.hsOcrNat(\(ids)[0],\(s))", completionHandler: nil) }
            }
        case "psnLogin":
            PsnLogin.present(from: self) { [weak self] res in self?.reply(id, res) }
        case "psnForget":
            PsnLogin.forget { [weak self] in self?.reply(id, ["ok": true]) }
        case "psnCancel":
            PsnLogin.cancel()
            reply(id, ["ok": true])
        case "openSettings":   /* "Cho phép Mạng cục bộ": the app's own page in the iPhone's settings */
            if let u = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(u) }
            reply(id, ["ok": true])
        case "psnBrowser":
            PsnLogin.browser()
            reply(id, ["ok": true])
        case "fullOn", "fullOnFree", "fullOff":
            setFull(cmd != "fullOff", turn: cmd == "fullOn")
            reply(id, ["ok": true])
        case "darkOn":
            dark(true)
            reply(id, ["ok": true])
        case "darkOff":
            dark(false)
            reply(id, ["ok": true])
        case "fresh":
            fresh()
        case "freshOk":   /* the new page has the console: its own picture comes within a moment */
            let iv = cover
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.7) { [weak self] in self?.uncover(iv) }
        case "samsungClose":
            SamsungLogin.close()
            reply(id, ["ok": true])
        default:
            /* TV Samsung: the account sign-in window, and requests to Samsung's certificate service */
            if cmd.hasPrefix("trans:"), let data = String(cmd.dropFirst(6)).data(using: .utf8),
               let a = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] {   /* Apple's translator on the iPhone itself */
                AppleTranslate.run(a, on: self) { [weak self] res in self?.reply(id, res) }
            } else if cmd.hasPrefix("psnRefresh:") {
                PsnLogin.refresh(String(cmd.dropFirst(11))) { [weak self] res in self?.reply(id, res) }
            } else if cmd.hasPrefix("psnCode:") {
                PsnLogin.fromUrl(String(cmd.dropFirst(8))) { [weak self] res in self?.reply(id, res) }
            } else if cmd.hasPrefix("samsungLogin:") {
                SamsungLogin.present(from: self, url: String(cmd.dropFirst(13))) { [weak self] res in self?.reply(id, res) }
            } else if cmd.hasPrefix("tvkey:") {   /* 20/12/2026: press RED on a TV LG / Samsung so it lets the TV app's sound play (TvKey) */
                TvKey.run(String(cmd.dropFirst(6))) { [weak self] res in self?.reply(id, res) }
            } else if cmd.hasPrefix("http:"), let data = String(cmd.dropFirst(5)).data(using: .utf8),
                      let a = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] {
                NatHttp.run(a) { [weak self] res in self?.reply(id, res) }
            } else {
                reply(id, ["ok": false, "err": "unknown"])
            }
        }
    }

    private func reply(_ id: String, _ obj: [String: Any]) {
        guard let data = try? JSONSerialization.data(withJSONObject: obj), let s = String(data: data, encoding: .utf8),
              let idData = try? JSONSerialization.data(withJSONObject: [id]), let ids = String(data: idData, encoding: .utf8) else { return }
        DispatchQueue.main.async { self.web.evaluateJavaScript("window.hsNat&&window.hsNat(\(ids)[0],\(s))", completionHandler: nil) }
    }

    // MARK: links open in Safari, the page stays

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if let u = action.request.url, let scheme = u.scheme?.lowercased(), scheme == "http" || scheme == "https",
           u.host != "127.0.0.1", action.targetFrame?.isMainFrame ?? true {
            UIApplication.shared.open(u)
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let u = action.request.url { UIApplication.shared.open(u) }
        return nil
    }

    /* iOS ended the page's own process (nearly always: the phone short of memory): counted, and the page opens again */
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        Self.webKills += 1
        Self.afterKill = true
        load()
    }

    /* the camera, for "Camera chĩa vào TV" (iOS asks the person once) */
    @available(iOS 15.0, *)
    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo,
                 type: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        decisionHandler(origin.host == "127.0.0.1" ? .grant : .prompt)
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        present(a, animated: true)
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "Hủy", style: .cancel) { _ in completionHandler(false) })
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        present(a, animated: true)
    }
}
