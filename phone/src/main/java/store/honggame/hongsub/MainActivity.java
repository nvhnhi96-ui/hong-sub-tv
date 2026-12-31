package store.honggame.hongsub;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.view.View;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.lang.ref.WeakReference;
import java.util.HashMap;
import java.util.Map;

/**
 * Hóng Sub for Android phones: the very same Hóng Sub page as the Windows app and honggame.store/hong-sub
 * (same settings, shared translation store, voices, TV, extra areas, whole-screen translate), shown in a WebView.
 * The phone lends what a browser cannot do here: screen recording (pictures of PS Remote Play), Vietnamese text floating
 * over the game, the phone's voices and the floating "H" button. See Bridge for what the page can ask.
 */
public class MainActivity extends Activity {
    static final String BASE = "https://honggame.store/hong-sub/";
    private static final int REQ_CAPTURE = 7, REQ_NOTIF = 3, REQ_CAM = 9, REQ_FILE = 11;
    private android.webkit.ValueCallback<Uri[]> fileAsk = null;   // 13/12/2026: the page asked for a picture (ảnh đại diện từ máy)
    private PermissionRequest camAsk = null;   // the page asked for the camera; waiting for Android's answer
    private static WeakReference<MainActivity> current = new WeakReference<>(null);

    WebView web;
    private final Handler main = new Handler(Looper.getMainLooper());

