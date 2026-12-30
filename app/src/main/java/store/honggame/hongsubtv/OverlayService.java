package store.honggame.hongsubtv;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.Settings;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import java.util.concurrent.atomic.AtomicInteger;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.PlaybackParams;
import android.util.Base64;
import java.io.File;
import java.io.FileOutputStream;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.util.DisplayMetrics;
import java.util.HashMap;
import java.util.ArrayDeque;
import org.json.JSONArray;
import android.widget.TextView;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/**
 * Foreground service that draws a subtitle bar over whatever is on screen (game on HDMI input)
 * and polls the Hong Game Store relay for the newest translated line for this TV's code.
 */
public class OverlayService extends Service {
    static final String ACTION_REFRESH = "refresh";
    static final String ACTION_STOP = "stop";
    private static final String CHANNEL = "hongsub";
    private static final long POLL_MS = 450;

    private final Handler main = new Handler(Looper.getMainLooper());
    private WindowManager wm;
    private LinearLayout box;
    private Erase erase;   // "Xóa chữ gốc": the patches over the English letters
    private TextView viView;
    private TextView enView;
    private TextView oldView;   // the lines said just before the newest one, above it, darker, until they could be read (26/12/2026)
    private WindowManager.LayoutParams olp;
    private volatile int oldRows = 0;   // how many of the message's first rows are such lines
    private WindowManager.LayoutParams lp;
    /* translations of the extra areas (quests, items...), drawn at the same place as on the computer */
    private FrameLayout zoneLayer;
    private final HashMap<String, TextView> zoneViews = new HashMap<>();
    private final HashMap<String, Runnable> zoneOff = new HashMap<>();
    /* a line that arrives two ways is shown once */
    private GameSound sound;
    private final ArrayDeque<String> mids = new ArrayDeque<>();
    private final ArrayDeque<String> midsImg = new ArrayDeque<>();
    private Prefs prefs;
    private volatile boolean polling;
    private Thread poller;
    private volatile TextToSpeech tts;
    private volatile boolean ttsReady;
    /* lines waiting to be read: a new line waits for the one being read, unless two are already waiting */
    private final AtomicInteger ttsPending = new AtomicInteger();

    /* lines read by the voice chosen on the computer: the computer makes the sound and sends it, the TV plays it */
    private final ArrayDeque<Object[]> clips = new ArrayDeque<>();   // {File, Float rate}
    private MediaPlayer clipPlayer = null;
    private int clipSeq = 0;

