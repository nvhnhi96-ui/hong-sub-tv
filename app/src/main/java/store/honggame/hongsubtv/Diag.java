package store.honggame.hongsubtv;

import android.app.ActivityManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;

import org.json.JSONObject;

import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.Calendar;
import java.util.Locale;

/**
 * What the TV app itself can tell the shop (7/12/2026). Until now a crash was only passed to the computer or phone
 * paired with the TV, and a freeze or the system closing the app left no trace at all: reports said "the TV froze"
 * or "the TV app closed" with nothing to go on.
 *  - a short diary of this run (kept across a restart)
 *  - how many messages came in by each way and what the last subtitle looked like on the screen (colour, letter size,
 *    place): sent back to Hóng Sub with every "alive" and every home-network answer, so the sender can compare
 *  - why the last run ended: an error in the app, a freeze, or (Android 11 and newer) the reason Android recorded:
 *    out of memory, killed, not responding
 *  - a freeze of the screen thread while it happens (over 9 s without an answer), with the place it is stuck at
 * These go straight to the shop's report address, a few a day at most. No account, no picture, nothing about the person:
 * the TV's model, Android version, app version, TV code, memory figures and the diary.
 */
final class Diag {
    private Diag() { }

    private static final String API = "https://hongsub-api.nvhnhi96.workers.dev/report";
    private static final ArrayDeque<String> lines = new ArrayDeque<>();
    static volatile int rxLan, rxNr, rxWeb, subs, dup, boxes;
    static volatile String drew = "";
    private static volatile boolean started;
    private static volatile long tick;
    private static String prevDiary = "";

    static void log(String s) {
        if (s == null) return;
        Calendar c = Calendar.getInstance();
        String t = String.format(Locale.US, "%02d:%02d:%02d ", c.get(Calendar.HOUR_OF_DAY), c.get(Calendar.MINUTE), c.get(Calendar.SECOND));
        synchronized (lines) {
            lines.addLast(t + (s.length() > 200 ? s.substring(0, 200) : s));
            while (lines.size() > 60) lines.pollFirst();
        }
    }

    static String diary(int n, String sep) {
        StringBuilder b = new StringBuilder();
        synchronized (lines) {
            int skip = Math.max(0, lines.size() - n), i = 0;
            for (String l : lines) { if (i++ < skip) continue; if (b.length() > 0) b.append(sep); b.append(l); }
        }
        return b.toString();
    }

    static String counts() {
        return "nhan mang-nha " + rxLan + " ma " + rxNr + " web " + rxWeb + " trung " + dup + " hien " + subs + " o-chu " + boxes + (Erase.shown > 0 ? " mieng-che " + Erase.shown + " dan " + Erase.ms + "/" + Erase.max + "ms muon " + Erase.late + " tat " + Erase.gone : "");
    }

    /** for "alive": what was drawn, the counters, then the newest diary lines, as much as fits */
    static String brief(int max) {
        String s = (drew.isEmpty() ? "" : drew + " | ") + counts();
        for (int n = 8; n > 0; n--) {   // as many of the newest diary lines as fit
            String d = diary(n, " | ");
            if (!d.isEmpty() && s.length() + 3 + d.length() <= max) { s += " | " + d; break; }
        }
        return s.length() > max ? s.substring(0, max) : s;
    }

    /** the diary that goes through the internet with "alive": nothing of it while quiet */
    static String out(int max) { return still() ? "" : brief(max); }
    static boolean still() { return quiet == 1; }

    static void start(Context c) {
        if (started) return;
        started = true;
        final Context ac = c.getApplicationContext();
        quiet(ac, new JSONObject());   // what was chosen before this start
        try { prevDiary = sp(ac).getString("diary", ""); } catch (Throwable ignored) { }
        log("app TV " + Updater.current(ac) + " mở, " + Build.MANUFACTURER + " " + Build.MODEL + ", Android " + Build.VERSION.RELEASE);
        Thread t = new Thread(() -> {
            try { lastExit(ac); } catch (Throwable ignored) { }
            try { watch(ac); } catch (Throwable ignored) { }
        }, "hs-diag");
        t.setDaemon(true);
        t.start();
    }

