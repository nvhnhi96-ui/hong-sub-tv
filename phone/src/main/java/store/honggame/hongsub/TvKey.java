package store.honggame.hongsub;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.security.cert.X509Certificate;
import java.util.regex.Pattern;

import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509TrustManager;

/** A remote control over the home network for TV LG and TV Samsung (20/12/2026), as the computer has it (pc/tvkey.js).
 *  Shop: "khách báo k có giọng đọc" on TV Samsung / LG, then "làm cách 1": the TV keeps the Hóng Sub TV app's sound
 *  locked until a key on the remote is pressed; when the TV says so, the phone presses RED for the customer.
 *  TV LG: webOS SSAP (wss :3001, older ws :3000), pointer input socket, "type:button\nname:RED". TV Samsung: the remote
 *  control channel (wss :8002, older ws :8001), KEY_RED. The first time the TV asks once to allow; its key / token goes
 *  back to the page, which keeps it. The TVs sign their own certificates: accepted only for an address of the home. */
final class TvKey {
    private TvKey() { }

    private static final Pattern HOME = Pattern.compile("^(10\\.|192\\.168\\.|172\\.(1[6-9]|2\\d|3[01])\\.|169\\.254\\.)\\d{1,3}\\.\\d{1,3}(\\.\\d{1,3})?$");
    private static final SecureRandom RND = new SecureRandom();

    static boolean isHome(String ip) { return ip != null && HOME.matcher(ip).matches(); }

    /** a small WebSocket client (text frames) */
    static final class Ws {
        final Socket s; final InputStream in; final OutputStream out; String url = "";
        Ws(Socket s) throws Exception { this.s = s; in = s.getInputStream(); out = s.getOutputStream(); }

        static Ws open(String url, int ms) throws Exception {
            URI u = new URI(url);
            if (!isHome(u.getHost())) throw new Exception("not-home");
            boolean sec = "wss".equals(u.getScheme());
            int port = u.getPort() > 0 ? u.getPort() : (sec ? 443 : 80);
            Socket raw = new Socket();
            try { raw.connect(new InetSocketAddress(u.getHost(), port), ms); }
            catch (java.net.ConnectException e) { throw new Exception("refused"); }
            Socket s = raw;
            if (sec) {
                SSLContext c = SSLContext.getInstance("TLS");
                c.init(null, new TrustManager[]{ new X509TrustManager() {   /* the TV's own certificate, home addresses only */
                    public void checkClientTrusted(X509Certificate[] a, String b) { }
                    public void checkServerTrusted(X509Certificate[] a, String b) { }
                    public X509Certificate[] getAcceptedIssuers() { return new X509Certificate[0]; }
                } }, RND);
                SSLSocket t = (SSLSocket) c.getSocketFactory().createSocket(raw, u.getHost(), port, true);
                t.startHandshake();
                s = t;
            }
            s.setSoTimeout(ms);
            Ws w = new Ws(s);
            byte[] k = new byte[16]; RND.nextBytes(k);
            String path = (u.getRawPath() == null || u.getRawPath().isEmpty() ? "/" : u.getRawPath()) + (u.getRawQuery() != null ? "?" + u.getRawQuery() : "");
            w.out.write(("GET " + path + " HTTP/1.1\r\nHost: " + u.getHost() + ":" + port + "\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: "
                + android.util.Base64.encodeToString(k, android.util.Base64.NO_WRAP) + "\r\nSec-WebSocket-Version: 13\r\n\r\n").getBytes(StandardCharsets.ISO_8859_1));
            w.out.flush();
            ByteArrayOutputStream h = new ByteArrayOutputStream();
            int b, n = 0;
            while ((b = w.in.read()) >= 0) { h.write(b); n = (b == '\r' || b == '\n') ? n + 1 : 0; if (n == 4) break; if (h.size() > 8192) break; }
            String head = h.toString("ISO-8859-1");
            if (!head.matches("(?s)^HTTP/1\\.\\d 101.*")) { w.close(); throw new Exception("http " + (head.length() > 12 ? head.substring(9, 12) : "?")); }
            return w;
        }

        void send(String text) throws Exception {
            byte[] p = text.getBytes(StandardCharsets.UTF_8), m = new byte[4]; RND.nextBytes(m);
            ByteArrayOutputStream f = new ByteArrayOutputStream();
            f.write(0x81);
            if (p.length < 126) f.write(0x80 | p.length); else { f.write(0x80 | 126); f.write(p.length >> 8); f.write(p.length & 255); }
            f.write(m);
            for (int i = 0; i < p.length; i++) f.write(p[i] ^ m[i & 3]);
            out.write(f.toByteArray()); out.flush();
        }