    /* 7/12/2026: how the last run ended, for the page's "app bị tắt ngang" note (reports 2277, 2285: nothing said whether
       Android had ended the page for memory, the app had failed, or the person had closed it). Kept for the whole run
       of the app: how many times the page was opened, how many times Android ended the page's own process and why,
       and whether the person closed the app last time. */
    private static final String RUN_ID = Long.toString(System.currentTimeMillis(), 36) + Integer.toString((int) (Math.random() * 1e6), 36);
    private static int pageLoads = 0, pageGone = 0;
    private static String pageGoneWhy = "";
    private static long closedAt = -1;   // when the person closed the app last time (0: not)
    private static boolean afterGone = false;   // this opening of the page follows Android ending the page's process
    private boolean wantCapture = false;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        current = new WeakReference<>(this);
        if (closedAt < 0) {
            android.content.SharedPreferences sp = getSharedPreferences("run", MODE_PRIVATE);
            closedAt = sp.getLong("closedAt", 0);
            sp.edit().remove("closedAt").apply();
        }
        pageLoads++;
        getWindow().setStatusBarColor(Color.rgb(16, 18, 22));
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        Voice.init(this);
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(16, 18, 22));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);       // the Google voice plays without a tap
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);   // the TV on the home network is plain http
        s.setTextZoom(100);
        if (Build.VERSION.SDK_INT >= 26) web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);   // keeps working behind PS Remote Play
        web.addJavascriptInterface(new Bridge(), "HSPhone");
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onConsoleMessage(ConsoleMessage m) { return true; }
            /* the camera ("Camera chĩa vào TV") and the microphone ("Dịch lời nhân vật nói" listening to the TV):
               the page asks, Android asks the person once */
            @Override public void onPermissionRequest(PermissionRequest r) {
                main.post(() -> {
                    java.util.ArrayList<String> want = new java.util.ArrayList<>(), perms = new java.util.ArrayList<>();
                    for (String s : r.getResources()) {
                        if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(s)) { want.add(s); if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) perms.add(Manifest.permission.CAMERA); }
                        if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(s)) { want.add(s); if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) perms.add(Manifest.permission.RECORD_AUDIO); }
                    }
                    if (want.isEmpty()) { r.deny(); return; }
                    if (perms.isEmpty()) { r.grant(want.toArray(new String[0])); return; }
                    camAsk = r;
                    requestPermissions(perms.toArray(new String[0]), REQ_CAM);
                });
            }
            /* 13/12/2026: "Tải ảnh từ máy" on Hồ sơ game thủ opens the phone's own picture picker (no storage permission needed) */
            @Override public boolean onShowFileChooser(WebView v, android.webkit.ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileAsk != null) fileAsk.onReceiveValue(null);
                fileAsk = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*");
                try { startActivityForResult(Intent.createChooser(i, "Chọn ảnh"), REQ_FILE); }
                catch (Exception e) { fileAsk = null; cb.onReceiveValue(null); return false; }
                return true;
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                String u = r.getUrl().toString();
                if (u.startsWith("https://honggame.store/__hsphone/frame")) return frame(r.getUrl());
                return null;
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (u.toString().startsWith(BASE) && u.getFragment() != null) return false;   // a link inside the page
                openUrl(u.toString());
                return true;
            }
            /* the page's own process ended (Android took its memory back, or it crashed). Left alone, Android stops the
               whole app at this point. Now: counted with the reason, the dead page is taken away and Hóng Sub opens a
               new one by itself. */
            @android.annotation.TargetApi(26)
            @Override public boolean onRenderProcessGone(WebView v, android.webkit.RenderProcessGoneDetail d) {
                pageGone++; afterGone = true;
                pageGoneWhy = d != null && d.didCrash() ? "crash" : "killed";
                main.post(() -> {
                    try {
                        if (web != null) {
                            android.view.ViewParent p = web.getParent();
                            if (p instanceof android.view.ViewGroup) ((android.view.ViewGroup) p).removeView(web);
                            web.destroy();
                        }
                    } catch (Exception ignored) { }
                    web = null;
                    recreate();
                });
                return true;
            }
        });
        web.setDownloadListener((url, ua, cd, mime, len) -> openUrl(url));
        /* Android 15+ draws apps under the status and navigation bars: keep the page clear of them */
        android.widget.FrameLayout root = new android.widget.FrameLayout(this);
        root.setBackgroundColor(Color.rgb(16, 18, 22));
        root.addView(web, new android.widget.FrameLayout.LayoutParams(-1, -1));
        root.setOnApplyWindowInsetsListener((v, ins) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets i = ins.getInsets(android.view.WindowInsets.Type.systemBars() | android.view.WindowInsets.Type.displayCutout() | android.view.WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
            } else v.setPadding(ins.getSystemWindowInsetLeft(), ins.getSystemWindowInsetTop(), ins.getSystemWindowInsetRight(), ins.getSystemWindowInsetBottom());
            return ins;
        });
        setContentView(root);
        Billing.init(this);
        /* back: go back in the page, else leave Hóng Sub running behind the game */
        if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::goBack);
        String html = readAsset("app.html");
        web.loadDataWithBaseURL(BASE, html, "text/html", "utf-8", null);
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTIF);
        /* a newer Hóng Sub: download and hand it to Android's installer (honggame.store copy), each step told to the
           page; a little later, so the page is there to hear it */
        main.postDelayed(() -> Updater.check(this, true, 10 * 60 * 1000L, UPD), 5000);
    }
    static final Updater.Listener UPD = (t, busy) -> {
        try { event("upd", new org.json.JSONObject().put("t", t).put("busy", busy).toString()); } catch (Exception ignored) { }
    };

    private String readAsset(String name) {
        try (InputStream in = getAssets().open(name)) {
            java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream();
            byte[] buf = new byte[65536]; int n;
            while ((n = in.read(buf)) > 0) o.write(buf, 0, n);
            return o.toString("UTF-8");
        } catch (Exception e) { return "<p>Không mở được Hóng Sub.</p>"; }
    }

    /** the newest picture of the screen for the page, or "nothing new" (204) */
    private WebResourceResponse frame(Uri u) {
        int after = 0;
        try { after = Integer.parseInt(u.getQueryParameter("after")); } catch (Exception ignored) { }
        CaptureService.Frame f = CaptureService.frame(after);
        Map<String, String> h = new HashMap<>();
        h.put("Cache-Control", "no-store");
        if (f == null) return new WebResourceResponse("text/plain", "utf-8", 204, "No Content", h, new ByteArrayInputStream(new byte[0]));
        h.put("X-Seq", String.valueOf(f.seq));
        h.put("Access-Control-Expose-Headers", "X-Seq");
        return new WebResourceResponse("image/jpeg", null, 200, "OK", h, new ByteArrayInputStream(f.jpeg));
    }

    void openUrl(String url) {
        try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (Exception ignored) { }
    }

    /** to the page: an event (capture started, a command from the floating button, a region drawn over the game) */
    static void event(String type, String json) {
        MainActivity a = current.get();
        if (a == null || a.web == null) return;
        String js = "window.hsPhoneEvt&&window.hsPhoneEvt(" + org.json.JSONObject.quote(type) + "," + org.json.JSONObject.quote(json == null ? "{}" : json) + ")";
        a.main.post(() -> { try { a.web.evaluateJavascript(js, null); } catch (Exception ignored) { } });
    }

    static void bringToFront(android.content.Context c) {
        Intent i = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
        try { c.startActivity(i); } catch (Exception ignored) { }
    }

    // ------------------------------------------------------------ screen recording

    void askCapture() {
        if (CaptureService.running) { CaptureService.announce(); return; }
        if (Build.VERSION.SDK_INT >= 23 && !Settings.canDrawOverlays(this)) {
            wantCapture = true;
            Toast.makeText(this, "Bật \"Hiển thị trên ứng dụng khác\" cho Hóng Sub rồi quay lại.", Toast.LENGTH_LONG).show();
            try { startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName()))); }
            catch (Exception e) { startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION)); }
            return;
        }
        MediaProjectionManager mpm = (MediaProjectionManager) getSystemService(MEDIA_PROJECTION_SERVICE);
        startActivityForResult(mpm.createScreenCaptureIntent(), REQ_CAPTURE);
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req == REQ_FILE) {
            android.webkit.ValueCallback<Uri[]> cb = fileAsk; fileAsk = null;
            if (cb != null) cb.onReceiveValue(res == RESULT_OK && data != null && data.getData() != null ? new Uri[]{ data.getData() } : null);
            return;
        }
        if (req != REQ_CAPTURE) return;
        if (res != RESULT_OK || data == null) { event("denied", "{}"); return; }
        Intent s = new Intent(this, CaptureService.class).putExtra(CaptureService.EXTRA_CODE, res).putExtra(CaptureService.EXTRA_DATA, data);
        if (Build.VERSION.SDK_INT >= 26) startForegroundService(s); else startService(s);
    }

    private android.net.wifi.WifiManager.WifiLock netLock;
    private void setNetLock(boolean on) {
        try {
            if (on) {
                if (netLock == null) {
                    android.net.wifi.WifiManager wm = (android.net.wifi.WifiManager) getApplicationContext().getSystemService(WIFI_SERVICE);
                    @SuppressWarnings("deprecation") int mode = Build.VERSION.SDK_INT >= 29 ? android.net.wifi.WifiManager.WIFI_MODE_FULL_LOW_LATENCY : android.net.wifi.WifiManager.WIFI_MODE_FULL_HIGH_PERF;
                    netLock = wm.createWifiLock(mode, "HongSub:ps");
                    netLock.setReferenceCounted(false);
                }
                if (!netLock.isHeld()) netLock.acquire();
            } else if (netLock != null && netLock.isHeld()) netLock.release();
        } catch (Exception ignored) { }
    }
    private android.os.PowerManager.WakeLock prox;
    private void setDark(boolean on) {
        try {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.screenBrightness = on ? 0.01f : WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE;
            getWindow().setAttributes(lp);
            if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        } catch (Exception ignored) { }
        try {
            android.os.PowerManager pm = (android.os.PowerManager) getSystemService(POWER_SERVICE);
            if (on) {
                if (prox == null && pm.isWakeLockLevelSupported(android.os.PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK)) {
                    prox = pm.newWakeLock(android.os.PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK, "HongSub:up");
                    prox.setReferenceCounted(false);
                }
                if (prox != null && !prox.isHeld()) prox.acquire(6 * 60 * 60 * 1000L);
            } else if (prox != null && prox.isHeld()) prox.release();
        } catch (Exception ignored) { }
    }

    @Override
    protected void onResume() {
        super.onResume();
        CaptureService.front(true);
        if (wantCapture && (Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(this))) { wantCapture = false; main.postDelayed(this::askCapture, 300); }
    }

    @Override
    protected void onPause() {
        super.onPause();
        CaptureService.front(false);   // note: the page keeps running (no web.onPause), it translates while PS Remote Play is in front
    }

    @Override
    protected void onStop() {
        super.onStop();
        /* the app went behind (Home, power key): the dark screen ends, the page is told */
        if (prox != null && prox.isHeld()) { setDark(false); try { web.evaluateJavascript("window.hsDarkOff&&window.hsDarkOff()", null); } catch (Exception ignored) { } }
    }

    @Override
    public void onRequestPermissionsResult(int req, String[] perms, int[] res) {
        super.onRequestPermissionsResult(req, perms, res);
        if (req == REQ_CAM && camAsk != null) {
            /* grant what Android allowed: the camera, the microphone, or both */
            java.util.ArrayList<String> ok = new java.util.ArrayList<>();
            for (String s : camAsk.getResources()) {
                String need = PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(s) ? Manifest.permission.CAMERA : PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(s) ? Manifest.permission.RECORD_AUDIO : null;
                if (need != null && checkSelfPermission(need) == PackageManager.PERMISSION_GRANTED) ok.add(s);
            }
            if (ok.isEmpty()) camAsk.deny(); else camAsk.grant(ok.toArray(new String[0]));
            camAsk = null;
        }
    }

    /** once: let Hóng Sub run with the screen off (Android's battery saver would cut its network after a while) */
    private void askBattery() {
        if (Build.VERSION.SDK_INT < 23) return;
        try {
            android.os.PowerManager pm = (android.os.PowerManager) getSystemService(POWER_SERVICE);
            if (pm.isIgnoringBatteryOptimizations(getPackageName())) return;
            android.content.SharedPreferences sp = getSharedPreferences("hs", MODE_PRIVATE);
            if (sp.getBoolean("askedBattery", false)) return;
            sp.edit().putBoolean("askedBattery", true).apply();
            Toast.makeText(this, "Cho phép Hóng Sub chạy khi tắt màn hình: bấm Cho phép.", Toast.LENGTH_LONG).show();
            /* the Google Play build does not ask directly (Play limits that permission): it opens the battery list instead */
            if (checkSelfPermission("android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS") == android.content.pm.PackageManager.PERMISSION_GRANTED)
                startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName())));
            else {
                Toast.makeText(this, "Chọn Hóng Sub trong danh sách, chọn Không tối ưu hóa (Không giới hạn).", Toast.LENGTH_LONG).show();
                startActivity(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS));
            }
        } catch (Exception ignored) { }
    }

    /* full screen for the game picture: the status and navigation bars hidden (they come back with a swipe), the phone
       may turn sideways; the Back key leaves full screen first */
    private boolean fullOn = false;
    @SuppressWarnings("deprecation")
    private void setFull(boolean on) { setFull(on, on); }
    @SuppressWarnings("deprecation")
    private void setFull(boolean on, boolean turn) {
        fullOn = on;
        View d = getWindow().getDecorView();
        d.setSystemUiVisibility(on ? (View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE) : View.SYSTEM_UI_FLAG_VISIBLE);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = on ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_DEFAULT;
            getWindow().setAttributes(lp);
        }
        setRequestedOrientation(on && turn ? android.content.pm.ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE : android.content.pm.ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
    }

    private void goBack() {
        if (fullOn && web != null) { web.evaluateJavascript("window.hsFullOff&&window.hsFullOff()", null); setFull(false); return; }
        if (web == null) { moveTaskToBack(true); return; }
        /* the page closes what is open, or goes one page back (phone/ui/app.js, hsBack); nothing left to close: the app goes
           behind the game and keeps running */
        web.evaluateJavascript("(function(){ try{ return window.hsBack?hsBack():false; }catch(e){ return false; } })()", v -> {
            if ("true".equals(v)) return;
            if (web != null && web.canGoBack()) { web.goBack(); return; }
            moveTaskToBack(true);
        });
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() { goBack(); }

    /* Android says the phone is short of memory while Hóng Sub is in front: the page writes it in its diary and lets
       go of what it can make again */
    @Override
    public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (level == TRIM_MEMORY_RUNNING_LOW || level == TRIM_MEMORY_RUNNING_CRITICAL || level == TRIM_MEMORY_COMPLETE)
            event("mem", "{\"level\":" + level + ",\"mem\":" + freeMb() + "}");
    }
    private long freeMb() {
        try {
            android.app.ActivityManager.MemoryInfo mi = new android.app.ActivityManager.MemoryInfo();
            ((android.app.ActivityManager) getSystemService(ACTIVITY_SERVICE)).getMemoryInfo(mi);
            return mi.availMem / 1048576L;
        } catch (Exception e) { return 0; }
    }

    @Override
    protected void onDestroy() {
        /* the person closed Hóng Sub (swiped it away): noted for the next start */
        if (isFinishing()) { closedAt = System.currentTimeMillis(); try { getSharedPreferences("run", MODE_PRIVATE).edit().putLong("closedAt", closedAt).commit(); } catch (Exception ignored) { } }
        if (current.get() == this) current = new WeakReference<>(null);
        AwakeService.set(this, false);
        if (web != null) { web.destroy(); web = null; }
        super.onDestroy();
    }

    /** What the Hóng Sub page may ask of the phone. Called on a background thread of the WebView. */
    final class Bridge {
        @JavascriptInterface public void ready(String json) { }
        @JavascriptInterface public void startCapture() { main.post(MainActivity.this::askCapture); }
        @JavascriptInterface public void stopCapture() { main.post(() -> startService(new Intent(MainActivity.this, CaptureService.class).setAction(CaptureService.ACTION_STOP))); }
        @JavascriptInterface public String voices() { return Voice.list(); }
        @JavascriptInterface public void speak(String text, String voice, double rate, double pitch, boolean queue) { Voice.speak(text, voice, (float) rate, (float) pitch, queue); }
        /* G2: the line as a sound file for the TV (answer: phone event "clip") */
        @JavascriptInterface public void voiceClip(String id, String text, String voice, double pitch) { Voice.clip(id, text, voice, (float) pitch); }
        @JavascriptInterface public void stopSpeak() { Voice.stop(); }
        @JavascriptInterface public void sub(String json) { CaptureService.post("sub", json); }
        @JavascriptInterface public void place(String json) { CaptureService.post("place", json); }
        @JavascriptInterface public void zones(String json) { CaptureService.post("zones", json); }
        @JavascriptInterface public void full(String json) { CaptureService.post("full", json); }
        @JavascriptInterface public void screenFull(boolean on, boolean turn) { main.post(() -> setFull(on, turn)); }
        @JavascriptInterface public void state(String json) { CaptureService.post("state", json); }
        @JavascriptInterface public void openUrl(String url) { main.post(() -> MainActivity.this.openUrl(url)); }
        @JavascriptInterface public String version() { return Updater.current(MainActivity.this); }
        /* how the last run ended, see RUN_ID above */
        @JavascriptInterface public String endInfo() {
            try {
                boolean again = afterGone; afterGone = false;
                return new org.json.JSONObject().put("run", RUN_ID).put("loads", pageLoads).put("again", again).put("gone", pageGone).put("why", again ? pageGoneWhy : "")
                        .put("closed", closedAt > 0 ? (System.currentTimeMillis() - closedAt) / 1000 : -1).put("mem", freeMb()).toString();
            } catch (Exception e) { return "{}"; }
        }
        /* "site" (downloaded from honggame.store) or "play" (Google Play) */
        @JavascriptInterface public String store() { return Updater.STORE; }
        /* Google Play payment (Play copy only): "1" when this copy sells Gói phần mềm and VIP through Google Play;
           answers come back as hsPhoneEvt("gplay", {t:buy|cancel|pending|err, id, token, order, msg}) */
        @JavascriptInterface public String gplay() { return Billing.ON ? "1" : ""; }
        @JavascriptInterface public void gbuy(String id, String dev) { Billing.buy(id, dev); }
        @JavascriptInterface public void gpending() { Billing.pending(); }
        @JavascriptInterface public void gconsume(String token) { Billing.consume(token); }
        /* the update check's last step ({"t":..,"busy":..} or "") */
        @JavascriptInterface public String updState() { return Updater.state(); }
        /* "Dịch khi tắt màn hình": on while translating, off when it stops */
        /* "Tắt màn hình, vẫn dịch" (12/2026, as on the iPhone): the screen black and at its lowest, Hóng Sub stays in front
           (so nothing of it is slowed or stopped), the screen fully off when the phone lies face down */
        @JavascriptInterface public void dark(boolean on) { main.post(() -> setDark(on)); }
        /* while the PS picture plays (12/2026): Wi-Fi kept awake and in low-latency mode. Without it Android's Wi-Fi power
           saving held packets back in bursts, the picture froze ("hình đứng, gói hình gần nhất 2-8 giây trước") and the
           app reconnected over and over, mostly on tablets */
        @JavascriptInterface public void netLock(boolean on) { main.post(() -> setNetLock(on)); }
        @JavascriptInterface public void awake(boolean on) { AwakeService.set(MainActivity.this, on); if (on) main.post(MainActivity.this::askBattery); }
        /* PS5 / PS4 inside Hóng Sub: where the Remote Play core listens, and the Sony sign-in */
        @JavascriptInterface public String rp() { return Hsrp.info(); }
        @JavascriptInterface public void nat(String cmd, String id) { main.post(() -> nativeCall(cmd, id)); }
    }

    private void nativeCall(String cmd, String id) {
        if ("psnLogin".equals(cmd)) PsnLogin.show(this, json -> reply(id, json));
        else if ("psnForget".equals(cmd)) PsnLogin.forget(() -> reply(id, "{\"ok\":true}"));
        else if ("psnCancel".equals(cmd)) { PsnLogin.cancel(); reply(id, "{\"ok\":true}"); }
        else if ("psnBrowser".equals(cmd)) { PsnLogin.browser(this); reply(id, "{\"ok\":true}"); }
        else if (cmd != null && cmd.startsWith("psnRefresh:")) { final String t = cmd.substring(11); new Thread(() -> reply(id, PsnLogin.refresh(t)), "psn").start(); }
        else if (cmd != null && cmd.startsWith("psnCode:")) { final String u = cmd.substring(8); new Thread(() -> reply(id, PsnLogin.fromUrl(u)), "psn").start(); }
        else if (cmd != null && cmd.startsWith("samsungLogin:")) SamsungTv.login(this, cmd.substring(13), json -> reply(id, json));
        else if ("samsungClose".equals(cmd)) { SamsungTv.close(); reply(id, "{\"ok\":true}"); }
        else if ("update".equals(cmd)) { Updater.check(this, true, 0, UPD); reply(id, "{\"ok\":true,\"store\":\"" + Updater.STORE + "\"}"); }   /* "Kiểm tra cập nhật" */
        else if (cmd != null && cmd.startsWith("http:")) {   /* TV Samsung: Samsung's certificate service */
            new Thread(() -> {
                String r;
                try { r = SamsungTv.http(new org.json.JSONObject(cmd.substring(5))); }
                catch (Throwable e) { r = "{\"ok\":false,\"err\":" + org.json.JSONObject.quote(String.valueOf(e.getMessage())) + "}"; }
                reply(id, r);
            }, "http").start();
        }
        else if (cmd != null && cmd.startsWith("tvkey:")) {   /* 20/12/2026: press RED on a TV LG / Samsung so it lets the TV app's sound play (TvKey) */
            final String a = cmd.substring(6);
            new Thread(() -> {
                String r;
                try { r = TvKey.handle(new org.json.JSONObject(a)); }
                catch (Throwable e) { r = "{\"ok\":false,\"err\":" + org.json.JSONObject.quote(String.valueOf(e.getMessage())) + "}"; }
                reply(id, r);
            }, "tvkey").start();
        }
        else if (cmd != null && cmd.startsWith("lg:")) {   /* TV LG: install / open / update the TV app over the home network */
            final android.content.Context ctx = getApplicationContext();
            new Thread(() -> {
                String r;
                try { r = LgTv.handle(ctx, new org.json.JSONObject(cmd.substring(3)), t -> event("lg", "{\"t\":" + org.json.JSONObject.quote(t) + "}")); }
                catch (Throwable e) { r = "{\"ok\":false,\"err\":" + org.json.JSONObject.quote(String.valueOf(e.getMessage())) + "}"; }
                reply(id, r);
            }, "lgtv").start();
        }
        else reply(id, "{\"ok\":false,\"err\":\"unknown\"}");
    }

    private void reply(String id, String json) {
        if (web == null) return;
        String js = "window.hsNat&&window.hsNat(" + org.json.JSONObject.quote(id) + "," + org.json.JSONObject.quote(json) + ")";
        main.post(() -> { try { if (web != null) web.evaluateJavascript(js, null); } catch (Exception ignored) { } });
    }
}