    /** the screen thread answers a small job every 3 s; no answer for 9 s is a freeze */
    private static void watch(Context ac) {
        Handler h = new Handler(Looper.getMainLooper());
        tick = SystemClock.uptimeMillis();
        boolean frozen = false;
        long kept = 0;
        while (true) {
            /* 9/12/2026: 7 "tv-freeze" reports from one Skyworth TV all stood at MessageQueue.nativePollOnce, the screen
               thread waiting for work, not stuck. With the TV screen off (or the app behind another one) Android holds the
               screen thread's ordinary jobs until the next screen refresh, which does not come; the app is fine. The check
               job is now sent as an "asynchronous" one, which that hold does not stop, and a thread found idle is not a freeze. */
            android.os.Message m = android.os.Message.obtain(h, () -> tick = SystemClock.uptimeMillis());
            if (Build.VERSION.SDK_INT >= 22) m.setAsynchronous(true);
            h.sendMessage(m);
            try { Thread.sleep(3000); } catch (InterruptedException e) { return; }
            long now = SystemClock.uptimeMillis(), late = now - tick;
            if (!frozen && late > 9000) {
                frozen = true;
                String st = stack(Looper.getMainLooper().getThread());
                String top = st.trim().split("\n")[0];
                if (top.contains("nativePollOnce") || betweenJobs(st)) {   // waiting for work: the screen is asleep, not a frozen app
                    log("màn hình app TV tạm ngưng " + (late / 1000) + " giây (TV tắt màn hình hoặc app chạy nền), không phải đơ");
                    continue;
                }
                log("app TV đơ " + (late / 1000) + " giây, đang ở: " + first(st));
                String text = about(ac) + "\nMàn hình của app không trả lời " + (late / 1000) + " giây. Đang đứng ở:\n" + st + "\nNhật ký:\n" + diary(40, "\n");
                try { sp(ac).edit().putString("freeze", text).commit(); } catch (Throwable ignored) { }
                if (send(ac, "tv-freeze", "App Android TV bị đơ " + (late / 1000) + " giây: " + first(st), text)) {
                    try { sp(ac).edit().remove("freeze").apply(); } catch (Throwable ignored) { }
                }
            } else if (frozen && late < 4000) {
                frozen = false;
                log("app TV chạy lại sau khi đơ");
            }
            if (now - kept > 60000) {
                kept = now;
                try { sp(ac).edit().putLong("beat", System.currentTimeMillis()).putString("diary", diary(40, "\n")).apply(); } catch (Throwable ignored) { }
                String cr = Crash.takeShop(ac);   // an error the app caught and went on from
                if (!cr.isEmpty()) send(ac, "tv-crash", "App Android TV gặp lỗi: " + first(cr), about(ac) + "\nLỗi:\n" + cr + "\nNhật ký:\n" + diary(40, "\n"));
            }
        }
    }

    /** once at the start: what ended the run before this one, in one report */
    private static void lastExit(Context ac) {
        SharedPreferences p = sp(ac);
        StringBuilder t = new StringBuilder();
        String head = "", kind = "tv-out";
        String cr = Crash.takeShop(ac);
        if (!cr.isEmpty()) { head = "App Android TV văng: " + first(cr); kind = "tv-crash"; t.append("Lỗi làm văng app:\n").append(cr).append('\n'); }
        String fr = p.getString("freeze", "");
        if (!fr.isEmpty()) {
            p.edit().remove("freeze").apply();
            if (head.isEmpty()) { head = "App Android TV đã bị đơ rồi tắt (báo lại khi mở)"; kind = "tv-freeze"; }
            t.append("Lần đơ chưa gửi được:\n").append(fr).append('\n');
        }
        if (Build.VERSION.SDK_INT >= 30) {
            try {
                String[] r = Exit30.look(ac, p);
                if (r != null) { if (head.isEmpty()) { head = r[0]; kind = r[2]; } t.append(r[1]).append('\n'); }
            } catch (Throwable ignored) { }
        }
        if (head.isEmpty()) return;
        log("lần chạy trước: " + head);
        send(ac, kind, head, about(ac) + "\n" + t + "\nNhật ký lần chạy trước:\n" + prevDiary);
    }