        private int rd() throws Exception { int b = in.read(); if (b < 0) throw new Exception("closed"); return b; }

        /** the next text message, or an exception when the time set runs out */
        String recv(int ms) throws Exception {
            s.setSoTimeout(ms);
            ByteArrayOutputStream msg = new ByteArrayOutputStream();
            for (;;) {
                int b0, b1;
                try { b0 = rd(); } catch (java.net.SocketTimeoutException e) { throw new Exception("timeout"); }
                b1 = rd();
                int op = b0 & 15; long len = b1 & 127;
                if (len == 126) len = (rd() << 8) | rd();
                else if (len == 127) { len = 0; for (int i = 0; i < 8; i++) len = (len << 8) | rd(); }
                byte[] mk = (b1 & 0x80) != 0 ? new byte[]{ (byte) rd(), (byte) rd(), (byte) rd(), (byte) rd() } : null;
                if (len > 4_000_000) throw new Exception("big");
                byte[] p = new byte[(int) len];
                int got = 0; while (got < p.length) { int r = in.read(p, got, p.length - got); if (r < 0) throw new Exception("closed"); got += r; }
                if (mk != null) for (int i = 0; i < p.length; i++) p[i] ^= mk[i & 3];
                if (op == 8) throw new Exception("closed");
                if (op == 9) { ByteArrayOutputStream f = new ByteArrayOutputStream(); f.write(0x8a); f.write(0x80 | Math.min(125, p.length)); f.write(new byte[4]); f.write(p, 0, Math.min(125, p.length)); out.write(f.toByteArray()); continue; }
                if (op == 1 || op == 2 || op == 0) msg.write(p);
                if ((b0 & 0x80) != 0 && op != 10) return msg.toString("UTF-8");
            }
        }

        void close() {
            try { out.write(new byte[]{ (byte) 0x88, (byte) 0x80, 0, 0, 0, 0 }); } catch (Exception ignored) { }
            try { s.close(); } catch (Exception ignored) { }
        }
    }

    private static Ws first(String[] urls, int ms) throws Exception {
        Exception last = null;
        for (String u : urls) { try { Ws w = Ws.open(u, ms); w.url = u; return w; } catch (Exception e) { last = e; } }
        throw last != null ? last : new Exception("noconnect");
    }

    private static JSONObject lg(String ip, String token, String key) throws Exception {
        Ws ws = first(new String[]{ "wss://" + ip + ":3001/", "ws://" + ip + ":3000/" }, 5000);
        boolean asked = false;
        try {
            JSONObject man = new JSONObject().put("manifestVersion", 1).put("appVersion", "1.0")
                .put("permissions", new org.json.JSONArray().put("ssap://com.webos.service.networkinput/getPointerInputSocket").put("CONTROL_INPUT_JOYSTICK").put("CONTROL_MOUSE_AND_KEYBOARD").put("READ_RUNNING_APPS"))
                .put("signatures", new org.json.JSONArray().put(new JSONObject().put("signatureVersion", 1).put("signature", "hongsub")));
            JSONObject pay = new JSONObject().put("forcePairing", false).put("pairingType", "PROMPT").put("manifest", man);
            if (!token.isEmpty()) pay.put("client-key", token);
            ws.send(new JSONObject().put("type", "register").put("id", "hsreg").put("payload", pay).toString());
            String gotKey = null;
            long end = System.currentTimeMillis() + 65000;
            while (gotKey == null) {
                long left = end - System.currentTimeMillis(); if (left <= 0) throw new Exception(asked ? "no-answer" : "timeout");
                JSONObject j = new JSONObject(ws.recv((int) Math.min(left, 65000)));
                if (!"hsreg".equals(j.optString("id"))) continue;
                String t = j.optString("type");
                if ("registered".equals(t)) { JSONObject p = j.optJSONObject("payload"); gotKey = p != null ? p.optString("client-key", token) : token; }
                else if ("error".equals(t)) throw new Exception(j.optString("error").matches("(?is).*(denied|cancel|reject).*") ? "denied" : "lg " + j.optString("error"));
                else if ("response".equals(t)) { JSONObject p = j.optJSONObject("payload"); if (p != null && "PROMPT".equals(p.optString("pairingType"))) asked = true; }
            }
            ws.send(new JSONObject().put("type", "request").put("id", "hssock").put("uri", "ssap://com.webos.service.networkinput/getPointerInputSocket").toString());
            String path = null;
            long end2 = System.currentTimeMillis() + 8000;
            while (path == null) {
                long left = end2 - System.currentTimeMillis(); if (left <= 0) throw new Exception("lg-input");
                JSONObject j = new JSONObject(ws.recv((int) left));
                if (!"hssock".equals(j.optString("id"))) continue;
                JSONObject p = j.optJSONObject("payload");
                if ("error".equals(j.optString("type")) || p == null || p.optString("socketPath").isEmpty()) throw new Exception("lg-input " + j.optString("error"));
                path = p.optString("socketPath");
            }
            URI pu = new URI(path);
            boolean sec = ws.url.startsWith("wss:") || "wss".equals(pu.getScheme());
            int port = pu.getPort() > 0 ? pu.getPort() : (sec ? 3001 : 3000);
            Ws inp = Ws.open((sec ? "wss://" : "ws://") + ip + ":" + port + pu.getRawPath() + (pu.getRawQuery() != null ? "?" + pu.getRawQuery() : ""), 5000);
            inp.send("type:button\nname:" + (key.matches("RED|GREEN|YELLOW|BLUE|ENTER|LEFT|RIGHT|UP|DOWN|BACK") ? key : "RED") + "\n\n");
            Thread.sleep(400);
            inp.close();
            return new JSONObject().put("ok", true).put("token", gotKey).put("asked", asked);
        } finally { ws.close(); }
    }

