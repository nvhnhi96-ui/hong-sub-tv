import Foundation

/// A remote control over the home network for TV LG and TV Samsung (20/12/2026), as the computer has it (pc/tvkey.js)
/// and the Android app (TvKey.java). Shop: "khách báo k có giọng đọc" on TV Samsung / LG, then "làm cách 1": the TV keeps
/// the Hóng Sub TV app's sound locked until a key on the remote is pressed; when the TV says so, the iPhone presses RED.
/// TV LG: webOS SSAP (wss :3001, older ws :3000), pointer input socket, "type:button\nname:RED". TV Samsung: the remote
/// control channel (wss :8002, older ws :8001), KEY_RED. The first time the TV asks once to allow; its key / token goes
/// back to the page, which keeps it. The TVs sign their own certificates: accepted only for an address of the home.
final class TvKey: NSObject, URLSessionTaskDelegate {
    private static let home = try! NSRegularExpression(pattern: "^(10\\.|192\\.168\\.|172\\.(1[6-9]|2\\d|3[01])\\.|169\\.254\\.)\\d{1,3}\\.\\d{1,3}(\\.\\d{1,3})?$")
    static func isHome(_ ip: String) -> Bool { home.firstMatch(in: ip, range: NSRange(ip.startIndex..., in: ip)) != nil }

    private lazy var session = URLSession(configuration: .ephemeral, delegate: self, delegateQueue: nil)

    func urlSession(_ s: URLSession, didReceive ch: URLAuthenticationChallenge, completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void) {
        if ch.protectionSpace.authenticationMethod == NSURLAuthenticationMethodServerTrust, TvKey.isHome(ch.protectionSpace.host), let t = ch.protectionSpace.serverTrust {
            completionHandler(.useCredential, URLCredential(trust: t)); return
        }
        completionHandler(.performDefaultHandling, nil)
    }
    func urlSession(_ s: URLSession, task: URLSessionTask, didReceive ch: URLAuthenticationChallenge, completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void) {
        urlSession(s, didReceive: ch, completionHandler: completionHandler)
    }

    enum Err: Error { case msg(String) }

    /// a WebSocket open on the first of the addresses that answers
    private func open(_ urls: [String]) async throws -> (URLSessionWebSocketTask, String) {
        var last: Error = Err.msg("noconnect")
        for u in urls {
            guard let url = URL(string: u), let h = url.host, TvKey.isHome(h) else { continue }
            let t = session.webSocketTask(with: url)
            t.resume()
            do {
                /* a ping shows the socket is open (or fails fast when the TV does not have this port) */
                try await withThrowingTaskGroup(of: Void.self) { g in
                    g.addTask { try await withCheckedThrowingContinuation { (c: CheckedContinuation<Void, Error>) in t.sendPing { e in if let e = e { c.resume(throwing: e) } else { c.resume() } } } }
                    g.addTask { try await Task.sleep(nanoseconds: 5_000_000_000); throw Err.msg("timeout") }
                    try await g.next(); g.cancelAll()
                }
                return (t, u)
            } catch { last = error; t.cancel(with: .goingAway, reason: nil) }
        }
        throw last
    }

    private func recv(_ t: URLSessionWebSocketTask, _ secs: Double) async throws -> [String: Any] {
        try await withThrowingTaskGroup(of: [String: Any].self) { g in
            g.addTask {
                let m = try await t.receive()
                var s = ""
                switch m { case .string(let x): s = x; case .data(let d): s = String(data: d, encoding: .utf8) ?? ""; @unknown default: s = "" }
                return ((try? JSONSerialization.jsonObject(with: Data(s.utf8))) as? [String: Any]) ?? [:]
            }
            g.addTask { try await Task.sleep(nanoseconds: UInt64(max(0.1, secs) * 1e9)); throw Err.msg("timeout") }
            let r = try await g.next()!; g.cancelAll(); return r
        }
    }

    private func json(_ o: [String: Any]) -> String { String(data: (try? JSONSerialization.data(withJSONObject: o)) ?? Data(), encoding: .utf8) ?? "{}" }