    /** Android 11 and newer keeps why a process ended */
    @android.annotation.TargetApi(30)
    private static final class Exit30 {
        static String[] look(Context ac, SharedPreferences p) throws Exception {
            ActivityManager am = (ActivityManager) ac.getSystemService(Context.ACTIVITY_SERVICE);
            if (am == null) return null;
            java.util.List<android.app.ApplicationExitInfo> l = am.getHistoricalProcessExitReasons(ac.getPackageName(), 0, 5);
            long seen = p.getLong("exitAt", -1), newest = seen;
            for (android.app.ApplicationExitInfo e : l) newest = Math.max(newest, e.getTimestamp());
            p.edit().putLong("exitAt", newest).apply();
            if (seen < 0) return null;   // the first run with this check: nothing from before it is reported
            for (android.app.ApplicationExitInfo e : l) {
                if (e.getTimestamp() <= seen) continue;
                int r = e.getReason();
                String name = r == 6 ? "bị đơ, Android đóng app (ANR)" : r == 4 ? "văng vì lỗi trong app" : r == 5 ? "văng vì lỗi ở phần lõi"
                        : r == 3 ? "bị Android tắt vì TV thiếu bộ nhớ" : r == 2 ? "bị hệ thống tắt (tín hiệu " + e.getStatus() + ")"
                        : r == 9 ? "bị tắt vì dùng quá nhiều tài nguyên" : r == 7 ? "không khởi động được"
                        : r == 12 ? "bị tắt theo một thành phần khác" : r == 14 ? "bị hệ thống đóng băng" : "";
                if (name.isEmpty()) continue;   // closed by the person, an update, a permission change: not a fault
                long back = System.currentTimeMillis() - e.getTimestamp();
                if ((r == 2 || r == 3) && back > 10 * 60000L) continue;   // closed while the TV slept and opened hours later: nobody was watching
                StringBuilder t = new StringBuilder();
                String d = e.getDescription();
                t.append("Android ghi lại: app ").append(name).append(" (mã ").append(r).append(d != null ? ", " + d : "").append(")\n");
                t.append("Lúc ").append(new java.util.Date(e.getTimestamp())).append(", app mở lại sau ").append(back / 1000).append(" giây\n");
                t.append("Bộ nhớ app lúc đó: ").append(e.getPss() / 1024).append(" MB (RSS ").append(e.getRss() / 1024).append(" MB), mức ưu tiên ").append(e.getImportance()).append('\n');
                if (r == 6) {
                    try (java.io.InputStream in = e.getTraceInputStream()) {
                        if (in != null) {
                            byte[] b = new byte[60000];
                            int got = 0, n;
                            while (got < b.length && (n = in.read(b, got, b.length - got)) > 0) got += n;
                            String s = new String(b, 0, got, StandardCharsets.UTF_8);
                            int i = s.indexOf("\"main\"");
                            t.append("Chỗ app đứng lúc đơ:\n").append(i >= 0 ? s.substring(i, Math.min(s.length(), i + 2500)) : s.substring(0, Math.min(s.length(), 2500))).append('\n');
                        }
                    } catch (Throwable ignored) { }
                }
                return new String[] { "App Android TV " + name, t.toString(), r == 6 ? "tv-freeze" : r == 4 || r == 5 ? "tv-crash" : "tv-out" };
            }
            return null;
        }
    }