    private static JSONObject samsung(String ip, String token, String key) throws Exception {
        String name = android.util.Base64.encodeToString("Hong Sub".getBytes(StandardCharsets.UTF_8), android.util.Base64.NO_WRAP);
        String path = "/api/v2/channels/samsung.remote.control?name=" + java.net.URLEncoder.encode(name, "UTF-8") + (token.isEmpty() ? "" : "&token=" + java.net.URLEncoder.encode(token, "UTF-8"));
        Ws ws = first(new String[]{ "wss://" + ip + ":8002" + path, "ws://" + ip + ":8001" + path }, 5000);
        try {
            String got = null; boolean asked = token.isEmpty();
            long end = System.currentTimeMillis() + 65000;
            while (got == null) {
                long left = end - System.currentTimeMillis(); if (left <= 0) throw new Exception("no-answer");
                JSONObject j = new JSONObject(ws.recv((int) left));
                String ev = j.optString("event");
                if ("ms.channel.connect".equals(ev)) { JSONObject d = j.optJSONObject("data"); got = d != null ? d.optString("token", token) : token; if (got.isEmpty()) got = token; }
                else if ("ms.channel.unauthorized".equals(ev)) throw new Exception("denied");
                else if ("ms.channel.timeOut".equals(ev)) throw new Exception("no-answer");
            }
            String k = "KEY_" + key.replaceFirst("^KEY_", "");
            if (!k.matches("KEY_(RED|GREEN|YELLOW|BLUE|ENTER|LEFT|RIGHT|UP|DOWN|RETURN)")) k = "KEY_RED";
            ws.send(new JSONObject().put("method", "ms.remote.control").put("params", new JSONObject().put("Cmd", "Click").put("DataOfCmd", k).put("Option", "false").put("TypeOfRemote", "SendRemoteKey")).toString());
            Thread.sleep(400);
            return new JSONObject().put("ok", true).put("token", got).put("asked", asked);
        } finally { ws.close(); }
    }

    /** {kind:'lg'|'samsung', ip, token, key} -> {ok, token, asked, err} */
    static String handle(JSONObject a) {
        String ip = a.optString("ip").trim(), kind = a.optString("kind"), token = a.optString("token"), key = a.optString("key", "RED");
        try {
            if (!isHome(ip)) return "{\"ok\":false,\"err\":\"no-ip\"}";
            if ("lg".equals(kind)) return lg(ip, token, key).toString();
            if ("samsung".equals(kind)) return samsung(ip, token, key).toString();
            return "{\"ok\":false,\"err\":\"kind\"}";
        } catch (Throwable e) {
            try { return new JSONObject().put("ok", false).put("err", String.valueOf(e.getMessage())).toString(); } catch (Exception x) { return "{\"ok\":false}"; }
        }
    }
}