    /* how loud the voice is, set on the computer (1 = the TV's normal level). Above 1 the voice is amplified:
       the TV's voice and the computer's clips share one audio session with a LoudnessEnhancer on it. */
    private float vol = 1.5f;
    private int voiceSession = 0;
    private android.media.audiofx.LoudnessEnhancer louder = null;
    private int session() {
        if (voiceSession == 0) {
            try { voiceSession = ((android.media.AudioManager) getSystemService(AUDIO_SERVICE)).generateAudioSessionId(); } catch (Exception e) { voiceSession = 0; }
            if (voiceSession > 0) { try { louder = new android.media.audiofx.LoudnessEnhancer(voiceSession); } catch (Exception e) { louder = null; } setVol(vol); }
        }
        return voiceSession;
    }
    private void setVol(float v) {
        vol = v;
        if (louder != null) {
            try { int mb = v > 1f ? (int) (2000 * Math.log10(v)) : 0; louder.setTargetGain(mb); louder.setEnabled(mb > 0); } catch (Exception ignored) { }
        }
    }
    private android.os.Bundle ttsParams() {
        android.os.Bundle b = new android.os.Bundle();
        b.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, Math.min(1f, vol));
        int s = session(); if (s > 0) b.putInt(TextToSpeech.Engine.KEY_PARAM_SESSION_ID, s);
        return b;
    }

    private long sayAt = -600000;
    private void clipAdd(String b64, String mime, float rate) {
        try { clipAdd(Base64.decode(b64, Base64.DEFAULT), mime, rate); } catch (Exception ignored) { }
    }
    private void clipAdd(byte[] data, String mime, float rate) {
        try {
            if (data.length < 200) return;
            File f = new File(getCacheDir(), "clip" + (++clipSeq % 64) + (mime != null && mime.contains("mpeg") ? ".mp3" : ".wav"));
            try (FileOutputStream o = new FileOutputStream(f)) { o.write(data); }
            safePost(() -> {
                /* every line is read in full, in order, at the speed the computer set: a new line waits for the one being
                   read; nothing is sped up to catch up and nothing is left out (25/11/2026) */
                if (clips.size() >= 60) clips.pollFirst();   // the clip files are reused after 64
                clips.add(new Object[]{f, Math.min(3f, rate), System.currentTimeMillis()});
                if (clipPlayer == null) clipNext();
            });
        } catch (Exception ignored) { }
    }

    private void clipNext() {
        Object[] it = clips.pollFirst();
        if (it == null) return;
        try {
            MediaPlayer mp = new MediaPlayer();
            mp.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
            int s = session(); if (s > 0) mp.setAudioSessionId(s);
            mp.setVolume(Math.min(1f, vol), Math.min(1f, vol));
            mp.setDataSource(((File) it[0]).getAbsolutePath());
            mp.setOnCompletionListener(x -> { x.release(); if (clipPlayer == x) clipPlayer = null; clipNext(); });
            mp.setOnErrorListener((x, a, b) -> { x.release(); if (clipPlayer == x) clipPlayer = null; clipNext(); return true; });
            mp.prepare();
            /* catching up (25/11/2026): over 5 s late, a little faster until caught up; every line read in full */
            float r = Math.min(3f, (Float) it[1] * boost(System.currentTimeMillis() - (Long) it[2]));
            if (Math.abs(r - 1f) > 0.01f) { try { mp.setPlaybackParams(new PlaybackParams().setSpeed(r)); } catch (Exception ignored) { } }
            clipPlayer = mp;
            mp.start();
        } catch (Exception e) { clipPlayer = null; safePost(this::clipNext); }
    }

    /* 28/12/2026: a TV with no Vietnamese voice of its own was silent and said nothing. It now plays, one after the other, the
       voice already made for the line (vku: the shared voice store, e.g. GTA VI), else the Google voice through the shop's
       server, the way the LG / Samsung TVs have always read. */
    private java.util.concurrent.ExecutorService webVoice;
    private volatile int webGen = 0;   // stopped: what is still on its way is not played
    private void webRead(String t, JSONArray vku) {
        if (webVoice == null) webVoice = java.util.concurrent.Executors.newSingleThreadExecutor();
        final int gen = webGen; final float rate = Math.max(0.8f, Math.min(2.5f, ttsBase / 1.2f));
        final long asked = android.os.SystemClock.elapsedRealtime();
        webVoice.execute(() -> {
            if (gen != webGen || android.os.SystemClock.elapsedRealtime() - asked > 15000) return;   // a slow network: lines of a scene that has gone by are left out
            for (int i = 0; vku != null && i < vku.length() && i < 2; i++) {
                byte[] d = webGet(vku.optString(i, "")); if (d != null) { if (gen == webGen) clipAdd(d, "audio/mpeg", rate); return; }
            }
            String s = t.replaceAll("\\s+", " ").trim();
            while (!s.isEmpty() && gen == webGen) {   // at most ~190 letters a request
                int cut = s.length(); if (cut > 190) { cut = s.lastIndexOf(' ', 190); if (cut < 60) cut = 190; }
                String part = s.substring(0, cut).trim(); s = s.substring(cut).trim();
                try { byte[] d = webGet("https://" + NrRelay.HOST + "/tts?q=" + java.net.URLEncoder.encode(part, "UTF-8")); if (d != null && gen == webGen) clipAdd(d, "audio/mpeg", rate); } catch (Exception ignored) { }
            }
        });
    }
    private static byte[] webGet(String u) {
        if (!u.startsWith("https://")) return null;
        java.net.HttpURLConnection c = null;
        try {
            c = (java.net.HttpURLConnection) new java.net.URL(u).openConnection(); c.setConnectTimeout(5000); c.setReadTimeout(7000);
            if (c.getResponseCode() != 200) return null;
            try (java.io.InputStream in = c.getInputStream(); java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream()) {
                byte[] b = new byte[16384]; int n; while ((n = in.read(b)) > 0) { o.write(b, 0, n); if (o.size() > 2000000) return null; }
                return o.size() < 200 ? null : o.toByteArray();
            }
        } catch (Exception e) { return null; } finally { if (c != null) c.disconnect(); }
    }

    private void clipStop() {
        webGen++;
        safePost(() -> {
            clips.clear();
            if (clipPlayer != null) { try { clipPlayer.stop(); } catch (Exception ignored) { } try { clipPlayer.release(); } catch (Exception ignored) { } clipPlayer = null; }
        });
    }
    private int ttsSeq;
    private JSONArray lineVku = null;   // where this line's ready-made voice is (sent with the line)
    private void ttsDone() { if (ttsPending.decrementAndGet() < 0) ttsPending.set(0); }
    /* 26/12/2026: the TV's voice is opened only when this TV is to read aloud (it was opened at every start, some 20-40 MB of
       the voice's own app with it, though most read on the computer): at the first message that says so, before any line of it.
       A line that comes while the voice is still opening waits for it, none is lost. Ten minutes without reading: let go of. */
    private final ArrayDeque<Object[]> ttsWait = new ArrayDeque<>();   // {words, id, is a line, where its ready-made voice is}
    private boolean ttsOpening = false;
    private long ttsNoneAt = -600000, ttsUsed = 0;   // no Vietnamese voice on this TV: asked again after ten minutes
    private void ttsOpen() {   // on the main thread
        ttsUsed = android.os.SystemClock.elapsedRealtime();
        if (tts != null || ttsOpening || ttsUsed - ttsNoneAt < 600000) return;
        ttsOpening = true;
        final long t0 = ttsUsed;
        final TextToSpeech[] me = new TextToSpeech[1];
        me[0] = new TextToSpeech(this, status -> safePost(() -> {
            ttsOpening = false;
            if (!alive) return;
            boolean ok = false;
            if (status == TextToSpeech.SUCCESS && me[0] != null) {
                int r = me[0].setLanguage(new Locale("vi", "VN"));
                ok = r != TextToSpeech.LANG_MISSING_DATA && r != TextToSpeech.LANG_NOT_SUPPORTED;
            }
            if (!ok) {
                ttsNoneAt = android.os.SystemClock.elapsedRealtime(); ttsReady = false; tts = null;
                try { if (me[0] != null) me[0].shutdown(); } catch (Exception ignored) { }
                Diag.log("TV không có giọng đọc tiếng Việt: đọc bằng giọng tải từ mạng");   // the ":" tells Hóng Sub this TV does read
                while (true) { Object[] w; synchronized (ttsWait) { w = ttsWait.pollFirst(); } if (w == null) break; webRead((String) w[0], (JSONArray) w[3]); }
                return;
            }
            tts = me[0];
            try { tts.setSpeechRate(1.2f); } catch (Exception ignored) { }   // the TV's own voice at 1.0 trails behind the character
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String id) { synchronized (ttsAt) { Long a = ttsAt.pollFirst(); if (a != null) ttsLate = System.currentTimeMillis() - a; } }
                @Override public void onDone(String id) { ttsDone(); }
                @Override public void onError(String id) { ttsDone(); }
                @Override public void onStop(String id, boolean interrupted) { ttsDone(); }
            });
            ttsReady = true;
            int k; Object[] it;
            synchronized (ttsWait) { k = ttsWait.size(); }
            Diag.log("mở giọng đọc của TV sau " + (android.os.SystemClock.elapsedRealtime() - t0) + " ms, " + k + " câu đang chờ");
            while (true) { synchronized (ttsWait) { it = ttsWait.pollFirst(); } if (it == null) break; ttsRead((String) it[0], (String) it[1], (Boolean) it[2], (JSONArray) it[3]); }
        }));
    }
    /* one text read aloud by the TV's own voice, on the main thread */
    private void ttsRead(String t, String id, boolean line, JSONArray vku) {
        ttsOpen();
        if (!ttsReady || tts == null) {
            if (ttsOpening) synchronized (ttsWait) { if (ttsWait.size() >= 12) ttsWait.pollFirst(); ttsWait.addLast(new Object[]{t, id, line, vku}); }
            else webRead(t, vku);
            return;
        }
        int wait = ttsPending.getAndIncrement();   // every line read in full: it waits for the one being read, faster when lines wait
        if (line) {
            long now = System.currentTimeMillis(), lag;
            synchronized (ttsAt) { if (wait == 0) ttsAt.clear(); lag = Math.max(wait > 0 ? ttsLate : 0, ttsAt.isEmpty() ? 0 : now - ttsAt.peekFirst()); ttsAt.addLast(now); }
            try { tts.setSpeechRate(Math.min(3.5f, ttsBase * boost(lag))); } catch (Exception ignored) { }   // the TV's own voice: the speed set in the app (1.2 by default), faster when lines wait
        }
        tts.speak(t, TextToSpeech.QUEUE_ADD, ttsParams(), id);
    }
    private void ttsStop() {
        synchronized (ttsWait) { ttsWait.clear(); }
        TextToSpeech t = tts;
        if (t != null) { t.stop(); ttsPending.set(0); }
    }
    private void ttsIdle() {
        if (tts == null || android.os.SystemClock.elapsedRealtime() - ttsUsed < 600000) return;
        try { tts.shutdown(); } catch (Exception ignored) { }
        tts = null; ttsReady = false; ttsPending.set(0);
        Diag.log("10 phút không đọc: đóng giọng đọc của TV cho nhẹ");
    }
    /* the speed set, and only when the voice is over 5 s late a little faster (1.2x, up to 1.5x at 20 s late) until it
       has caught up (under 2 s late). Every line is read in full, none is left out (the owner's choice, 25/11/2026) */
    private boolean catchOn = false;
    private final ArrayDeque<Long> ttsAt = new ArrayDeque<>();
    private volatile long ttsLate = 0;
    /** the reading speed set in Hóng Sub ("Tốc độ đọc", sent as rt with every line the TV reads). 1.1 is the app's own
     *  starting value and gives the 1.2 this TV always read at; 7/12/2026: the speed could not be changed from the app */
    private volatile float ttsBase = 1.2f;
    private float boost(long lag) {
        // 12/2026 (the owner's choice: "đọc nhanh hơn, vẫn đọc đủ"): faster from 2.5 s late, up to 1.6x at 12 s late
        if (lag > 2500) catchOn = true; else if (lag < 1200) catchOn = false;
        return catchOn ? 1.15f + 0.45f * Math.min(1f, Math.max(0, lag - 2500) / 9500f) : 1f;
    }
    private LanServer lan;
    private final Runnable hideRunnable = () -> { if (erase != null) erase.want(false); if (box != null) lineVis(false); if (oldView != null) oldView.setVisibility(View.GONE); };

    @Override
    public IBinder onBind(Intent intent) { return null; }

    static volatile boolean alive = false;
    /* 13/12/2026: when the service last stopped and how often (diary), so a TV that stops it again and again shows how
       long the subtitles were away */
    static long stoppedAt = 0;
    static int stops = 0;

    /* a message the TV cannot draw must not stop the subtitles: kept for "Báo lỗi", the service goes on */
    private void safePost(Runnable r) {
        main.post(() -> { try { r.run(); } catch (Throwable e) { Crash.note(this, e); } });
    }

    @Override
    public void onCreate() {
        super.onCreate();
        Crash.install(this);
        Diag.start(this);
        alive = true;
        prefs = new Prefs(this);
        startAsForeground();
        if (Build.VERSION.SDK_INT >= 23 && !Settings.canDrawOverlays(this)) {
            prefs.running(false);
            stopSelf();
            return;
        }
        wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        buildOverlay();
        Erase.look(this);
        erase = new Erase(this, wm, zoneLayer, null);
        startPolling();
        main.postDelayed(watch, 4000);
        lan = new LanServer(this, prefs, j -> { Diag.rxLan++; handle(j); });
        lan.start();
        sound = new GameSound();   // the game's sound from the computer while the PS plays through Hóng Sub
        sound.start();
        Watchdog.arm(this);
        if (stoppedAt > 0) Diag.log("dịch vụ phụ đề chạy lại sau " + Math.round((android.os.SystemClock.elapsedRealtime() - stoppedAt) / 1000.0) + " giây");
        String ip = LanServer.ipFast(null);
        showLine("", "Hóng Sub TV đang chờ phụ đề · Mã " + prefs.code() + (ip.isEmpty() ? "" : " · IP " + ip), null, 8000, false);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String a = intent != null ? intent.getAction() : null;
        if (ACTION_STOP.equals(a)) {
            prefs.running(false);
            stopSelf();
            return START_NOT_STICKY;
        }
        if (ACTION_REFRESH.equals(a)) {
            applyStyle();
            showLine("", "Cỡ chữ và vị trí phụ đề như thế này", null, 3000, false);
        }
        prefs.running(true);
        return START_STICKY;
    }

    @Override
    public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (level >= 10 && level != 20) safePost(() -> zoneTrim(Long.MAX_VALUE, 120, 45000));   // the boxes of a menu that is open come again every 30 s: only left-over ones go
        if (level >= 10 && level != 20) Diag.log("Android báo TV thiếu bộ nhớ (mức " + level + ")");   // 20: only "the app is not on screen"
    }

    @Override
    public void onDestroy() {
        stoppedAt = android.os.SystemClock.elapsedRealtime();
        stops++;
        boolean want = prefs != null && prefs.running();
        Diag.log("dịch vụ phụ đề dừng" + (want ? " (không phải khách tắt, lần " + stops + "): bật lại sau 5 giây" : ""));
        if (want) Watchdog.arm(this, 5000L);
        alive = false;
        polling = false;
        nr.close();
        main.removeCallbacks(updLook);
        clipStop();
        if (webVoice != null) { webVoice.shutdownNow(); webVoice = null; }
        if (louder != null) { try { louder.release(); } catch (Exception ignored) { } louder = null; }
        if (lan != null) lan.stop();
        if (sound != null) sound.stop();
        if (poller != null) poller.interrupt();
        main.removeCallbacksAndMessages(null);
        if (box != null && wm != null) {
            try { wm.removeView(box); } catch (Exception ignored) { }
            try { if (oldView != null) wm.removeView(oldView); } catch (Exception ignored) { }
        }
        if (zoneLayer != null && wm != null) {
            try { wm.removeView(zoneLayer); } catch (Exception ignored) { }
        }
        if (tts != null) tts.shutdown();
        super.onDestroy();
    }

    private void startAsForeground() {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Hóng Sub", NotificationManager.IMPORTANCE_LOW);
            nm.createNotificationChannel(ch);
            b = new Notification.Builder(this, CHANNEL);
        } else {
            b = new Notification.Builder(this);
        }
        Intent open = new Intent(this, MainActivity.class);
        int piFlags = Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0;
        PendingIntent pi = PendingIntent.getActivity(this, 0, open, piFlags);
        Notification n = b.setContentTitle("Hóng Sub TV")
                .setContentText("Đang hiện phụ đề tiếng Việt")
                .setSmallIcon(android.R.drawable.ic_menu_info_details)
                .setContentIntent(pi)
                .setOngoing(true)
                .build();
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(1, n);
        }
    }

    private int dp(float v) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics());
    }

    private void buildOverlay() {
        box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER_HORIZONTAL);
        box.setPadding(dp(22), dp(10), dp(22), dp(12));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.argb(205, 8, 8, 10));
        bg.setCornerRadius(dp(10));
        box.setBackground(bg);

        viView = new TextView(this);
        viView.setTextColor(Color.WHITE);
        viView.setTypeface(Typeface.DEFAULT_BOLD);
        viView.setGravity(Gravity.CENTER);
        viView.setShadowLayer(4f, 0f, 1f, Color.BLACK);
        box.addView(viView);

        enView = new TextView(this);
        enView.setTextColor(Color.rgb(180, 180, 190));
        enView.setGravity(Gravity.CENTER);
        box.addView(enView);

        int type = Build.VERSION.SDK_INT >= 26
                ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                : WindowManager.LayoutParams.TYPE_PHONE;
        lp = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.WRAP_CONTENT,
                type,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                        | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
                        | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                        | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON,
                PixelFormat.TRANSLUCENT);
        applyStyle();
        box.setVisibility(View.GONE);
        zoneLayer = new FrameLayout(this);
        WindowManager.LayoutParams zlp = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT, type,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
                        | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
                PixelFormat.TRANSLUCENT);
        zlp.gravity = Gravity.TOP | Gravity.START;
        try { wm.addView(zoneLayer, zlp); } catch (Exception e) { zoneLayer = null; }
        if (zoneLayer != null) { layV = new Lay(this); zoneLayer.addView(layV, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT)); }
        wm.addView(box, lp);
        oldView = new TextView(this);
        oldView.setTypeface(Typeface.DEFAULT_BOLD);
        oldView.setGravity(Gravity.CENTER_HORIZONTAL);
        oldView.setIncludeFontPadding(false);
        oldView.setShadowLayer(7f, 0f, 1f, Color.BLACK);
        olp = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.WRAP_CONTENT, type,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
                        | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
                PixelFormat.TRANSLUCENT);
        olp.gravity = Gravity.TOP | Gravity.LEFT;
        oldView.setVisibility(View.GONE);
        try { wm.addView(oldView, olp); } catch (Exception e) { oldView = null; }
    }

    /** a colour made darker: a line said before the newest one, and its speaker's name (the numbers of dlgDark on the computer) */
    private static int dark(int c) {
        return Color.rgb(Math.round(Color.red(c) * 0.55f), Math.round(Color.green(c) * 0.55f), Math.round(Color.blue(c) * 0.55f));
    }

    private void oldMeasure(int w) { oldView.measure(View.MeasureSpec.makeMeasureSpec(w, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(0, View.MeasureSpec.UNSPECIFIED)); }

    /** the earlier lines right above the newest one (above its band), as wide as the translation area; under it only when there is no room above */
    private final Runnable placeOld = new Runnable() {
        @Override public void run() {
            if (oldView == null || box == null || oldView.length() == 0 || box.getVisibility() != View.VISIBLE || layGood()) return;
            try {
                DisplayMetrics dm = new DisplayMetrics();
                wm.getDefaultDisplay().getRealMetrics(dm);
                int[] xy = new int[2];
                box.getLocationOnScreen(xy);
                android.graphics.drawable.Drawable bg = box.getBackground();
                float fs = viView.getTextSize();
                int rimY = bg instanceof SoftPatch ? ((SoftPatch) bg).fy : cov == null ? box.getPaddingTop() * 6 / 10 : 0;
                int top = xy[1] + rimY - Math.round(fs * 0.12f), bot = xy[1] + box.getHeight() - (bg instanceof SoftPatch ? ((SoftPatch) bg).fy : 0) + Math.round(fs * 0.3f);
                int w = Math.min(dm.widthPixels, Math.max(box.getWidth(), (int) ((cov != null && covReg != null ? covReg[1] : prefs.width() / 100f) * dm.widthPixels)));
                oldView.setTypeface(viView.getTypeface());
                oldView.setMaxWidth(w);
                float f = fs * 0.78f;
                int h = 0, rim = er() ? Math.round(f * 0.4f) : 0;   // the outline's room above and below
                oldView.setPadding(0, rim, 0, rim);
                if (rim > 0) oldView.setShadowLayer(0f, 0f, 0f, Color.TRANSPARENT); else { oldView.setShadowLayer(7f, 0f, 1f, Color.BLACK); oldView.setBackground(null); }
                for (int i = 0; i < 8; i++) {
                    oldView.setTextSize(TypedValue.COMPLEX_UNIT_PX, f);
                    oldMeasure(w);
                    h = oldView.getMeasuredHeight();
                    if (h <= Math.max(top, dm.heightPixels - bot) || f <= 9) break;
                    f *= 0.92f;
                }
                /* one word alone on a second row: a little smaller so the line stays on one row, else two rows about as long (26/12/2026) */
                int rows0 = oldView.getText().toString().split("\n", -1).length;
                oldView.setBreakStrategy(android.text.Layout.BREAK_STRATEGY_SIMPLE);
                oldMeasure(w);   // changing the strategy throws the laid out lines away
                if (oldView.getLineCount() > rows0) {
                    float f1 = f;
                    for (int i = 0; i < 5 && oldView.getLineCount() > rows0; i++) { f1 *= 0.96f; oldView.setTextSize(TypedValue.COMPLEX_UNIT_PX, f1); oldMeasure(w); }
                    if (oldView.getLineCount() > rows0) { oldView.setTextSize(TypedValue.COMPLEX_UNIT_PX, f); oldView.setBreakStrategy(android.text.Layout.BREAK_STRATEGY_BALANCED); oldMeasure(w); }
                    h = oldView.getMeasuredHeight();
                }
                boolean spot = cov != null && covSpot;
                oldView.setGravity(spot && "l".equals(covAl) ? Gravity.LEFT : spot && "r".equals(covAl) ? Gravity.RIGHT : Gravity.CENTER_HORIZONTAL);
                int cx = xy[0] + box.getWidth() / 2, rimX = bg instanceof SoftPatch ? ((SoftPatch) bg).fx : 0;
                int x = spot && "l".equals(covAl) ? xy[0] + rimX + box.getPaddingLeft() - rimX : spot && "r".equals(covAl) ? xy[0] + box.getWidth() - box.getPaddingRight() - w : cx - w / 2;
                olp.width = w; olp.height = h;
                olp.x = Math.max(0, Math.min(dm.widthPixels - w, x));
                olp.y = top - h + rim >= 0 ? top - h + rim : bot + h <= dm.heightPixels ? bot - rim : 0;
                if (rim > 0) {
                    oldView.layout(0, 0, w, h);
                    Halo hl = new Halo(0, 0);
                    hl.bm = Erase.halo(oldView, oldView.getTotalPaddingLeft(), oldView.getTotalPaddingTop(), w, h, null, null);
                    oldView.setBackground(hl);
                }
                wm.updateViewLayout(oldView, olp);
                oldView.setVisibility(View.VISIBLE);
            } catch (Exception ignored) { }
        }
    };

    /** {{1}}, {{2}}... in an area translation: the button icons cut from the game picture, or a button name like R3 */
    private CharSequence iconText(String raw, JSONArray zic, float px) {
        android.text.SpannableStringBuilder sb = new android.text.SpannableStringBuilder();
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("\\{\\{(\\d+)\\}\\}").matcher(raw);
        int last = 0;
        while (m.find()) {
            sb.append(raw, last, m.start());
            last = m.end();
            int k = Integer.parseInt(m.group(1)) - 1;
            String v = k >= 0 && k < zic.length() ? zic.optString(k, "") : "";
            if (v.startsWith("t:")) { sb.append(v.substring(2)); continue; }
            int c = v.indexOf("base64,");
            if (c < 0) continue;
            try {
                byte[] b = android.util.Base64.decode(v.substring(c + 7), android.util.Base64.DEFAULT);
                android.graphics.Bitmap bm = android.graphics.BitmapFactory.decodeByteArray(b, 0, b.length);
                if (bm == null) continue;
                int hgt = Math.max(8, Math.round(px * 1.05f)), wid = Math.max(8, Math.round(hgt * bm.getWidth() / (float) bm.getHeight()));
                android.graphics.drawable.BitmapDrawable d = new android.graphics.drawable.BitmapDrawable(getResources(), bm);
                d.setBounds(0, 0, wid, hgt);
                int st = sb.length();
                sb.append("\uFFFC");
                sb.setSpan(new android.text.style.ImageSpan(d, Build.VERSION.SDK_INT >= 29 ? android.text.style.DynamicDrawableSpan.ALIGN_CENTER : android.text.style.DynamicDrawableSpan.ALIGN_BOTTOM),
                        st, st + 1, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            } catch (Exception e) { /* a broken picture: left out */ }
        }
        sb.append(raw.substring(last));
        return sb;
    }

    /** the same text with a letter-wide stand-in for each icon, to measure the lines */
    private static String iconMeasure(String raw, JSONArray zic) {
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("\\{\\{(\\d+)\\}\\}").matcher(raw);
        StringBuffer out = new StringBuffer();
        while (m.find()) {
            int k = Integer.parseInt(m.group(1)) - 1;
            String v = k >= 0 && k < zic.length() ? zic.optString(k, "") : "";
            m.appendReplacement(out, java.util.regex.Matcher.quoteReplacement(v.startsWith("t:") ? v.substring(2) : v.isEmpty() ? "" : "WW"));
        }
        m.appendTail(out);
        return out.toString();
    }

    /* 26/12/2026: every box of the screen text is a picture of its own; it could stay 300 s and there was no limit on how many.
       Together they take at most the memory of one and a half full screens (a whole menu is under one), and 120 boxes; over that
       the ones not heard of for the longest go first. The boxes of the menu that is open were just sent, so they stay */
    private final HashMap<String, long[]> zoneMem = new HashMap<>();   // {bytes, order, when}
    private long zoneSeq = 0, zoneSaid = -60000; private int zoneGone = 0;
    private void zoneNote(String id, long bytes) {
        zoneMem.put(id, new long[]{bytes, ++zoneSeq, android.os.SystemClock.elapsedRealtime()});
        DisplayMetrics dm = new DisplayMetrics();
        try { wm.getDefaultDisplay().getRealMetrics(dm); } catch (Exception e) { dm = getResources().getDisplayMetrics(); }
        zoneTrim((long) dm.widthPixels * dm.heightPixels * 6, 120, Long.MAX_VALUE);
    }
    private void zoneTrim(long cap, int most, long olderMs) {   // on the main thread
        zoneMem.keySet().retainAll(zoneViews.keySet());
        java.util.List<String> ids = new java.util.ArrayList<>(zoneMem.keySet());
        java.util.Collections.sort(ids, (a, b) -> Long.compare(zoneMem.get(a)[1], zoneMem.get(b)[1]));
        long sum = 0, now = android.os.SystemClock.elapsedRealtime();
        for (String id : ids) sum += zoneMem.get(id)[0];
        int n = ids.size(), gone = 0;
        for (int i = 0; i < ids.size() - 1; i++) {
            long[] m = zoneMem.get(ids.get(i));
            if (sum <= cap && n <= most && now - m[2] < olderMs) break;
            Runnable r = zoneOff.get(ids.get(i));
            if (r == null) continue;
            main.removeCallbacks(r); r.run(); zoneMem.remove(ids.get(i)); sum -= m[0]; n--; gone++;
        }
        zoneGone += gone;
        if (zoneGone > 0 && now - zoneSaid > 60000) {   // at most one line a minute in the diary
            zoneSaid = now;
            Diag.log("chữ trên màn hình: bỏ " + zoneGone + " ô cũ cho nhẹ, còn " + n + " ô, " + (sum / 1048576) + " MB");
            zoneGone = 0;
        }
        Diag.boxes = zoneViews.size();
    }

    private void zoneShow(JSONObject j, String vi0) {
        final String id = j.optString("zid", "");
        if (id.isEmpty()) return;
        final String zv = j.optString("zv", "");
        final JSONArray zic = j.optJSONArray("zic");
        final boolean icons = !zv.isEmpty() && zic != null && zic.length() > 0 && !vi0.isEmpty();
        final String vi = icons ? iconMeasure(zv, zic) : vi0;   // with the game's button icons ({{1}}...) when the computer sends them
        final float zsc = (float) Math.max(0.3, Math.min(1.6, j.optInt("zsc", 100) / 100.0));   // "Cỡ chữ" of the area: share of the original's size
        final boolean grow0 = j.optInt("zgrow", 0) == 1;   // a paragraph over its own original: no minimum size, a tight box like on the computer
        final double x = j.optDouble("x", 0), y = j.optDouble("y", 0), w = Math.max(grow0 ? 0.005 : 0.06, j.optDouble("w", 0.3)), h = Math.max(grow0 ? 0.005 : 0.04, j.optDouble("h", 0.15));
        final int hold = j.optInt("hold", 0);
        final String zs = j.optString("zs", "m");
        final int zpx = Math.max(0, Math.min(80, j.optInt("zpx", 0)));
        final String zal = j.optString("zal", "l");
        final boolean zfit = j.optBoolean("zfit", false);
        final boolean zgrow = j.optInt("zgrow", 0) == 1;
        final double zmaxw = j.optDouble("zmaxw", 0);
        final int zbg = j.has("zbg") ? Math.max(0, Math.min(100, j.optInt("zbg", 90))) : 90;
        final String fk = j.optString("zfont", j.optString("font", prefs.font()));
        final Typeface face = j.optInt("zwt", 0) == 600 ? faceSemi(fk) : faceFor(fk);   // the area's own font ("Kiểu chữ" of the area), else the subtitle's; screen text a lighter weight like the computer's
        final boolean zauto = j.optInt("zauto", 1) == 1;   // size read from the original (not one chosen on the computer)
        final double zx = j.optDouble("zx", 0), zw = j.optDouble("zw", 0);   // the whole area: how far a box may widen
        final String zbgc = j.optString("zbgc", ""), zfgc = j.optString("zfg", "");   // "Theo màu game": colours around the original
        // the box as a picture drawn on the computer (screen text over the home network): shown as it is, at its place,
        // so the TV looks exactly like the computer
        android.graphics.Bitmap bm0 = null;
        String zimg = j.optString("zimg", "");
        if (!zimg.isEmpty()) {
            try {
                byte[] d = Base64.decode(zimg.substring(zimg.indexOf(',') + 1), Base64.DEFAULT);
                android.graphics.BitmapFactory.Options bo = new android.graphics.BitmapFactory.Options();
                bo.inJustDecodeBounds = true; android.graphics.BitmapFactory.decodeByteArray(d, 0, d.length, bo);
                int most = Math.round((float) (j.optDouble("ziw", w) * getResources().getDisplayMetrics().widthPixels));
                bo.inJustDecodeBounds = false; bo.inSampleSize = most > 0 && bo.outWidth >= most * 2 ? 2 : 1;   // drawn far bigger than this TV shows it: half is enough
                final int np = j.optInt("np", 0);
                bo.inPremultiplied = np == 0; bo.inMutable = np > 0;
                bm0 = android.graphics.BitmapFactory.decodeByteArray(d, 0, d.length, bo);
                if (np > 0 && bm0 != null) bm0 = Erase.plain(bm0, np);
            } catch (Throwable e) { bm0 = null; }
        }
        final android.graphics.Bitmap bm = bm0;
        final double ix = j.optDouble("zix", x), iy = j.optDouble("ziy", y), iw = j.optDouble("ziw", w), ih = j.optDouble("zih", h);
        safePost(() -> {
            if (zoneLayer == null) return;
            Runnable old = zoneOff.remove(id);
            if (old != null) main.removeCallbacks(old);
            TextView tv = zoneViews.get(id);
            if (vi.isEmpty()) { if (tv != null) { zoneLayer.removeView(tv); zoneViews.remove(id); } return; }
            if (tv == null) {
                tv = new TextView(this);
                tv.setTextColor(Color.WHITE);
                tv.setTypeface(Typeface.DEFAULT_BOLD);
                tv.setShadowLayer(3f, 0f, 1f, Color.BLACK);
                tv.setPadding(dp(8), dp(5), dp(8), dp(5));
                GradientDrawable bg = new GradientDrawable();
                bg.setColor(Color.argb(230, 8, 9, 12));
                bg.setCornerRadius(dp(5));
                tv.setBackground(bg);
                zoneViews.put(id, tv);
                if (zonesHid) tv.setVisibility(View.INVISIBLE);
                zoneLayer.addView(tv, layV != null && zoneLayer.indexOfChild(layV) >= 0 ? zoneLayer.indexOfChild(layV) : zoneLayer.getChildCount());   // under the subtitle
            }
            if (bm != null) {
                DisplayMetrics dmi = new DisplayMetrics();
                wm.getDefaultDisplay().getRealMetrics(dmi);
                int Wi = dmi.widthPixels, Hi = dmi.heightPixels;
                int wi = Math.max(1, (int) Math.round(iw * Wi)), hi = Math.max(1, (int) Math.round(ih * Hi));
                if (Math.abs(wi - bm.getWidth()) <= 2 && Math.abs(hi - bm.getHeight()) <= 2) { wi = bm.getWidth(); hi = bm.getHeight(); }   // drawn for this very size: point for point (one point less in height blurred every row of it, 27/12/2026)
                FrameLayout.LayoutParams fli = new FrameLayout.LayoutParams(wi, hi);
                fli.leftMargin = (int) Math.round(ix * Wi);
                fli.topMargin = (int) Math.round(iy * Hi);
                if (Build.VERSION.SDK_INT >= 26) tv.setAutoSizeTextTypeWithDefaults(TextView.AUTO_SIZE_TEXT_TYPE_NONE);
                tv.setMinWidth(0); tv.setMinHeight(0); tv.setMaxWidth(Integer.MAX_VALUE); tv.setMaxHeight(Integer.MAX_VALUE);
                tv.setText("");
                tv.setPadding(0, 0, 0, 0);
                tv.setShadowLayer(0f, 0f, 0f, Color.TRANSPARENT);
                tv.setLayoutParams(fli);
                android.graphics.drawable.BitmapDrawable bd = new android.graphics.drawable.BitmapDrawable(getResources(), bm);
                bd.setFilterBitmap(true);
                tv.setBackground(bd);
                final TextView vi2 = tv;
                Runnable offI = () -> { zoneLayer.removeView(vi2); zoneViews.remove(id); zoneOff.remove(id); };
                zoneOff.put(id, offI);
                zoneNote(id, bm.getAllocationByteCount());
                main.postDelayed(offI, hold > 0 ? hold * 1000L : 300000L);
                return;
            }
            if (zgrow) {   // "Đúng chỗ": one paragraph right over its own original
                spotBox(tv, vi, face, zal, zbg, zpx, zauto, x, y, w, h, zx, zw, zmaxw, zbgc, zfgc, j.optDouble("zink", 0), j.optString("zit", ""));
                if (icons) tv.setText(iconText(zv, zic, tv.getTextSize()));
                final TextView vs = tv;
                Runnable offS = () -> { zoneLayer.removeView(vs); zoneViews.remove(id); zoneOff.remove(id); };
                zoneOff.put(id, offS);
                zoneNote(id, 4096);
                main.postDelayed(offS, hold > 0 ? hold * 1000L : 300000L);
                return;
            }
            tv.setMaxHeight(Integer.MAX_VALUE);
            DisplayMetrics dm = new DisplayMetrics();
            wm.getDefaultDisplay().getRealMetrics(dm);
            int W = dm.widthPixels, H = dm.heightPixels, bw = (int) (w * W), bh = (int) (h * H);
            // at least the original's size, wider for bigger letters (up to the area's right edge)
            final int maxW = zgrow ? Math.max(bw, (int) (Math.max(w, zmaxw) * W)) : bw;
            FrameLayout.LayoutParams fl = new FrameLayout.LayoutParams(zgrow ? FrameLayout.LayoutParams.WRAP_CONTENT : bw, zpx > 0 ? FrameLayout.LayoutParams.WRAP_CONTENT : bh);
            tv.setMinWidth(zgrow ? bw : 0); tv.setMaxWidth(maxW);
            fl.leftMargin = (int) (x * W);
            fl.topMargin = (int) (y * H);
            tv.setLayoutParams(fl);
            tv.setText(vi);
            GradientDrawable zb = new GradientDrawable();
            zb.setColor(Color.argb(Math.round(zbg * 2.55f), 8, 9, 12));
            zb.setCornerRadius(zgrow ? dp(3) : dp(5));
            tv.setBackground(zb);
            tv.setTypeface(face);
            if (zgrow) { tv.setPadding(dp(3), 0, dp(3), 0); tv.setIncludeFontPadding(false); tv.setLineSpacing(0f, 1.1f); }
            else { tv.setPadding(dp(8), dp(5), dp(8), dp(5)); tv.setIncludeFontPadding(true); tv.setLineSpacing(0f, 1f); }
            tv.setGravity(("c".equals(zal) ? Gravity.CENTER_HORIZONTAL : "r".equals(zal) ? Gravity.RIGHT : Gravity.LEFT) | Gravity.TOP);   // lined up like the original text
            if (zpx > 0) {
                // the size chosen on the computer (on a 1080-line screen); the box grows down if the text needs it
                if (Build.VERSION.SDK_INT >= 26) tv.setAutoSizeTextTypeWithDefaults(TextView.AUTO_SIZE_TEXT_TYPE_NONE);
                tv.setMinHeight(bh);
                tv.setTextSize(TypedValue.COMPLEX_UNIT_PX, zpx * (H / 1080f));
                tv.setHorizontallyScrolling(false);
                if (zfit) {   // same lines as the original paragraph: smaller letters instead of an extra line
                    float widest = 0;
                    for (String line : vi.split("\n")) widest = Math.max(widest, tv.getPaint().measureText(line));
                    int avail = maxW - tv.getPaddingLeft() - tv.getPaddingRight();
                    if (widest > avail && avail > 0) tv.setTextSize(TypedValue.COMPLEX_UNIT_PX, Math.max(6f, tv.getTextSize() * avail / widest * 0.96f));
                }
                if (icons) tv.setText(iconText(zv, zic, tv.getTextSize()));
                final TextView v2 = tv;
                Runnable off2 = () -> { zoneLayer.removeView(v2); zoneViews.remove(id); zoneOff.remove(id); };
                zoneOff.put(id, off2);
                main.postDelayed(off2, hold > 0 ? hold * 1000L : 300000L);
                return;
            }
            tv.setMinHeight(0);
            // as big as the area allows, smaller for long text
            float cap = (zs.equals("xs") ? 20 : zs.equals("s") ? 26 : zs.equals("l") ? 44 : zs.equals("xl") ? 56 : 34) * (H / 1080f) * zsc;
            int lines = vi.split("\n").length;
            float fit = Math.max(8f, Math.min(cap, bh / (float) lines * 0.62f * zsc));
            if (Build.VERSION.SDK_INT >= 26) {
                tv.setAutoSizeTextTypeUniformWithConfiguration(Math.max(6, Math.min(10, (int) fit - 1)), Math.max(7, (int) fit), 1, TypedValue.COMPLEX_UNIT_PX);
            } else {
                tv.setTextSize(TypedValue.COMPLEX_UNIT_PX, fit);
            }
            if (icons) tv.setText(iconText(zv, zic, fit));
            final TextView view = tv;
            Runnable off = () -> { zoneLayer.removeView(view); zoneViews.remove(id); zoneOff.remove(id); };
            zoneOff.put(id, off);
            main.postDelayed(off, hold > 0 ? hold * 1000L : 300000L);
        });
    }

    /* "Đúng chỗ": the Vietnamese right over its own original paragraph, so the English under it is hidden.
       - the box is never smaller than the original text and is centred on it
       - the Vietnamese keeps its lines (the same number as the original): no extra wrapping
       - with the size read from the original, the lines fit the original's height, so a box never runs onto the next
         line of a menu
       - a longer Vietnamese line widens the box inside the area (on the side the text is lined up); past that the
         letters get smaller.
       Every size is worked out here and set exactly, so no TV draws it differently. */
    private void spotBox(TextView tv, String vi, Typeface face, String zal, int zbg, int zpx, boolean auto,
                         double x, double y, double w, double h, double zx, double zw, double zmaxw, String bgc, String fgc,
                         double zink, String zit) {
        DisplayMetrics dm = new DisplayMetrics();
        wm.getDefaultDisplay().getRealMetrics(dm);
        int W = dm.widthPixels, H = dm.heightPixels;
        float bx = (float) (x * W), by = (float) (y * H), bw = (float) Math.max(2, w * W), bh = (float) Math.max(2, h * H);
        float room;
        if (zw > 0.01) {
            float L = (float) (zx * W), R = (float) ((zx + zw) * W), cx = bx + bw / 2;
            room = "r".equals(zal) ? (bx + bw) - L : "c".equals(zal) ? 2 * Math.min(cx - L, R - cx) : R - bx;
        } else room = (float) (Math.max(w, zmaxw) * W);
        room = Math.max(bw, Math.min(room, W));
        if (Build.VERSION.SDK_INT >= 26) tv.setAutoSizeTextTypeWithDefaults(TextView.AUTO_SIZE_TEXT_TYPE_NONE);
        tv.setTypeface(face);
        tv.setIncludeFontPadding(false);
        tv.setLineSpacing(0f, 1f);
        tv.setHorizontallyScrolling(false);
        tv.setMinWidth(0); tv.setMinHeight(0); tv.setMaxWidth(Integer.MAX_VALUE); tv.setMaxHeight(Integer.MAX_VALUE);
        tv.setText(vi);
        String[] lines = vi.split("\n");
        int n = Math.max(1, lines.length);
        int padH = dp(4), slack = dp(4);
        float padK = 0.12f;   // room above and below the lines, per pixel of letter size
        float f = Math.max(6f, (zpx > 0 ? zpx : 22) * H / 1080f);
        /* 7/12/2026 ("chữ khác trên màn hình" smaller than the English): the English line drawn in this TV's own font
           as tall as the English letters measured on the picture; then no shrinking to the measured box for one line */
        boolean exact = false;
        if (zink > 0 && zit != null && zit.length() >= 2 && zit.length() <= 80) {
            android.text.TextPaint q = new android.text.TextPaint(tv.getPaint());
            q.setTypeface(face); q.setTextSize(100f);
            android.graphics.Rect rb = new android.graphics.Rect();
            q.getTextBounds(zit, 0, zit.length(), rb);
            float r = rb.height() / 100f;
            if (r > 0.2f) { float fe = (float) (zink * H / 1080f) / r; if (fe > f * 0.6f && fe < f * 2f) { f = fe; exact = true; } }
        }
        final float f0 = f;
        android.text.TextPaint p = new android.text.TextPaint(tv.getPaint());
        p.setTypeface(face);
        p.setTextSize(f);
        android.graphics.Paint.FontMetrics fm = p.getFontMetrics();
        float lineK = (fm.descent - fm.ascent) / f;
        if (auto && !(exact && n == 1)) {
            float maxH = bh * (exact ? 1.35f : 1.1f), need = f * (n * lineK + 2 * padK);
            if (need > maxH) f = Math.max(6f, maxH / (n * lineK + 2 * padK));
        }
        for (int i = 0; i < 3; i++) {
            p.setTextSize(f);
            float widest = 0;
            for (String s : lines) widest = Math.max(widest, p.measureText(s));
            float avail = room - 2 * padH - slack;
            if (widest <= avail || avail <= 0 || f <= 6f) break;
            f = Math.max(6f, f * avail / widest * 0.99f);
        }
        // Lines too long for the room (a paragraph that came as fewer lines than the original): wrapped inside the
        // original's box at the biggest size that fits its height, like the computer draws it, instead of one line of
        // tiny letters. Kept only when it gives bigger letters than keeping the lines.
        android.text.StaticLayout wrap = null;
        float availW = room - 2 * padH - slack;
        if (availW > 8 && f < f0 * 0.9f) {
            float maxH = bh * 1.15f;
            for (float g = f0; g > f * 1.05f && g > 6f; g *= 0.94f) {
                p.setTextSize(g);
                android.text.StaticLayout sl = makeLayout(vi, p, (int) availW);
                if (sl.getHeight() + 2 * g * padK <= maxH) { wrap = sl; f = g; break; }
            }
        }
        tv.setTextSize(TypedValue.COMPLEX_UNIT_PX, f);
        p.setTextSize(f);
        float widest = 0;
        int rows = n;
        if (wrap != null) { for (int i = 0; i < wrap.getLineCount(); i++) widest = Math.max(widest, wrap.getLineWidth(i)); rows = wrap.getLineCount(); }
        else for (String s : lines) widest = Math.max(widest, p.measureText(s));
        if (Build.VERSION.SDK_INT >= 23) { tv.setBreakStrategy(android.text.Layout.BREAK_STRATEGY_SIMPLE); tv.setHyphenationFrequency(android.text.Layout.HYPHENATION_FREQUENCY_NONE); }
        android.graphics.Paint.FontMetricsInt fi = p.getFontMetricsInt();
        int padV = Math.round(f * padK);
        int boxW = (int) Math.ceil(Math.min(Math.max(room, bw), Math.max(bw, widest + 2 * padH + slack)));
        int boxH = (int) Math.ceil(Math.max(bh, wrap != null ? wrap.getHeight() + 2 * padV : rows * (fi.descent - fi.ascent) + 2 * padV));
        float left = "r".equals(zal) ? bx + bw - boxW : "c".equals(zal) ? bx + bw / 2 - boxW / 2f : bx;
        left = Math.max(0, Math.min(W - boxW, left));
        float top = Math.max(0, Math.min(H - boxH, by + bh / 2 - boxH / 2f));
        FrameLayout.LayoutParams fl = new FrameLayout.LayoutParams(boxW, boxH);
        fl.leftMargin = Math.round(left);
        fl.topMargin = Math.round(top);
        tv.setLayoutParams(fl);
        tv.setPadding(padH, 0, padH, 0);
        tv.setGravity(("c".equals(zal) ? Gravity.CENTER_HORIZONTAL : "r".equals(zal) ? Gravity.RIGHT : Gravity.LEFT) | Gravity.CENTER_VERTICAL);
        int a = Math.round(zbg * 2.55f);
        int bg = 0;
        boolean game = bgc != null && bgc.matches("#[0-9A-Fa-f]{6}");
        if (game) { try { bg = Color.parseColor(bgc); } catch (Exception e) { game = false; } }
        if (game) {
            // "Theo màu game": a flat patch of the picture's own colour, square-cornered and edge to edge with the
            // text, like the computer draws it. (Soft fading edges were drawn by some TVs as a dark rim, so the
            // box looked like a button.)
            GradientDrawable zb = new GradientDrawable();
            zb.setColor(Color.argb(255, Color.red(bg), Color.green(bg), Color.blue(bg)));
            zb.setCornerRadius(dp(1));
            tv.setBackground(zb);
            int fg = Color.WHITE;
            try { if (fgc != null && fgc.matches("#[0-9A-Fa-f]{6}")) fg = Color.parseColor(fgc); } catch (Exception ignored) { }
            tv.setTextColor(fg);
            tv.setShadowLayer(0f, 0f, 0f, Color.TRANSPARENT);
        } else {
            GradientDrawable zb = new GradientDrawable();
            zb.setColor(Color.argb(a, 8, 9, 12));
            zb.setCornerRadius(dp(3));
            tv.setBackground(zb);
            tv.setTextColor(Color.WHITE);
            tv.setShadowLayer(3f, 0f, 1f, Color.BLACK);
        }
    }

    private static android.text.StaticLayout makeLayout(String t, android.text.TextPaint p, int w) {
        if (Build.VERSION.SDK_INT >= 23)
            return android.text.StaticLayout.Builder.obtain(t, 0, t.length(), p, w).setIncludePad(false)
                .setBreakStrategy(android.text.Layout.BREAK_STRATEGY_SIMPLE).setHyphenationFrequency(android.text.Layout.HYPHENATION_FREQUENCY_NONE).build();
        return new android.text.StaticLayout(t, p, w, android.text.Layout.Alignment.ALIGN_NORMAL, 1f, 0f, false);
    }

    /** The typeface picked on the computer, as close as Android TV's own fonts allow. */
    /* the same letters as on the computer: each font is bundled (latin + Vietnamese), the system font is the fallback */
    private final java.util.HashMap<String, Typeface> faces = new java.util.HashMap<>();
    private synchronized Typeface faceFor(String k) {
        if (k == null || !k.matches("[a-z]{2,12}")) k = "bevn";
        Typeface t = faces.get(k);
        if (t != null) return t;
        try { t = Typeface.createFromAsset(getAssets(), "fonts/" + k + ".ttf"); } catch (Exception e) { t = null; }
        if (t == null) {
            String fam = "sans-serif";
            if ("notoserif".equals(k)) fam = "serif";
            else if ("oswald".equals(k) || "barlow".equals(k)) fam = "sans-serif-condensed";
            t = Typeface.create(fam, Typeface.BOLD);
        }
        faces.put(k, t);
        return t;
    }

    /* the half-bold cut of a font (600, the weight the computer draws screen text in) when the app has it */
    private synchronized Typeface faceSemi(String k) {
        if (k == null || !k.matches("[a-z]{2,12}")) k = "bevn";
        String key = k + "sb";
        Typeface t = faces.get(key);
        if (t != null) return t;
        try { t = Typeface.createFromAsset(getAssets(), "fonts/" + key + ".ttf"); } catch (Exception e) { t = null; }
        if (t == null) t = faceFor(k);
        faces.put(key, t);
        return t;
    }

    private double[] cov = null;
    private int covBg = 0;
    private boolean covBand = false;   // "Dải nền che chữ gốc": a band across the whole screen   // the game's colour around the original subtitle (0: none): "Che chữ gốc" hides the English in it
    // the game's own subtitle when the Vietnamese does not cover it: the Vietnamese goes right above it
    private double[] abv = null;
    /* "Xóa chữ gốc, không nền" (26/12/2026): the English is hidden by the patches Hóng Sub sends (Erase), no band; covEw: how long
       each English row is (part of the screen's width). A line whose patch does not come stands without one, never on the band (27/12/2026, shop:
       "đang chọn xóa chữ nhưng vẫn bị hiện dải nền"): a short line whose English is gone already has none */
    private volatile boolean covEr = false;
    private int erNone = 0;
    private double[] covEw = null;
    private float[] barL = null, barR = null;
    private boolean er() { return covEr && cov != null; }
    /* the line exactly as Hóng Sub laid it out (27/12/2026): drawn by Lay in the place of the box, which stays as it is but unseen: it keeps the
       line's time, and is what shows when the band has to be used after all */
    private Lay layV = null;
    private volatile Lay.Set nextLay = null;
    private boolean layOn = false, lineUp = false, styleOld = false;   // lineUp: a line is up, by Lay or in the box; styleOld: the box was not laid out for it (its windows are left alone: moving them took most of the time of a line)
    /* the line stands as the app laid it out: over the patches (er), or with its black band */
    private boolean layGood() { return layOn && layV != null && (er() || layV.now() != null && layV.now().band != null && cov != null); }
    private void lineVis(boolean on) {
        lineUp = on;
        boolean lay = layGood();
        int v = on && !lay ? View.VISIBLE : View.GONE;
        if (v == View.VISIBLE && styleOld) { styleOld = false; applyStyle(); }
        if (box.getVisibility() != v) box.setVisibility(v);
        if (oldView != null && lay) oldView.setVisibility(View.GONE);
        if (layV == null) return;
        int w = on && lay ? View.VISIBLE : View.GONE;
        if (layV.getVisibility() != w) layV.setVisibility(w);
        if (w == View.VISIBLE && zoneLayer != null && zoneLayer.indexOfChild(layV) != zoneLayer.getChildCount() - 1) layV.bringToFront();
    }
    private static boolean hasBand(JSONObject j) { JSONObject l = j.optJSONObject("lay"); return l != null && l.has("bd"); }
    private Lay.Set layOf(JSONObject j) {
        JSONObject l = j.optJSONObject("lay");
        if (l == null || layV == null) return null;
        DisplayMetrics dm = new DisplayMetrics();
        try { wm.getDefaultDisplay().getRealMetrics(dm); } catch (Exception e) { return null; }
        return Lay.make(l, faceSemi(l.optString("f", prefs.font())), dm.widthPixels, dm.heightPixels);
    }
    private final Runnable erLook = () -> {
        if (!covEr || erase == null || erase.up() || erase.heard(3000) || !lineUp) return;
        if (erNone++ < 3 || erNone % 20 == 0) Diag.log("câu không có miếng che (chữ Anh đã tắt, hoặc chưa thấy nét chữ): " + erNone + " câu, vẫn không dùng dải nền");
    };
    /* the outline of the letters now in the box, once they have their place (before the frame is drawn, so the line never shows without it) */
    private void drawHalo() {
        if (box == null || layOn || !(box.getBackground() instanceof Halo)) return;
        try {
            long t = android.os.SystemClock.elapsedRealtime();
            ((Halo) box.getBackground()).bm = Erase.halo(viView, viView.getLeft() + viView.getTotalPaddingLeft(), viView.getTop() + viView.getTotalPaddingTop(), box.getWidth(), box.getHeight(), barL, barR);
            box.getBackground().invalidateSelf();
            haloMs = (int) (android.os.SystemClock.elapsedRealtime() - t);
        } catch (Throwable e) { Crash.note(this, e); }
    }
    private volatile int haloMs = 0;
    private boolean haloSoon = false;
    private void haloNext() {
        if (haloSoon || box == null) return;
        haloSoon = true;
        final android.view.ViewTreeObserver.OnPreDrawListener[] me = new android.view.ViewTreeObserver.OnPreDrawListener[1];
        me[0] = () -> { haloSoon = false; try { box.getViewTreeObserver().removeOnPreDrawListener(me[0]); } catch (Exception ignored) { } drawHalo(); return true; };
        box.getViewTreeObserver().addOnPreDrawListener(me[0]);
        box.invalidate();
    }
    /* a row a little shorter than its English gets a little room between its letters until it is as long; much shorter: the letters
       stay and the soft shadow goes on to both ends of the English */
    private float eraseRows(int screenW) {
        barL = barR = null;
        CharSequence t = viView.getText();
        if (t instanceof android.text.Spannable) for (Erase.Gap g : ((android.text.Spannable) t).getSpans(0, t.length(), Erase.Gap.class)) ((android.text.Spannable) t).removeSpan(g);
        if (!er() || covEw == null) return 0;
        String[] rows = t.toString().split("\n", -1);
        double mx = 0; for (double v : covEw) mx = Math.max(mx, v);
        barL = new float[rows.length]; barR = new float[rows.length];
        float need = 0; int at = 0;
        for (int i = 0; i < rows.length; i++) {
            float w = viView.getPaint().measureText(rows[i]), to = (float) ((covEw.length == rows.length ? covEw[i] : rows.length == 1 ? mx : 0) * screenW);
            int n = rows[i].length();
            if (n > 1 && w > 0 && to > w + 2) {
                if (to / w <= 1.1f) { if (t instanceof android.text.Spannable) ((android.text.Spannable) t).setSpan(new Erase.Gap((to - w) / n / viView.getTextSize()), at, at + n, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE); }
                else { float gap = to - w; barL[i] = "l".equals(covAl) ? 0 : "r".equals(covAl) ? gap : gap / 2; barR[i] = gap - barL[i]; }
                need = Math.max(need, to);
            }
            at += n + 1;
        }
        return need;
    }
    // "đè đúng chỗ từng dòng": over the original text itself, its alignment and its letter size (on a 1080-line screen)
    private boolean covSpot = false; private String covAl = "c"; private int covFs = 0;
    private double[] covReg = null;   // the translation area on the computer (x, width): the box stays inside it (14/12/2026)
    private double covXb = 0; private boolean covCaps = false;
    private double abvXb = 0; private boolean abvCaps = false;   // above the English: the English letters' own height   // the original letters' own height (part of the screen) and whether they are capitals   // the original subtitle's place (x, y, w, h as parts of the screen), or null

    private void applyStyle() {
        if (box == null) return;
        int size = prefs.textSize();
        viView.setTextSize(TypedValue.COMPLEX_UNIT_PX, size * unitPx());
        enView.setTextSize(TypedValue.COMPLEX_UNIT_PX, Math.max(14, size * 0.55f) * unitPx());
        int screenW = getResources().getDisplayMetrics().widthPixels;
        float w = prefs.width() / 100f;
        viView.setMaxWidth((int) (screenW * w));
        enView.setMaxWidth((int) (screenW * w));
        int col = Color.WHITE;
        try { col = Color.parseColor(prefs.color()); } catch (Exception ignored) { }
        viView.setTextColor(col);
        viView.setTypeface(faceFor(prefs.font()));
        GradientDrawable bgd = new GradientDrawable();
        bgd.setColor(Color.argb(Math.round(prefs.bg() * 2.55f), 8, 8, 10));
        bgd.setCornerRadius(dp(10));
        box.setBackground(bgd);
        if (cov != null) {
            // "Đè chữ Việt lên đúng chỗ phụ đề gốc": the box takes the original subtitle's place on the picture
            DisplayMetrics dm = new DisplayMetrics();
            wm.getDefaultDisplay().getRealMetrics(dm);
            lp.gravity = Gravity.TOP | Gravity.LEFT;
            // as wide as "Độ rộng khung phụ đề" says, centred on the original subtitle, with the chosen background
            int bw = Math.max(dp(120), (int) (prefs.width() / 100f * dm.widthPixels));
            int cx = (int) ((cov[0] + cov[2] / 2) * dm.widthPixels);
            lp.x = Math.max(0, Math.min(dm.widthPixels - bw, cx - bw / 2)); lp.y = (int) (cov[1] * dm.heightPixels);
            // "Độ cao khung nền": taller or flatter than the original line, centred on it
            lp.width = bw; lp.height = Math.max(dp(26), (int) (cov[3] * dm.heightPixels * prefs.boxH() / 100f));
            lp.y = Math.max(0, (int) ((cov[1] + cov[3] / 2) * dm.heightPixels) - lp.height / 2);
            viView.setMaxWidth(lp.width);
            if (covBand) {
                /* 24/12/2026 (shop: "kéo độ nền 100%", "làm mờ 4 viền, 2 viền 2 bên làm mờ nhiều, dải nền cân đối theo dòng chữ
                   hiện"): the band is black and as long as the lines it covers, solid over them and fading out on all four
                   sides, far more at the left and right, as the computer and the LG / Samsung TVs draw it (before: across the
                   whole screen, as dark as "Độ đậm nền sau chữ"). Here the box is still the original line's own; fitLines
                   knows the letters' size and puts the fading rims around it (bandRims) */
                if (er()) { viView.setShadowLayer(0f, 0f, 0f, Color.TRANSPARENT); box.setBackground(new Halo(0, 0)); }
                else { viView.setShadowLayer(4f, 0f, 1f, Color.BLACK); box.setBackground(new SoftPatch(Color.BLACK, 255, 0, 0, true)); }
            }
            if (!covBand) {
                /* "Che chữ gốc" (12/2026): no hard box. The TV's HDMI picture cannot be blurred by an app on Android TV, so the
                   English is covered by a patch in the game's own colour whose edges fade into the picture on all four sides
                   (opaque over the English, transparent at the rim), the Vietnamese with a dark outline on it */
                int px = Math.max(dp(14), lp.height * 60 / 100), py = Math.max(dp(8), lp.height * 35 / 100);
                lp.x = Math.max(0, lp.x - px); lp.width = Math.min(dm.widthPixels - lp.x, lp.width + px * 2);
                lp.y = Math.max(0, lp.y - py); lp.height = lp.height + py * 2;
                int col0 = covBg != 0 ? Color.rgb(Color.red(covBg), Color.green(covBg), Color.blue(covBg)) : Color.rgb(8, 8, 10);
                box.setBackground(new SoftPatch(col0, covBg != 0 ? 236 : Math.max(200, Math.round(prefs.bg() * 2.55f)), px, py));
                box.setPadding(px, py, px, py);
                viView.setShadowLayer(5f, 0f, 1f, Color.BLACK);
            }
            box.setGravity(Gravity.CENTER);
        } else {
            // "Độ rộng khung phụ đề": the box is exactly that share of the screen wide, centred
            lp.width = Math.max(dp(160), (int) (screenW * w)); lp.height = WindowManager.LayoutParams.WRAP_CONTENT; lp.x = 0; box.setGravity(Gravity.CENTER_HORIZONTAL);
            viView.setMaxWidth(lp.width); enView.setMaxWidth(lp.width);
            lp.gravity = (prefs.top() ? Gravity.TOP : Gravity.BOTTOM) | Gravity.CENTER_HORIZONTAL;
            lp.y = dp(prefs.top() ? 36 : 46);
            if (abv != null && !prefs.top()) {
                // right above the game's own (English) subtitle, centred on it: the two never run over each other
                DisplayMetrics dm = new DisplayMetrics();
                wm.getDefaultDisplay().getRealMetrics(dm);
                lp.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
                lp.y = Math.max(0, (int) ((1 - abv[1]) * dm.heightPixels) + dp(3));
                int cx = (int) ((abv[0] + abv[2] / 2) * dm.widthPixels);
                lp.x = Math.max(-(dm.widthPixels - lp.width) / 2, Math.min((dm.widthPixels - lp.width) / 2, cx - dm.widthPixels / 2));
            }
            float k = prefs.boxH() / 100f;
            box.setPadding(dp(22), (int) (dp(10) * k), dp(22), (int) (dp(abv != null && !prefs.top() ? 7 : 12) * k));   // above the English: little room under the last line, the English is right below
        }
        try { wm.updateViewLayout(box, lp); } catch (Exception ignored) { }
        fitLines();
        if (er()) { haloNext(); if (oldView != null && oldView.getVisibility() == View.VISIBLE) box.post(placeOld); }
    }

    /* "Cỡ chữ" as the computer draws it on its picture: one unit = the screen's height / 540, on every TV. Before, the
       TV's own "sp" was used: a TV with another screen density or a bigger font chosen in its settings showed other
       letter sizes than the computer (12/2026: "chênh lệch cỡ chữ") */
    private float unitPx() {
        DisplayMetrics dm = new DisplayMetrics();
        try { wm.getDefaultDisplay().getRealMetrics(dm); } catch (Exception e) { dm = getResources().getDisplayMetrics(); }
        return Math.max(1f, Math.min(dm.heightPixels, dm.widthPixels) / 540f);
    }

    /* "same lines as the original": no extra wrapping, the letters get smaller until the longest line fits */
    private void fitLines() {
        int size = prefs.textSize();
        boolean lm = prefs.lines() || (cov != null && covSpot);
        viView.setHorizontallyScrolling(false);   // never: with centred text it draws the words off screen
        viView.setTextSize(TypedValue.COMPLEX_UNIT_PX, size * unitPx());
        if (cov == null && abv != null && abvXb > 0 && !prefs.top()) {   // right above the English: as tall as its letters, "Cỡ chữ" 30 = the same
            DisplayMetrics dm = new DisplayMetrics();
            wm.getDefaultDisplay().getRealMetrics(dm);
            viView.setTextSize(TypedValue.COMPLEX_UNIT_PX, (float) (abvXb * dm.heightPixels) / letterRatio(abvCaps) * Math.max(0.4f, Math.min(2.5f, size / 30f)));
        }
        if (cov != null && covSpot && covFs > 0) {
            DisplayMetrics dm = new DisplayMetrics();
            wm.getDefaultDisplay().getRealMetrics(dm);
            // the original letters' size, made bigger or smaller by "Cỡ chữ" on the computer (28 there = 30 here = as the original)
            float k = Math.max(0.4f, Math.min(2.5f, size / 30f)), px = covFs * dm.heightPixels / 1080f;
            if (covXb > 0) {   // the letters as tall as the original's, measured with this TV's own font
                float r = letterRatio(covCaps), want = (float) (covXb * dm.heightPixels) / r;
                px = Math.max(px * 0.6f, Math.min(px * 1.5f, want));
            }
            viView.setTextSize(TypedValue.COMPLEX_UNIT_PX, px * k);
            float need = eraseRows(dm.widthPixels);
            for (String line : viView.getText().toString().split("\\n")) need = Math.max(need, viView.getPaint().measureText(line));
            int base = (int) (cov[2] * dm.widthPixels), maxW = (int) (prefs.width() / 100f * dm.widthPixels);
            // like the computer: inside the translation area; a line wider than that makes the letters smaller (fitLines below)
            int rL = covReg != null ? (int) (covReg[0] * dm.widthPixels) : 0, rW = covReg != null ? Math.max(base, Math.min(dm.widthPixels - rL, (int) (covReg[1] * dm.widthPixels))) : dm.widthPixels;
            if (covReg != null) maxW = rW;
            int bw = Math.max(base, Math.min(maxW, (int) need + dp(20)));
            int x = "l".equals(covAl) ? (int) (cov[0] * dm.widthPixels) : "r".equals(covAl) ? (int) ((cov[0] + cov[2]) * dm.widthPixels) - bw : (int) ((cov[0] + cov[2] / 2) * dm.widthPixels) - bw / 2;
            if (covReg != null) x = Math.max(rL, Math.min(rL + rW - bw, x));
            /* the soft patch of "Che chữ gốc": its fading rim lies outside the original text, not over it */
            if (covBand) {
                /* the band's fading rims: 6.4 letter sizes at the left and right (0.4 of them still solid), 0.78 above and
                   below (0.08 solid), the numbers of bandLook on the computer. Never more than the room to the nearer edge
                   of the screen, so the box is not pushed aside: the lines keep their place and their size */
                float f0 = px * k;
                int coreH = Math.max(dp(26), (int) (cov[3] * dm.heightPixels * prefs.boxH() / 100f)), coreT = (int) ((cov[1] + cov[3] / 2) * dm.heightPixels) - coreH / 2;
                if (er()) {   /* only room for the outline and the shadow round the letters */
                    int hx = Math.max(0, Math.min(Math.round(f0 * 0.5f), Math.min(x, dm.widthPixels - x - bw))), hy = Math.max(0, Math.min(Math.round(f0 * 0.45f), Math.min(coreT, dm.heightPixels - coreT - coreH)));
                    box.setBackground(new Halo(hx, hy));
                } else {
                int bandX = Math.max(0, Math.min(Math.round(f0 * 6.4f), Math.min(x, dm.widthPixels - x - bw)));
                int bandY = Math.max(0, Math.min(Math.round(f0 * 0.78f), Math.min(coreT, dm.heightPixels - coreT - coreH)));
                box.setBackground(new SoftPatch(Color.BLACK, 255, bandX, bandY, true)); }
            }
            android.graphics.drawable.Drawable bgp = box.getBackground();
            int rim = bgp instanceof SoftPatch ? ((SoftPatch) bgp).fx : 0, rimY = bgp instanceof SoftPatch ? ((SoftPatch) bgp).fy : 0;
            bw += rim * 2; x -= rim; lp.width = Math.min(dm.widthPixels, bw); lp.x = Math.max(0, Math.min(dm.widthPixels - lp.width, x));
            box.setGravity(("l".equals(covAl) ? Gravity.LEFT : "r".equals(covAl) ? Gravity.RIGHT : Gravity.CENTER_HORIZONTAL) | Gravity.CENTER_VERTICAL);
            box.setPadding(dp(6) + rim, dp(2) + rimY, dp(6) + rim, dp(2) + rimY);
            try { wm.updateViewLayout(box, lp); } catch (Exception ignored) { }
        }
        if (!lm) { coverHeight(); return; }
        int avail = (cov != null ? lp.width : (lp.width > 0 ? lp.width : getResources().getDisplayMetrics().widthPixels)) - box.getPaddingLeft() - box.getPaddingRight() - dp(4);
        if (avail <= 0) return;
        float widest = 0;
        for (String line : viView.getText().toString().split("\n")) widest = Math.max(widest, viView.getPaint().measureText(line));
        // too long for the original's lines: the words go on another line and the letters keep their size,
        // so every subtitle is the same size (they only get smaller if the box would cover almost half the screen)
        // the lines the phone/computer chose (the same as on its screen): a little smaller letters keep them as they are
        if (widest > avail && widest * 0.85f <= avail) {
            viView.setTextSize(TypedValue.COMPLEX_UNIT_PX, viView.getTextSize() * avail / widest * 0.98f);
            coverHeight();
            return;
        }
        if (widest > avail) {
            CharSequence t = viView.getText();
            if (t.toString().indexOf('\n') >= 0) viView.setText(t.toString().replace('\n', ' '));
            int sh = getResources().getDisplayMetrics().heightPixels;
            for (int i = 0; i < 12 && wrapLines(avail) * viView.getLineHeight() > sh * 0.42f && viView.getTextSize() > dp(9); i++)
                viView.setTextSize(TypedValue.COMPLEX_UNIT_PX, viView.getTextSize() * 0.9f);
        }
        coverHeight();
    }

    /* how tall this TV's font draws a lower-case "x" (or a capital "H"), as a part of the font size */
    private float letterRatio(boolean caps) {
        try {
            android.graphics.Paint p = new android.graphics.Paint(viView.getPaint());
            p.setTextSize(200f);
            android.graphics.Rect r = new android.graphics.Rect();
            p.getTextBounds(caps ? "H" : "x", 0, 1, r);
            float v = -r.top / 200f;
            if (v > 0.3f && v < 0.95f) return v;
        } catch (Exception ignored) { }
        return caps ? 0.72f : 0.53f;
    }

    /* how many lines the Vietnamese takes in this width (its own line breaks, plus words wrapped onto a new line) */
    private int wrapLines(int w) {
        String t = viView.getText().toString();
        if (w <= 0) return Math.max(1, t.split("\n").length);
        android.text.StaticLayout l = new android.text.StaticLayout(t, viView.getPaint(), w, android.text.Layout.Alignment.ALIGN_NORMAL, 1f, 0f, false);
        return Math.max(1, l.getLineCount());
    }

    /* over the original subtitle: the box is at least as tall as the Vietnamese lines (never cuts the letters), centred on the original */
    private void coverHeight() {
        if (cov == null || box == null) return;
        viView.setIncludeFontPadding(false);
        DisplayMetrics dm = new DisplayMetrics();
        wm.getDefaultDisplay().getRealMetrics(dm);
        int lines = Math.max(1, wrapLines(lp.width > 0 ? lp.width - box.getPaddingLeft() - box.getPaddingRight() - dp(4) : 0));
        int need = (int) (lines * viView.getLineHeight() * 1.08f) + box.getPaddingTop() + box.getPaddingBottom() + (enView.getVisibility() == View.VISIBLE ? (int) (enView.getLineHeight() * 1.3f) : 0);
        int rimY = box.getBackground() instanceof SoftPatch ? ((SoftPatch) box.getBackground()).fy * 2 : 0;   /* the soft patch's fading rim lies above and below the original line */
        int want = Math.max((int) (cov[3] * dm.heightPixels * prefs.boxH() / 100f) + rimY, need);
        if (want != lp.height) {
            lp.height = Math.max(dp(26), want);
            lp.y = Math.max(0, Math.min(dm.heightPixels - lp.height, (int) ((cov[1] + cov[3] / 2) * dm.heightPixels) - lp.height / 2));
            try { wm.updateViewLayout(box, lp); } catch (Exception ignored) { }
        }
    }

    /* several people talking at once: the colour of each line (the game's own colour of that person's words) */
    private volatile JSONArray lineCols = null;
    // the colour of each line's "Name:" and of the speaker's name: only the name, the words keep the subtitle colour
    private volatile JSONArray nameCols = null;
    private volatile String whoCol = "";
    // only this part is read aloud (the new line); the line before, kept above in grey, is not read again (6/12/2026)
    private volatile String spkTxt = null;
    private static boolean okCol(String c) { return c != null && c.matches("#[0-9A-Fa-f]{6}"); }

    private void showLine(String who, String vi0, String en, long holdMs, boolean speakIt) {
        final JSONArray lc = lineCols, nc = nameCols; final String wc = whoCol, sp = spkTxt; final Lay.Set laid = nextLay; nextLay = null; lineCols = null; nameCols = null; whoCol = ""; spkTxt = null;
        final JSONArray vku = lineVku; lineVku = null;   // kept with its own line
        final String[] all = vi0.split("\n", -1);
        final int nOld = oldRows > 0 && oldRows < all.length ? oldRows : 0; oldRows = 0;
        final String vi = nOld > 0 ? android.text.TextUtils.join("\n", java.util.Arrays.copyOfRange(all, nOld, all.length)) : vi0;
        safePost(() -> {
            if (box == null) return;
            if (oldView != null) {
                SpannableStringBuilder so = new SpannableStringBuilder();
                int base = Color.WHITE;
                try { base = Color.parseColor(prefs.color()); } catch (Exception ignored) { }
                for (int i = 0; i < nOld; i++) {
                    if (i > 0) so.append("\n");
                    int p = so.length();
                    so.append(all[i]);
                    String c = lc != null && i < lc.length() ? lc.optString(i, "") : "", n = nc != null && i < nc.length() ? nc.optString(i, "") : "";
                    so.setSpan(new ForegroundColorSpan(okCol(c) ? Color.parseColor(c) : dark(base)), p, so.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
                    int q = all[i].indexOf(": ");
                    if (okCol(n) && q > 0 && q <= 40) so.setSpan(new ForegroundColorSpan(dark(Color.parseColor(n))), p, p + q + 1, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
                }
                oldView.setText(so);
                if (nOld == 0) oldView.setVisibility(View.GONE);
            }
            SpannableStringBuilder sb = new SpannableStringBuilder();
            if (who != null && !who.isEmpty()) {
                sb.append(who).append(": ");
                sb.setSpan(new ForegroundColorSpan(okCol(wc) ? Color.parseColor(wc) : Color.rgb(255, 196, 0)), 0, sb.length() - 1, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            }
            int at = sb.length();
            sb.append(vi);
            if (lc != null || nc != null) {
                String[] ls = vi.split("\n", -1);
                int p = at;
                for (int i = 0; i < ls.length; i++) {
                    String c = lc != null && i + nOld < lc.length() ? lc.optString(i + nOld, "") : "";
                    String n = nc != null && i + nOld < nc.length() ? nc.optString(i + nOld, "") : "";
                    if (okCol(c)) sb.setSpan(new ForegroundColorSpan(Color.parseColor(c)), p, p + ls[i].length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
                    else if (okCol(n)) { int k = ls[i].indexOf(": "); if (k > 0 && k <= 40) sb.setSpan(new ForegroundColorSpan(Color.parseColor(n)), p, p + k + 1, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE); }
                    p += ls[i].length() + 1;
                }
            }
            viView.setText(sb, TextView.BufferType.SPANNABLE);
            if (erase != null) erase.want(covEr && cov != null);
            layOn = laid != null; if (layV != null) layV.put(laid);
            main.removeCallbacks(erLook); if (covEr) main.postDelayed(erLook, 1500);
            if (laid == null && (styleOld || covBand && cov != null && (box.getBackground() instanceof Halo) != er())) { styleOld = false; applyStyle(); }   // the line before had to use the band, or was drawn by Lay
            boolean en1 = prefs.showEn() && en != null && !en.isEmpty();
            enView.setText(en1 ? en : "");
            enView.setVisibility(en1 ? View.VISIBLE : View.GONE);
            if (laid == null) { fitLines(); if (er()) haloNext(); } else styleOld = true;
            lineVis(true);
            if (nOld > 0 && laid == null) { box.post(placeOld); main.postDelayed(placeOld, 60); }   // once the newest line has its place
            final long sidNow = subSid;
            (laid != null ? layV : box).post(() -> Diag.drew = drewNow(sidNow));   // after the layout: what is really on the screen
            main.removeCallbacks(hideRunnable);
            main.postDelayed(hideRunnable, holdMs);
            if (speakIt) ttsRead(sp != null ? sp : vi, "line" + (++ttsSeq), true, vku);
        });
    }

    /** the subtitle as it stands on the screen, for Hóng Sub to compare with what it sent: colour, letter size, place */
    private String drewNow(long sid) {
        try {
            int[] xy = new int[2];
            box.getLocationOnScreen(xy);
            android.util.DisplayMetrics m = getResources().getDisplayMetrics();
            Lay.Set q = layGood() ? layV.now() : null;
            if (q != null && q.f.length == 0) return "ve sid " + sid + " chưa có chữ, chỉ che chữ gốc";
            if (q != null) return "ve sid " + sid + " mau " + prefs.color().toLowerCase(java.util.Locale.US) + " co " + Math.round(q.f[q.f.length - 1]) + "px o " + q.l + "," + q.tp + " " + (q.r - q.l) + "x" + (q.b - q.tp) + " theo app, viền " + q.ms + " ms, man " + m.widthPixels + "x" + m.heightPixels;
            return "ve sid " + sid + " mau " + String.format(java.util.Locale.US, "#%06x", viView.getCurrentTextColor() & 0xFFFFFF) + " co " + Math.round(viView.getTextSize())
                    + "px o " + xy[0] + "," + xy[1] + " " + box.getWidth() + "x" + box.getHeight() + " dong " + viView.getLineCount() + " man " + m.widthPixels + "x" + m.heightPixels;
        } catch (Throwable e) { return ""; }
    }

    /* Hóng Sub on the computer says "still here" every 10 s while area boxes are on the TV (hb). When that stops
       (Hóng Sub closed, computer asleep, network gone) the boxes go away by themselves instead of staying for minutes. */
    private volatile long pcAt = 0;
    private volatile boolean hbOn = false;
    private static final long PC_QUIET_MS = 32000;
    private final Runnable watch = new Runnable() {
        @Override public void run() {
            if (hbOn && !zoneViews.isEmpty() && android.os.SystemClock.elapsedRealtime() - pcAt > PC_QUIET_MS) zonesClear();
            ttsIdle();
            main.postDelayed(this, 4000);
        }
    };

    /* What the computer says should be on the TV now (every few seconds while something is up): a subtitle the
       computer no longer shows, or a screen-text box past the computer's count, comes off. A taking-off message lost on
       the way no longer leaves old Vietnamese on the TV. */
    private volatile long subSid = 0, subAt = 0;
    /* 7/12/2026 (the shop's test, two devices on one TV): who sent the line that is up (each run of the app counts its
       lines from 1), and the words of that line (the same line come again after its id left the list of 400 is not
       shown and read a second time: "đọc 2 lần") */
    private volatile String subSnd = "", subVi = "";
    private final java.util.HashMap<String, long[]> sndLast = new java.util.HashMap<>();   // each sender's last line number and when
    private boolean sameSnd(JSONObject j) { String sd = j.optString("snd", ""); return sd.isEmpty() || subSnd.isEmpty() || sd.equals(subSnd); }
    private volatile boolean subCleared = false;
    private void syncState(JSONObject j) {
        if (j.has("sv") && sameSnd(j) && j.optInt("sv", 1) == 0 && j.optLong("sid", 0) >= subSid
                && android.os.SystemClock.elapsedRealtime() - subAt > 1200) { main.removeCallbacks(hideRunnable); safePost(hideRunnable); }
        /* 7/12/2026 ("mất câu trên tivi"): a line stayed on the game's screen longer than the TV's own timer (4.5 s for a
           short line): the TV took it off while the English was still there. While the computer says this very line is
           still up, the TV keeps it (and puts it back if its timer took it off) */
        if (j.has("sv") && sameSnd(j) && j.optInt("sv", 0) == 1 && subSid > 0 && j.optLong("sid", -1) == subSid && !subCleared) {
            main.removeCallbacks(hideRunnable); main.postDelayed(hideRunnable, 9000);
            safePost(() -> { if (box != null && !lineUp && viView != null && viView.length() > 0) { lineVis(true); if (erase != null) { erase.want(covEr && cov != null); erase.again(); } box.post(placeOld); } });
        }
        if (j.has("fsn")) {
            final int n = j.optInt("fsn", 0);
            safePost(() -> {
                java.util.List<String> off = new java.util.ArrayList<>();
                for (String id : zoneViews.keySet()) if (id.startsWith("fs_")) { try { if (Integer.parseInt(id.substring(3)) >= n) off.add(id); } catch (Exception e) {} }
                for (String id : off) { android.view.View v = zoneViews.remove(id); if (v != null && zoneLayer != null) zoneLayer.removeView(v); Runnable r = zoneOff.remove(id); if (r != null) main.removeCallbacks(r); }
            });
        }
    }

    /* while a menu's list rolls in the game Hóng Sub has the texts hidden (27/12/2026): the Vietnamese would stand on other rows; when it stands
       still they get their new places and are shown again. Never longer than 3 s without a word */
    private boolean zonesHid = false;
    private final Runnable zonesBack = () -> zonesHide(false);
    private void zonesHide(boolean on) {
        zonesHid = on;
        main.removeCallbacks(zonesBack);
        if (on) main.postDelayed(zonesBack, 3000);
        for (View v : zoneViews.values()) v.setVisibility(on ? View.INVISIBLE : View.VISIBLE);
    }

    /** every area box off the TV (on the main thread) */
    private void zonesClear() {
        safePost(() -> {
            for (Runnable r : zoneOff.values()) main.removeCallbacks(r);
            zoneOff.clear();
            if (zoneLayer != null) for (View v : zoneViews.values()) zoneLayer.removeView(v);   // the line and its patch lie in the same layer: they stay
            zoneViews.clear(); zoneMem.clear(); Diag.boxes = 0;
        });
    }

    /** one message from the computer (through honggame.store or straight over the home network) */
    void handle(JSONObject j) {
        try { handleOne(j); } catch (Throwable e) { Crash.note(this, e); }
    }

    private void handleOne(JSONObject j) {
        pcAt = android.os.SystemClock.elapsedRealtime();
        if (j.has("hb")) hbOn = true;
        Diag.quiet(this, j);
        String mid = j.optString("mid", "");
        boolean img = !j.optString("zimg", "").isEmpty();   // a box as the computer drew it (home network only)
        if (!mid.isEmpty()) {
            synchronized (mids) {
                // the copy through honggame.store (text only) may come first: the picture of the same box still
                // replaces it, and a text copy after the picture is dropped
                if (mids.contains(mid)) { if (!img || midsImg.contains(mid)) { Diag.dup++; return; } }
                else { mids.add(mid); if (mids.size() > 400) mids.poll(); }   // 60 went by in under a minute with the screen text on (905 messages in 12 min): the copy through honggame.store came after its id was gone
                if (img) { midsImg.add(mid); if (midsImg.size() > 400) midsImg.poll(); }
            }
        }
        if (j.optString("kind", "").equals("er")) { if (erase != null) erase.take(j); return; }   // the patch over the English letters: nothing else is in it
        final String vi = j.optString("vi", "");
        // text size and position chosen on the computer
        int size = j.optInt("size", 0);
        String pos = j.optString("pos", "");
        boolean changed = false;
        if (size >= 10 && size != prefs.textSize()) { prefs.textSize(size); changed = true; }
        if (j.has("hgt") && !j.optString("kind", "").equals("zone")) { int hg = j.optInt("hgt", 100); if (hg >= 40 && hg <= 300 && hg != prefs.boxH()) { prefs.boxH(hg); changed = true; } }
        if (j.has("lm") && j.optBoolean("lm", true) != prefs.lines()) { prefs.lines(j.optBoolean("lm", true)); changed = true; }
        if (j.has("sen") && j.optBoolean("sen", false) != prefs.showEn()) { prefs.showEn(j.optBoolean("sen", false)); }   // English line: set on the computer
        final boolean zn = j.optString("kind", "").equals("zone");   // a box of the screen text says nothing about the subtitle (27/12/2026: it came with "band" and without "erase", so each new mission or menu text put the line that was up back on the black band)
        if (j.has("cov") && !zn) {
            JSONObject c = j.optJSONObject("cov");
            double[] nc = c != null && c.optDouble("w", 0) > 0.02 && c.optDouble("h", 0) > 0.02
                    ? new double[]{c.optDouble("x", 0), c.optDouble("y", 0), c.optDouble("w", 0), c.optDouble("h", 0)} : null;
            if (!java.util.Arrays.equals(nc, cov)) { cov = nc; changed = true; }
            boolean sp = nc != null && j.optInt("cspot", 0) == 1; String al = j.optString("cal", "c"); int fs = j.optInt("cfs", 0);
            double xb = j.optDouble("cxb", 0); if (!(xb > 0 && xb < 0.3)) xb = 0; boolean cp = j.optInt("ccap", 0) == 1;
            if (sp != covSpot || !al.equals(covAl) || fs != covFs || xb != covXb || cp != covCaps) { covSpot = sp; covAl = al; covFs = fs; covXb = xb; covCaps = cp; changed = true; }
            org.json.JSONArray rga = nc != null ? j.optJSONArray("creg") : null;
            double[] rg = rga != null && rga.length() >= 2 && rga.optDouble(1, 0) > 0.05 ? new double[]{Math.max(0, rga.optDouble(0, 0)), Math.min(1, rga.optDouble(1, 0))} : null;
            if (!java.util.Arrays.equals(rg, covReg)) { covReg = rg; changed = true; }
            int gb = 0; String cb = j.optString("cbg", ""); if (cb.matches("^#[0-9A-Fa-f]{6}$")) { try { gb = Color.parseColor(cb); } catch (Exception ignored) { } }
            if (gb != covBg) { covBg = gb; changed = true; }
            boolean bn = nc != null && j.optInt("cband", 0) == 1; if (bn != covBand) { covBand = bn; changed = true; }
            boolean en2 = bn && j.optInt("cer", 0) == 1; if (en2 != covEr) { covEr = en2; changed = true; if (!en2 && erase != null) erase.want(false); }
            JSONArray ea = en2 ? j.optJSONArray("cew") : null; double[] ew = null;
            if (ea != null && ea.length() > 0) { ew = new double[ea.length()]; for (int i = 0; i < ew.length; i++) ew[i] = ea.optDouble(i, 0); }
            if (!java.util.Arrays.equals(ew, covEw)) { covEw = ew; changed = true; }
        }
        if (j.has("abv") && !zn) {
            JSONObject c = j.optJSONObject("abv");
            double[] na = c != null && c.optDouble("w", 0) > 0.02 && c.optDouble("y", 0) > 0.1
                    ? new double[]{c.optDouble("x", 0), c.optDouble("y", 0), c.optDouble("w", 0), c.optDouble("h", 0)} : null;
            // small moves of the found lines do not move the box (it would jump with every line)
            boolean far = na == null || abv == null || Math.abs(na[1] - abv[1]) > 0.015 || Math.abs((na[0] + na[2] / 2) - (abv[0] + abv[2] / 2)) > 0.03;
            if (far && !java.util.Arrays.equals(na, abv)) { abv = na; changed = true; }
            double ax = na != null ? j.optDouble("axb", 0) : 0; if (!(ax > 0 && ax < 0.3)) ax = 0; boolean ac = j.optInt("acap", 0) == 1;
            if (Math.abs(ax - abvXb) > 0.0008 || ac != abvCaps) { abvXb = ax; abvCaps = ac; changed = true; }
        }
        int pb = Updater.build(j.optString("appv", ""));
        if (pb > pcBuild) {
            pcBuild = pb;
            if (pb > Updater.build(Updater.current(this))) {
                Updater.check(this, false, 30 * 60 * 1000L, (t, busy) -> { if (!busy && t.startsWith("Có bản")) showLine("Hóng Sub", t, "", 8000, false); });
            }
        }
        String fk = j.optString("font", "");
        if (fk.matches("[a-z]{2,12}") && !fk.equals(prefs.font())) { prefs.font(fk); changed = true; }
        String col = j.optString("col", "");
        if (!zn && col.matches("#[0-9A-Fa-f]{6}") && !col.equalsIgnoreCase(prefs.color())) { prefs.color(col); changed = true; }
        if (j.has("bg") && !zn) { int b = j.optInt("bg", -1); if (b >= 0 && b <= 100 && b != prefs.bg()) { prefs.bg(b); changed = true; } }
        if (j.has("vol")) { int v = j.optInt("vol", 150); if (v >= 30 && v <= 300) setVol(v / 100f); }
        if (j.has("rt")) { double rt = j.optDouble("rt", 0); if (rt >= 0.5 && rt <= 3) ttsBase = (float) Math.max(0.8, Math.min(3.0, rt * 1.2 / 1.1)); }
        if (j.has("wid") && !zn) { int w = j.optInt("wid", 0); if (w >= 20 && w <= 100 && w != prefs.width()) { prefs.width(w); changed = true; } }
        if (pos.equals("top") && !prefs.top()) { prefs.top(true); changed = true; }
        if (pos.equals("bottom") && prefs.top()) { prefs.top(false); changed = true; }
        if (changed) { if ((covEr || hasBand(j)) && cov != null && j.has("lay")) safePost(() -> { styleOld = true; }); else safePost(() -> { styleOld = false; applyStyle(); if (layOn) lineVis(lineUp); }); }   // laid out by Hóng Sub: the box waits until it is needed
        String kind = j.optString("kind", "sub");
        // Hóng Sub on the computer says whether the TV reads aloud (off, or read on the computer instead)
        // "Đọc phụ đề" turned off on the computer (rd:false) always wins
        boolean pcOff = j.has("rd") && !j.optBoolean("rd", true);
        // a message without the reading flag (an older computer, a copy that did not fit through honggame.store): while
        // the computer is sending its own voice ("say" in the last minute), the TV's voice stays quiet
        boolean clipLive = android.os.SystemClock.elapsedRealtime() - sayAt < 60000;
        boolean read = !pcOff && !j.optBoolean("pcv", false) && (j.has("speak") ? j.optBoolean("speak", false) : (prefs.speak() && !clipLive));
        // an area translation or a notice never cuts the line being read; only a subtitle or a setting change does
        boolean stops = pcOff || (j.has("speak") && !read && kind.equals("ctl"));   // 6/12/2026: a line shown but not read (the same line again, a box of several people redrawn) no longer cuts the line being read
        if (stops) ttsStop();
        if (read && j.has("speak") && !kind.equals("zone")) safePost(this::ttsOpen);   // this TV reads aloud: the voice is opened now, before the first line
        if (pcOff) clipStop();
        if (kind.equals("say")) {   // only the sound of a line, in the voice chosen on the computer
            sayAt = android.os.SystemClock.elapsedRealtime();
            ttsStop();   // the TV's own voice never reads over it
            if (!pcOff) clipAdd(j.optString("aud", ""), j.optString("mime", "audio/wav"), (float) Math.max(0.5, Math.min(2.5, j.optDouble("rate", 1))));
            return;
        }
        if (kind.equals("ctl") && (covEr || hasBand(j)) && j.has("lay") && j.optLong("lsid", -1) == subSid && sameSnd(j)) {   // the line that is up got another place or look
            final Lay.Set ns = layOf(j);
            if (ns != null) safePost(() -> { if (layV != null && (layV.now() == null || !ns.key.equals(layV.now().key))) { layOn = true; layV.put(ns); lineVis(lineUp); } });
        }
        if (kind.equals("hello") || kind.equals("ctl") || kind.equals("alive")) { /* nothing to show */ }
        else if (kind.equals("hb")) { syncState(j); }   // "still here", with what should be on the TV now
        else if (kind.equals("clr")) {
            /* 7/12/2026: the "take off" of the line before can come after the next line (two ways at once, the home
               network and honggame.store, in no set order): it took the new line off. It says which line it is for */
            long cs = j.optLong("sid", -1), ago = android.os.SystemClock.elapsedRealtime() - subAt;
            boolean stale = !sameSnd(j) || (cs >= 0 ? cs < subSid : ago < 700);   // another device's "take off" never takes this line off
            if (!stale) { subCleared = true; main.removeCallbacks(hideRunnable); safePost(hideRunnable); } else Diag.dup++;
        }   // the game's own subtitle is gone: so is the Vietnamese
        else if (kind.equals("zone") && j.optInt("zclr", 0) == 1) zonesClear();   // Hóng Sub stopped: every area box off
        else if (kind.equals("zone") && j.has("zhid")) { final boolean hid = j.optInt("zhid", 0) == 1; safePost(() -> zonesHide(hid)); }   // a list rolls: hidden until it stands
        else if (kind.equals("zone")) {
            zoneShow(j, vi);   // read aloud only when the area asks for it on the computer
            Diag.boxes = zoneViews.size();
            if (!vi.isEmpty() && read) safePost(() -> ttsRead(vi.replace("\n", ". ").replace("●", ""), "zone" + (++ttsSeq), false, null));
        }
        else if (kind.equals("notice")) {
            // a message from Hóng Sub on the computer (app opened, PS5 waking...): shown, not read aloud
            if (!vi.isEmpty()) showLine(j.optString("who", "Hóng Sub"), vi, "", 6000, false);
        }
        else if (!vi.isEmpty()) {
            boolean again = false;
            if (j.has("sid")) {
                long ns = j.optLong("sid", 0); boolean same = sameSnd(j);
                if (same && ns > 0 && ns < subSid && subSid - ns < 40 && android.os.SystemClock.elapsedRealtime() - subAt < 20000) { Diag.dup++; return; }   // an older line arriving late
                long[] mine = sndLast.get(j.optString("snd", ""));
                if (!same && mine != null && ns > 0 && ns < mine[0] && mine[0] - ns < 40 && android.os.SystemClock.elapsedRealtime() - mine[1] < 20000) { Diag.dup++; return; }   // the same, from a device whose line is not the one up
                if (same && ns > 0 && ns == subSid && android.os.SystemClock.elapsedRealtime() - subAt < 30000) {
                    if (vi.equals(subVi)) { Diag.dup++; return; }   // this very line again: not shown nor read a second time
                    again = true;   // the same line with better words: shown, not read again
                }
                subSid = ns; String sd = j.optString("snd", "");
                if (!sd.isEmpty()) { subSnd = sd; if (sndLast.size() > 20) sndLast.clear(); sndLast.put(sd, new long[]{ns, android.os.SystemClock.elapsedRealtime()}); }
            }
            subVi = vi;
            subCleared = false;
            Diag.subs++;
            subAt = android.os.SystemClock.elapsedRealtime();
            long hold = Math.max(4500, Math.min(12000, vi.length() * 110L));
            oldRows = j.optInt("dl", 0);
            nextLay = covEr || hasBand(j) ? layOf(j) : null;
            lineVku = j.optJSONArray("vku");
            lineCols = j.optJSONArray("lc"); nameCols = j.optJSONArray("nc"); whoCol = j.optString("wc", "");
            spkTxt = j.has("spk") ? j.optString("spk", "") : null; boolean rd = read && !again && !(spkTxt != null && spkTxt.isEmpty());
            if (covEr && cov != null && erase != null) erase.want(true);   // now, not when the screen's thread gets to the line: its strokes come right behind it and were left out (27/12/2026)
            showLine(j.optString("who", ""), vi, j.optString("en", ""), hold, rd);
        }
    }

    /** tells the computer that this TV is on: Hóng Sub on the computer then wakes the PS5 and answers */
    private void hello() { tell("hello", ""); }

    /* "still listening" every 30 s on the TV's own room: Hóng Sub on the computer knows the TV app is on (and gets a crash report) */
    private long aliveAt = 0;
    private void alive() {
        long now = android.os.SystemClock.elapsedRealtime();
        if (now - aliveAt < 30000) return;
        aliveAt = now;
        tell("alive", Crash.take(this));
    }

    /* the new relay: lines come over one WebSocket; honggame.store only while it is down */
    private final NrRelay nr = new NrRelay(it -> { Diag.rxNr++; handle(unpack(it)); });
    private int tells = 0;

    private void tell(String kind, String crash) {
        if (Diag.still()) crash = null;   // "Không gửi" on the iPhone
        boolean viaNr = false;
        try {
            nr.sync(prefs.code());
            JSONObject x = new JSONObject().put("ip", LanServer.ip());
            if (crash != null && !crash.isEmpty()) x.put("crash", crash.length() > 380 ? crash.substring(0, 380) : crash);
            x.put("er", 5).put("model", android.os.Build.MANUFACTURER + " " + android.os.Build.MODEL).put("low", Erase.low).put("hdr", Erase.hdr(this)); x.put("tl", Diag.out(crash != null && !crash.isEmpty() ? 420 : 800));   // what the TV drew and received, for Hóng Sub's report
            viaNr = nr.tell(new JSONObject().put("kind", kind).put("vi", "tv " + Updater.current(this)).put("en", pack(x)));
        } catch (Exception ignored) { }
        /* honggame.store too, for a computer still on an older Hóng Sub: every hello, every other alive */
        if (viaNr && !"hello".equals(kind) && (tells++ % 2) != 0) return;
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(Prefs.RELAY.replace("pull?room=", "push")).openConnection();
            c.setConnectTimeout(5000); c.setReadTimeout(5000); c.setDoOutput(true); c.setRequestMethod("POST");
            c.setRequestProperty("Content-Type", "application/json; charset=utf-8");
            JSONObject x = new JSONObject().put("ip", LanServer.ip());
            if (crash != null && !crash.isEmpty()) x.put("crash", crash.length() > 380 ? crash.substring(0, 380) : crash);
            else x.put("tl", Diag.out(240));   // honggame.store keeps 600 letters of this
            JSONObject o = new JSONObject().put("room", prefs.code() + "T").put("kind", kind).put("vi", "tv " + Updater.current(this)).put("en", pack(x));
            String body = o.toString();
            try (java.io.OutputStream os = c.getOutputStream()) { os.write(body.getBytes(StandardCharsets.UTF_8)); }
            c.getResponseCode(); c.disconnect();
        } catch (Exception ignored) { }
    }

    /* new builds: a look every 6 hours, and right away when the computer runs a newer Hóng Sub than this TV app */
    private final Runnable updLook = new Runnable() {
        @Override public void run() {
            Updater.check(OverlayService.this, false, 60 * 60 * 1000L, null);
            main.postDelayed(this, 6 * 60 * 60 * 1000L);
        }
    };
    private int pcBuild = 0;

    private void startPolling() {
        main.removeCallbacks(updLook);
        main.postDelayed(updLook, 90 * 1000L);
        polling = true;
        poller = new Thread(() -> {
            aliveAt = android.os.SystemClock.elapsedRealtime();
            String cr = Crash.take(this);
            if (cr.isEmpty()) hello(); else tell("hello", cr);
            long lastSeq = -1;
            while (polling) {
                long wait = POLL_MS;
                alive();
                nr.sync(prefs.code());
                if (nr.listening()) {   /* the WebSocket brings every line: nothing to ask */
                    lastSeq = -1;
                    try { Thread.sleep(1500); } catch (InterruptedException ie) { nr.close(); return; }
                    continue;
                }
                try {
                    JSONObject j = fetch(Prefs.RELAY + prefs.code() + (lastSeq >= 0 ? "&since=" + lastSeq : "") + "&t=" + System.currentTimeMillis());
                    long seq = j.optLong("seq", 0);
                    Link.relayOkAt = Link.now();
                    if (lastSeq >= 0 && seq != lastSeq) Link.relayAt = Link.now();
                    if (lastSeq < 0) {
                        lastSeq = seq; // ignore whatever was there before this TV started listening
                    } else if (seq != lastSeq) {
                        // newer servers list every message after the last one seen: a subtitle and an area sent together both show
                        JSONArray items = j.optJSONArray("items");
                        if (items != null && items.length() > 0) {
                            for (int i = 0; i < items.length(); i++) {
                                JSONObject it = items.optJSONObject(i);
                                if (it != null && it.optLong("seq", 0) > lastSeq) { Diag.rxWeb++; handle(unpack(it)); }
                            }
                        } else { Diag.rxWeb++; handle(unpack(j)); }
                        lastSeq = seq;
                    }
                } catch (Exception e) {
                    Link.relayErrAt = Link.now();
                    wait = 2000;
                }
                try { Thread.sleep(wait); } catch (InterruptedException ie) { return; }
            }
        }, "hongsub-poll");
        poller.start();
    }

    /* honggame.store keeps only vi, en, who, size, pos, kind and mid: the computer packs the rest of a message into
       "en" as HSX1:<base64 JSON> (place over the original, colours, font, area boxes, heartbeat...) */
    static JSONObject unpack(JSONObject j) {
        String en = j.optString("en", "");
        if (!en.startsWith("HSX1:")) return j;
        try {
            JSONObject x = new JSONObject(new String(android.util.Base64.decode(en.substring(5), android.util.Base64.DEFAULT), "UTF-8"));
            j.put("en", x.optString("en", "")); x.remove("en");
            String k = x.optString("k", ""); if (!k.isEmpty()) { j.put("kind", k); x.remove("k"); }
            java.util.Iterator<String> it = x.keys();
            while (it.hasNext()) { String key = it.next(); j.put(key, x.get(key)); }
        } catch (Exception e) { try { j.put("en", ""); } catch (Exception ignored) { } }
        return j;
    }

    static String pack(JSONObject x) {
        try { return "HSX1:" + android.util.Base64.encodeToString(x.toString().getBytes("UTF-8"), android.util.Base64.NO_WRAP); } catch (Exception e) { return ""; }
    }

    private static JSONObject fetch(String url) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(5000);
        c.setReadTimeout(5000);
        c.setUseCaches(false);
        c.setRequestProperty("Cache-Control", "no-cache");
        try {
            if (c.getResponseCode() != 200) throw new Exception("HTTP " + c.getResponseCode());
            StringBuilder sb = new StringBuilder();
            try (BufferedReader r = new BufferedReader(new InputStreamReader(c.getInputStream(), StandardCharsets.UTF_8))) {
                String line;
                while ((line = r.readLine()) != null) sb.append(line);
            }
            return new JSONObject(sb.toString());
        } finally {
            c.disconnect();
        }
    }

    /** a patch of one colour, opaque inside, fading to nothing over the last fx / fy pixels on every side */
    static class SoftPatch extends android.graphics.drawable.Drawable {
        private final int col, alpha;
        final int fx, fy;
        private final boolean band;   // the black band of "Dải nền che chữ gốc": an S curve out to the left and right
        private final android.graphics.Paint p = new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG);
        private final android.graphics.Paint m = new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG);
        SoftPatch(int col, int alpha, int fx, int fy) { this(col, alpha, fx, fy, false); }
        SoftPatch(int col, int alpha, int fx, int fy, boolean band) { this.col = col; this.alpha = alpha; this.fx = fx; this.fy = fy; this.band = band;
            m.setXfermode(new android.graphics.PorterDuffXfermode(android.graphics.PorterDuff.Mode.DST_IN)); }
        @Override public void draw(android.graphics.Canvas c) {
            android.graphics.Rect b = getBounds(); float w = b.width(), h = b.height(); if (w < 2 || h < 2) return;
            int solid = Color.argb(alpha, Color.red(col), Color.green(col), Color.blue(col)), none = Color.argb(0, Color.red(col), Color.green(col), Color.blue(col));
            float ax = Math.min(0.45f, fx / w), ay = Math.min(0.45f, fy / h);
            int sc = c.saveLayer(b.left, b.top, b.right, b.bottom, null);
            if (band) {
                /* the band (24/12/2026): the rim is 6.4 letter sizes wide, the fade takes 6 of them (0.16, 0.5, 0.84 of the
                   colour at a quarter, half and three quarters of the way), the last 0.4 next to the lines is solid; above and
                   below the fade takes 0.7 of the 0.78 */
                int r0 = Color.red(col), g0 = Color.green(col), b0 = Color.blue(col);
                int c1 = Color.argb(Math.round(alpha * 0.16f), r0, g0, b0), c2 = Color.argb(Math.round(alpha * 0.5f), r0, g0, b0), c3 = Color.argb(Math.round(alpha * 0.84f), r0, g0, b0);
                float e = ax * 0.9375f, ey = ay * 0.897f;
                if (e <= 0.0005f) { p.setShader(null); p.setColor(solid); }
                else p.setShader(new android.graphics.LinearGradient(b.left, 0, b.right, 0, new int[]{none, c1, c2, c3, solid, solid, c3, c2, c1, none},
                        new float[]{0f, e * 0.25f, e * 0.5f, e * 0.75f, e, 1f - e, 1f - e * 0.75f, 1f - e * 0.5f, 1f - e * 0.25f, 1f}, android.graphics.Shader.TileMode.CLAMP));
                c.drawRect(b, p);
                if (ey > 0.0005f) {
                    m.setShader(new android.graphics.LinearGradient(0, b.top, 0, b.bottom, new int[]{0x00000000, 0xFF000000, 0xFF000000, 0x00000000}, new float[]{0f, ey, 1f - ey, 1f}, android.graphics.Shader.TileMode.CLAMP));
                    c.drawRect(b, m);
                }
                c.restoreToCount(sc);
                return;
            }
            p.setShader(new android.graphics.LinearGradient(b.left, 0, b.right, 0, new int[]{none, solid, solid, none}, new float[]{0f, ax, 1f - ax, 1f}, android.graphics.Shader.TileMode.CLAMP));
            c.drawRect(b, p);
            m.setShader(new android.graphics.LinearGradient(0, b.top, 0, b.bottom, new int[]{0x00000000, 0xFF000000, 0xFF000000, 0x00000000}, new float[]{0f, ay, 1f - ay, 1f}, android.graphics.Shader.TileMode.CLAMP));
            c.drawRect(b, m);
            c.restoreToCount(sc);
        }
        @Override public void setAlpha(int a) { }
        @Override public void setColorFilter(android.graphics.ColorFilter cf) { }
        @Override public int getOpacity() { return android.graphics.PixelFormat.TRANSLUCENT; }
    }

    /** the outline and shadow of the letters behind them (Erase.halo), instead of the band */
    static final class Halo extends SoftPatch {
        android.graphics.Bitmap bm = null;
        private final android.graphics.Paint k = new android.graphics.Paint(android.graphics.Paint.FILTER_BITMAP_FLAG);
        Halo(int fx, int fy) { super(Color.BLACK, 0, fx, fy, true); k.setColor(Color.BLACK); }
        @Override public void draw(android.graphics.Canvas c) { if (bm != null) c.drawBitmap(bm, getBounds().left, getBounds().top, k); }
    }
}