    private static String about(Context ac) {
        StringBuilder b = new StringBuilder();
        try {
            b.append("TV: ").append(Build.MANUFACTURER).append(' ').append(Build.MODEL).append(", Android ").append(Build.VERSION.RELEASE)
                    .append(" (API ").append(Build.VERSION.SDK_INT).append("), app ").append(Updater.current(ac)).append(", mã TV ").append(new Prefs(ac).code()).append('\n');
            ActivityManager am = (ActivityManager) ac.getSystemService(Context.ACTIVITY_SERVICE);
            if (am != null) {
                ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
                am.getMemoryInfo(mi);
                b.append("Bộ nhớ TV: còn ").append(mi.availMem / 1048576).append(" / ").append(mi.totalMem / 1048576).append(" MB").append(mi.lowMemory ? ", ĐANG THIẾU" : "").append('\n');
            }
            Runtime rt = Runtime.getRuntime();
            b.append("Bộ nhớ app: dùng ").append((rt.totalMemory() - rt.freeMemory()) / 1048576).append(" / tối đa ").append(rt.maxMemory() / 1048576).append(" MB\n");
            b.append("Tin: ").append(counts()).append('\n');
            if (!drew.isEmpty()) b.append("Câu vẽ gần nhất: ").append(drew).append('\n');
        } catch (Throwable ignored) { }
        return b.toString();
    }

    /** 24/12/2026 (shop: "làm cả 2"; report 4031, a Sony TV at 3 in the night): the screen thread stood in Android's own
     *  loop between two jobs (Looper / ThreadLocal), with no job of the app under way: the TV was asleep or just waking.
     *  A stuck app always stands inside a job, so only such a stack is a freeze. */
    static boolean betweenJobs(String st) {
        for (String l : st.split("\n")) {
            String t = l.trim();
            if (t.isEmpty()) continue;
            if (t.startsWith("android.os.Looper.loop(")) return true;
            if (!(t.startsWith("android.os.Looper.") || t.startsWith("android.os.MessageQueue.") || t.startsWith("android.os.ThreadLocalWorkSource.")
                    || t.startsWith("android.os.Message.") || t.startsWith("android.os.Binder.") || t.startsWith("java.lang.ThreadLocal")
                    || t.startsWith("android.os.SystemClock.") || t.startsWith("android.os.Trace."))) return false;
        }
        return false;
    }

    private static String stack(Thread th) {
        StringBuilder b = new StringBuilder();
        try {
            StackTraceElement[] st = th.getStackTrace();
            for (int i = 0; i < st.length && i < 28; i++) b.append("  ").append(st[i]).append('\n');
        } catch (Throwable ignored) { }
        return b.toString();
    }

    /** the first line that says where: the app's own code if there is any */
    private static String first(String s) {
        String[] ls = s.split("\n");
        for (String l : ls) if (l.contains("store.honggame")) return cut(l.trim(), 110);
        for (String l : ls) if (!l.trim().isEmpty()) return cut(l.trim(), 110);
        return "";
    }

    private static String cut(String s, int n) { return s == null ? "" : s.length() > n ? s.substring(0, n) : s; }

    /** The customer's own "Gửi lỗi cho shop" button (8/12/2026): the TV had no way to send a report by hand. Sends the
     *  diary of this run and the subtitle figures. Its own limit (1 minute apart, 10 a day), apart from the automatic ones.
     *  Answers on the screen thread: the report id, "" when the limit stops it, null when it could not be sent. */
    interface Done { void on(String rid); }