    private func lg(_ ip: String, _ token: String, _ key: String) async throws -> [String: Any] {
        let (ws, url) = try await open(["wss://\(ip):3001/", "ws://\(ip):3000/"])
        defer { ws.cancel(with: .goingAway, reason: nil) }
        var asked = false
        var pay: [String: Any] = ["forcePairing": false, "pairingType": "PROMPT", "manifest": [
            "manifestVersion": 1, "appVersion": "1.0",
            "permissions": ["ssap://com.webos.service.networkinput/getPointerInputSocket", "CONTROL_INPUT_JOYSTICK", "CONTROL_MOUSE_AND_KEYBOARD", "READ_RUNNING_APPS"],
            "signatures": [["signatureVersion": 1, "signature": "hongsub"]]]]
        if !token.isEmpty { pay["client-key"] = token }
        try await ws.send(.string(json(["type": "register", "id": "hsreg", "payload": pay])))
        var got: String? = nil
        let end = Date().addingTimeInterval(65)
        while got == nil {
            let left = end.timeIntervalSinceNow
            if left <= 0 { throw Err.msg(asked ? "no-answer" : "timeout") }
            let j = try await recv(ws, left)
            guard (j["id"] as? String) == "hsreg" else { continue }
            let t = j["type"] as? String ?? "", p = j["payload"] as? [String: Any]
            if t == "registered" { got = (p?["client-key"] as? String) ?? token }
            else if t == "error" { let e = String(describing: j["error"] ?? ""); throw Err.msg(e.range(of: "denied|cancel|reject", options: [.regularExpression, .caseInsensitive]) != nil ? "denied" : "lg " + e) }
            else if t == "response", (p?["pairingType"] as? String) == "PROMPT" { asked = true }
        }
        try await ws.send(.string(json(["type": "request", "id": "hssock", "uri": "ssap://com.webos.service.networkinput/getPointerInputSocket"])))
        var path: String? = nil
        let end2 = Date().addingTimeInterval(8)
        while path == nil {
            let left = end2.timeIntervalSinceNow
            if left <= 0 { throw Err.msg("lg-input") }
            let j = try await recv(ws, left)
            guard (j["id"] as? String) == "hssock" else { continue }
            guard let p = j["payload"] as? [String: Any], let sp = p["socketPath"] as? String, !sp.isEmpty else { throw Err.msg("lg-input") }
            path = sp
        }
        guard let pu = URLComponents(string: path!) else { throw Err.msg("lg-input") }
        let sec = url.hasPrefix("wss:") || pu.scheme == "wss"
        let port = pu.port ?? (sec ? 3001 : 3000)
        let (inp, _) = try await open(["\(sec ? "wss" : "ws")://\(ip):\(port)\(pu.percentEncodedPath)\(pu.percentEncodedQuery.map { "?" + $0 } ?? "")"])
        let k = ["RED", "GREEN", "YELLOW", "BLUE", "ENTER", "LEFT", "RIGHT", "UP", "DOWN", "BACK"].contains(key) ? key : "RED"
        try await inp.send(.string("type:button\nname:\(k)\n\n"))
        try? await Task.sleep(nanoseconds: 400_000_000)
        inp.cancel(with: .goingAway, reason: nil)
        return ["ok": true, "token": got ?? "", "asked": asked]
    }

    private func samsung(_ ip: String, _ token: String, _ key: String) async throws -> [String: Any] {
        let name = Data("Hong Sub".utf8).base64EncodedString().addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? ""
        let q = "/api/v2/channels/samsung.remote.control?name=\(name)" + (token.isEmpty ? "" : "&token=\(token.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? "")")
        let (ws, _) = try await open(["wss://\(ip):8002\(q)", "ws://\(ip):8001\(q)"])
        defer { ws.cancel(with: .goingAway, reason: nil) }
        var got: String? = nil
        let end = Date().addingTimeInterval(65)
        while got == nil {
            let left = end.timeIntervalSinceNow
            if left <= 0 { throw Err.msg("no-answer") }
            let j = try await recv(ws, left)
            switch j["event"] as? String ?? "" {
            case "ms.channel.connect": let d = j["data"] as? [String: Any]; let t = d?["token"] as? String ?? ""; got = t.isEmpty ? token : t
            case "ms.channel.unauthorized": throw Err.msg("denied")
            case "ms.channel.timeOut": throw Err.msg("no-answer")
            default: continue
            }
        }
        var k = "KEY_" + (key.hasPrefix("KEY_") ? String(key.dropFirst(4)) : key)
        if !["KEY_RED", "KEY_GREEN", "KEY_YELLOW", "KEY_BLUE", "KEY_ENTER", "KEY_LEFT", "KEY_RIGHT", "KEY_UP", "KEY_DOWN", "KEY_RETURN"].contains(k) { k = "KEY_RED" }
        try await ws.send(.string(json(["method": "ms.remote.control", "params": ["Cmd": "Click", "DataOfCmd": k, "Option": "false", "TypeOfRemote": "SendRemoteKey"]])))
        try? await Task.sleep(nanoseconds: 400_000_000)
        return ["ok": true, "token": got ?? "", "asked": token.isEmpty]
    }

    private static let shared = TvKey()

    /// {kind:'lg'|'samsung', ip, token, key} -> {ok, token, asked, err}
    static func run(_ json: String, done: @escaping ([String: Any]) -> Void) {
        guard let a = (try? JSONSerialization.jsonObject(with: Data(json.utf8))) as? [String: Any] else { done(["ok": false, "err": "bad"]); return }
        let ip = (a["ip"] as? String ?? "").trimmingCharacters(in: .whitespaces), kind = a["kind"] as? String ?? ""
        let token = a["token"] as? String ?? "", key = a["key"] as? String ?? "RED"
        guard isHome(ip) else { done(["ok": false, "err": "no-ip"]); return }
        Task {
            do {
                if kind == "lg" { done(try await shared.lg(ip, token, key)) }
                else if kind == "samsung" { done(try await shared.samsung(ip, token, key)) }
                else { done(["ok": false, "err": "kind"]) }
            } catch Err.msg(let m) { done(["ok": false, "err": m]) }
            catch { done(["ok": false, "err": String(describing: error).prefix(100).description]) }
        }
    }
}
