package store.honggame.hongsub;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.Dialog;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import android.view.Gravity;
import android.view.ViewGroup;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.math.BigInteger;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.security.SecureRandom;

/**
 * Sign in to PlayStation Network on Sony's own page, only to read the account id that pairing with the PS5 needs
 * (the same sign-in as PS Remote Play and chiaki-ng). Hóng Sub never sees the password: Sony's page takes it,
 * then sends the browser to .../remoteplay/redirect?code=..., and that code is exchanged for the account id.
 */
final class PsnLogin {
    interface Done { void done(String json); }

    private static final String CLIENT_ID = "ba495a24-818c-472b-b12d-ff231c1b5745";
    private static final String CLIENT_SECRET = "mvaiZkRsAsI1IBkY";
    private static final String SCOPE = "psn:clientapp referenceDataService:countryConfig.read pushNotification:webSocket.desktop.connect sessionManager:remotePlaySession.system.update";
    private static final String REDIRECT = "https://remoteplay.dl.playstation.net/remoteplay/redirect";
    private static final String TOKEN_URL = "https://auth.api.sonyentertainmentnetwork.com/2.0/oauth/token";

    private static Dialog dlg;
    private static Done pending;
    private static final Handler main = new Handler(Looper.getMainLooper());
    private static WebView web;
    private static int retries;
    private static long calmUntil;
    private static Runnable probe;

    private static String loginUrl() {
        byte[] r = new byte[16];
        new SecureRandom().nextBytes(r);
        StringBuilder duid = new StringBuilder("0000000700410080");
        for (byte b : r) duid.append(String.format("%02x", b & 255));
        try {
            return "https://auth.api.sonyentertainmentnetwork.com/2.0/oauth/authorize?service_entity=urn:service-entity:psn&response_type=code&client_id=" + CLIENT_ID
                    + "&redirect_uri=" + REDIRECT + "&scope=" + URLEncoder.encode(SCOPE, "UTF-8").replace("+", "%20")
                    + "&request_locale=en_US&ui=pr&service_logo=ps&layout_type=popup&smcid=remoteplay&prompt=always&PlatformPrivacyWs1=minimal&duid=" + duid + "&";
        } catch (Exception e) { return ""; }
    }

    private static void finish(String json) {
        Done d = pending; pending = null;
        Dialog x = dlg; dlg = null;
        if (probe != null) { main.removeCallbacks(probe); probe = null; }
        web = null;
        if (x != null) try { x.dismiss(); } catch (Exception ignored) { }
        if (d != null) d.done(json);
    }

    /* "Đổi tài khoản": Sony's page remembers who signed in (cookies) and went straight back into the OLD account,
       the new one could never be entered (11/2026). Its cookies are removed first. Hóng Sub's own page keeps its
       settings elsewhere (not in cookies), nothing of it is lost. */
    static void forget(Runnable then) {
        try {
            CookieManager cm = CookieManager.getInstance();
            cm.removeAllCookies(ok -> { try { cm.flush(); } catch (Exception ignored) { } main.post(then); });
        } catch (Exception e) { main.post(then); }
    }

    /* Sony's server did not answer (12/2026: "The connection to the server timed out." on Sony's page) or refused:
       the first time Sony's cookies are removed and the page opens again by itself; the second time the window
       closes and the app says what to do */
    private static void trouble(String err) {
        if (pending == null) return;
        if (retries < 1) {
            retries++;
            calmUntil = System.currentTimeMillis() + 8000;
            forget(() -> { if (web != null) web.loadUrl(loginUrl()); });
            return;
        }
        finish("{\"ok\":false,\"err\":\"" + err + "\"}");
    }

    private static void look(WebView v) {
        if (v == null || System.currentTimeMillis() < calmUntil) return;
        v.evaluateJavascript("document.body?document.body.innerText.slice(0,3000):''", txt -> {
            if (txt == null) return;
            if (txt.matches("(?is).*(can.t connect to the server|không thể kết nối với máy chủ).*")) trouble("blocked");
            else if (txt.matches("(?is).*(timed out|hết thời gian chờ|quá thời gian).*")) trouble("slow");
        });
    }