    static void userReport(Context c, String code, Done done) {
        Context ac = c.getApplicationContext();
        Handler ui = new Handler(Looper.getMainLooper());
        new Thread(() -> {
            String rid = "TV" + Long.toString(System.currentTimeMillis() % 100000000L, 36).toUpperCase(Locale.US);
            String head = "Khách gửi từ TV | mã TV " + code + " | mã báo lỗi " + rid;
            String text = "Khách bấm Gửi lỗi cho shop trên TV.\n" + about(ac) + "\n" + (drew.isEmpty() ? "" : "chữ vừa hiện: " + drew + "\n") + counts() + "\n--- nhật ký ---\n" + diary(400, "\n");
            Boolean ok = send(ac, "user", head, text, true);
            String r = ok == null ? "" : ok ? rid : null;
            ui.post(() -> done.on(r));
        }, "hongsub-report").start();
    }

    /** 29/12/2026: "Không gửi" in Hóng Sub for iPhone and iPad (messages with nrp): while this TV works with that iPhone it sends no
     *  report by itself; the button pressed by hand still does. Another Hóng Sub (Windows, Mac, Android, web: no nrp) puts it back */
    private static int quiet = -1;
    private static String quietBy = "";
    static synchronized void quiet(Context c, JSONObject j) {
        try {
            SharedPreferences p = sp(c.getApplicationContext());
            if (quiet < 0) { quiet = p.getBoolean("noRep", false) ? 1 : 0; quietBy = p.getString("noRepBy", ""); }
            String sd = j.optString("snd", "");
            int v = quiet;
            if (j.has("nrp")) v = j.optInt("nrp", 0) == 1 ? 1 : 0;
            else if (quiet == 1 && !sd.isEmpty() && !sd.equals(quietBy) && j.optString("kind", "").matches("(sub|hb|ctl)?")) v = 0;
            else return;
            if (v == quiet && (v == 0 || sd.equals(quietBy))) return;
            quiet = v;
            if (v == 1) quietBy = sd;
            p.edit().putBoolean("noRep", v == 1).putString("noRepBy", quietBy).apply();
        } catch (Throwable ignored) { }
    }

    private static boolean send(Context ac, String kind, String head, String text) {
        return Boolean.TRUE.equals(send(ac, kind, head, text, false));
    }

    /** automatic: at most 6 a day and 3 minutes apart, so a TV that keeps failing must not fill the shop's list.
     *  by hand: 10 a day, 1 minute apart. null = held back by the limit. */
    private static Boolean send(Context ac, String kind, String head, String text, boolean hand) {
        try {
            SharedPreferences p = sp(ac);
            if (!hand && p.getBoolean("noRep", false)) return null;
            long now = System.currentTimeMillis();
            String day = new java.text.SimpleDateFormat("yyyyMMdd", Locale.US).format(new java.util.Date(now));
            String kD = hand ? "handDay" : "sentDay", kN = hand ? "handN" : "sentN", kA = hand ? "handAt" : "sentAt";
            int n = day.equals(p.getString(kD, "")) ? p.getInt(kN, 0) : 0;
            if (n >= (hand ? 10 : 6) || now - p.getLong(kA, 0) < (hand ? 60000L : 3 * 60000L)) return null;
            JSONObject o = new JSONObject().put("kind", kind).put("ver", "Android TV " + Updater.current(ac)).put("head", cut(head, 200)).put("text", cut(text, 60000));
            HttpURLConnection c = (HttpURLConnection) new URL(API).openConnection();
            c.setConnectTimeout(8000);
            c.setReadTimeout(8000);
            c.setDoOutput(true);
            c.setRequestMethod("POST");
            c.setRequestProperty("Content-Type", "application/json; charset=utf-8");
            try (java.io.OutputStream os = c.getOutputStream()) { os.write(o.toString().getBytes(StandardCharsets.UTF_8)); }
            int code = c.getResponseCode();
            c.disconnect();
            if (code >= 200 && code < 300) {
                p.edit().putString(kD, day).putInt(kN, n + 1).putLong(kA, now).apply();
                return true;
            }
        } catch (Throwable ignored) { }
        return false;
    }

    private static SharedPreferences sp(Context c) { return c.getSharedPreferences("hongsub_diag", Context.MODE_PRIVATE); }
}