    /* Sony refuses or times out in the app's window on some phones / networks (12/2026): sign in with the phone's
       browser itself, then the address of Sony's last page (.../remoteplay/redirect?code=...) is pasted back */
    static void browser(Activity a) {
        try {
            android.content.Intent i = new android.content.Intent(android.content.Intent.ACTION_VIEW, Uri.parse(loginUrl()));
            i.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
            a.startActivity(i);
        } catch (Exception ignored) { }
    }

    static String fromUrl(String s) {
        try {
            String t = s == null ? "" : s.trim();
            if (!t.contains("remoteplay/redirect")) return "{\"ok\":false,\"err\":\"url\"}";
            String code = Uri.parse(t).getQueryParameter("code");
            if (code == null || code.isEmpty()) return "{\"ok\":false,\"err\":\"url\"}";
            return exchange(code);
        } catch (Exception e) { return "{\"ok\":false,\"err\":\"url\"}"; }
    }

    static void cancel() { main.post(() -> finish("{\"ok\":false,\"err\":\"closed\"}")); }

    @SuppressLint("SetJavaScriptEnabled")
    static void show(Activity a, Done done) {
        if (pending != null) finish("{\"ok\":false,\"err\":\"again\"}");
        pending = done;
        retries = 0; calmUntil = 0;
        Dialog d = new Dialog(a, android.R.style.Theme_DeviceDefault_NoActionBar);
        d.requestWindowFeature(Window.FEATURE_NO_TITLE);
        LinearLayout box = new LinearLayout(a);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setBackgroundColor(Color.rgb(16, 18, 22));
        LinearLayout bar = new LinearLayout(a);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        int pad = (int) (12 * a.getResources().getDisplayMetrics().density);
        bar.setPadding(pad, pad / 2, pad / 2, pad / 2);
        TextView t = new TextView(a);
        t.setText("Đăng nhập PlayStation Network");
        t.setTextColor(Color.WHITE);
        t.setTextSize(16);
        bar.addView(t, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        Button close = new Button(a);
        close.setText("Đóng");
        close.setOnClickListener(v -> finish("{\"ok\":false,\"err\":\"closed\"}"));
        Button again = new Button(a);
        again.setText("Tải lại");
        bar.addView(again);
        bar.addView(close);
        box.addView(bar);
        WebView w = new WebView(a);
        web = w;
        again.setOnClickListener(v -> w.loadUrl(loginUrl()));
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        /* look like Chrome on this phone: Sony's robot check is stricter with app windows */
        s.setUserAgentString(s.getUserAgentString().replace("; wv", "").replaceAll("Version/\\d+\\.\\d+ ", ""));
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(w, true);
        w.setWebViewClient(new WebViewClient() {
            private boolean check(String url) {
                if (url == null || !url.startsWith(REDIRECT)) return false;
                String code = Uri.parse(url).getQueryParameter("code");
                if (code == null || code.isEmpty()) { finish("{\"ok\":false,\"err\":\"" + (url.contains("error") ? "denied" : "code") + "\"}"); return true; }
                new Thread(() -> {
                    String res = exchange(code);
                    main.post(() -> finish(res));
                }).start();
                return true;
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return check(r.getUrl().toString()); }
            @Override public void onPageStarted(WebView v, String url, Bitmap fav) { if (check(url)) v.stopLoading(); }
            @Override public void onPageFinished(WebView v, String url) { look(v); }
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r == null || !r.isForMainFrame() || check(r.getUrl().toString())) return;
                if (System.currentTimeMillis() < calmUntil) return;
                trouble(e != null && e.getErrorCode() == ERROR_TIMEOUT ? "slow" : "net");
            }
        });
        box.addView(w, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));
        d.setContentView(box);
        d.setOnCancelListener(x -> finish("{\"ok\":false,\"err\":\"closed\"}"));
        d.setOnDismissListener(x -> { try { w.destroy(); } catch (Exception ignored) { } });
        dlg = d;
        d.show();
        if (d.getWindow() != null) d.getWindow().setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        w.loadUrl(loginUrl());
        /* Sony's page shows its errors later, by itself (no new page): look at it every 1.5 s */
        probe = new Runnable() { @Override public void run() { if (web == null) return; look(web); main.postDelayed(this, 1500); } };
        main.postDelayed(probe, 1500);
    }

    private static String http(String url, String method, String body) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setRequestMethod(method);
        c.setConnectTimeout(15000);
        c.setReadTimeout(15000);
        c.setRequestProperty("Authorization", "Basic " + Base64.encodeToString((CLIENT_ID + ":" + CLIENT_SECRET).getBytes("UTF-8"), Base64.NO_WRAP));
        if (body != null) {
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/x-www-form-urlencoded");
            try (OutputStream o = c.getOutputStream()) { o.write(body.getBytes("UTF-8")); }
        }
        int code = c.getResponseCode();
        InputStream in = code < 400 ? c.getInputStream() : c.getErrorStream();
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        if (in != null) { byte[] b = new byte[8192]; int n; while ((n = in.read(b)) > 0) o.write(b, 0, n); in.close(); }
        String txt = o.toString("UTF-8");
        if (code >= 400) {
            String err = "HTTP " + code;
            try { JSONObject j = new JSONObject(txt); err = j.optString("error_description", j.optString("error", err)); } catch (Exception ignored) { }
            throw new Exception(err);
        }
        return txt;
    }

    /** the code from Sony's page -> the account id (8 bytes, little endian, base64) that pairing needs */
    private static String exchange(String code) {
        try {
            String body = "grant_type=authorization_code&code=" + URLEncoder.encode(code, "UTF-8") + "&scope=" + URLEncoder.encode(SCOPE, "UTF-8")
                    + "&redirect_uri=" + URLEncoder.encode(REDIRECT, "UTF-8") + "&";
            JSONObject tok = new JSONObject(http(TOKEN_URL, "POST", body));
            String at = tok.optString("access_token", "");
            if (at.isEmpty()) return "{\"ok\":false,\"err\":\"token\"}";
            JSONObject me = new JSONObject(http(TOKEN_URL + "/" + at, "GET", null));
            String uid = me.optString("user_id", "");
            if (uid.isEmpty()) return "{\"ok\":false,\"err\":\"account\"}";
            long v = new BigInteger(uid).longValue();
            byte[] le = new byte[8];
            for (int i = 0; i < 8; i++) le[i] = (byte) (v >>> (8 * i));
            JSONObject r = new JSONObject();
            r.put("ok", true);
            r.put("account", Base64.encodeToString(le, Base64.NO_WRAP));
            r.put("onlineId", me.optString("online_id", ""));
            /* kept by the page (12/2026) for playing away from home: PSN connects the two networks with a fresh token */
            r.put("token", at);
            r.put("refresh", tok.optString("refresh_token", ""));
            r.put("exp", System.currentTimeMillis() + 1000L * tok.optLong("expires_in", 3600));
            return r.toString();
        } catch (Exception e) {
            JSONObject r = new JSONObject();
            try { r.put("ok", false); r.put("err", String.valueOf(e.getMessage())); } catch (Exception ignored) { }
            return r.toString();
        }
    }

    /** a fresh sign-in token from the saved refresh token (playing away from home) */
    static String refresh(String refreshToken) {
        try {
            String body = "grant_type=refresh_token&refresh_token=" + URLEncoder.encode(refreshToken, "UTF-8") + "&scope=" + URLEncoder.encode(SCOPE, "UTF-8")
                    + "&redirect_uri=" + URLEncoder.encode(REDIRECT, "UTF-8") + "&";
            JSONObject tok = new JSONObject(http(TOKEN_URL, "POST", body));
            String at = tok.optString("access_token", "");
            JSONObject r = new JSONObject();
            r.put("ok", !at.isEmpty());
            r.put("token", at);
            r.put("refresh", tok.optString("refresh_token", refreshToken));
            r.put("exp", System.currentTimeMillis() + 1000L * tok.optLong("expires_in", 3600));
            return r.toString();
        } catch (Exception e) {
            JSONObject r = new JSONObject();
            try { r.put("ok", false); r.put("err", String.valueOf(e.getMessage())); } catch (Exception ignored) { }
            return r.toString();
        }
    }

    private PsnLogin() { }
}
