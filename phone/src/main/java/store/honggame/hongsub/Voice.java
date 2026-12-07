package store.honggame.hongsub;

import android.content.Context;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Base64;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * The phone's own Vietnamese voices (Android text-to-speech, usually "Dịch vụ lời nói của Google").
 * The page lists them next to the Google online voice; one line at a time, a waiting line is read a little faster.
 */
final class Voice {
    private static TextToSpeech tts;
    private static volatile boolean ready = false;
    private static final List<android.speech.tts.Voice> vi = new ArrayList<>();
    private static int seq = 0;
    private static Context app;
    private static final java.util.Map<String, java.io.File> clips = new java.util.HashMap<>();

    static synchronized void init(Context c) {
        if (tts != null) return;
        app = c.getApplicationContext();
        tts = new TextToSpeech(c.getApplicationContext(), st -> {
            if (st != TextToSpeech.SUCCESS) return;
            /* G2: lines made into a sound file for the TV say when they are ready */
            try {
                tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override public void onStart(String id) { }
                    @Override public void onDone(String id) { if (id != null && id.startsWith("clip:")) clipDone(id, true); }
                    @Override public void onError(String id) { if (id != null && id.startsWith("clip:")) clipDone(id, false); }
                });
            } catch (Exception ignored) { }
            try { tts.setLanguage(new Locale("vi", "VN")); } catch (Exception ignored) { }
            try {
                Set<android.speech.tts.Voice> all = tts.getVoices();
                if (all != null) for (android.speech.tts.Voice v : all)
                    if (v.getLocale() != null && "vi".equals(v.getLocale().getLanguage()) && !v.isNetworkConnectionRequired()) vi.add(v);
                if (all != null && vi.isEmpty()) for (android.speech.tts.Voice v : all)
                    if (v.getLocale() != null && "vi".equals(v.getLocale().getLanguage())) vi.add(v);
            } catch (Exception ignored) { }
            ready = true;
        });
    }

    /** "Điện thoại 1", "Điện thoại 2"... (Android names voices like vi-vn-x-gft-local, which mean nothing to a player) */
    static String list() {
        JSONArray a = new JSONArray();
        try {
            for (int i = 0; i < vi.size(); i++) {
                android.speech.tts.Voice v = vi.get(i);
                String n = v.getName().toLowerCase(Locale.ROOT);
                String g = n.contains("male") && !n.contains("female") ? " (nam)" : n.contains("female") ? " (nữ)" : "";
                a.put(new JSONObject().put("name", "Giọng điện thoại " + (i + 1) + g + " · " + v.getName()).put("lang", "vi-VN"));
            }
        } catch (Exception ignored) { }
        return a.toString();
    }

    private static long lastAt = 0;

    static void speak(String text, String name, float rate, float pitch, boolean queue) {
        if (tts == null || !ready || text == null || text.trim().isEmpty()) return;
        try {
            for (android.speech.tts.Voice v : vi) if (name != null && name.endsWith(v.getName())) { tts.setVoice(v); break; }
            tts.setSpeechRate(Math.max(0.5f, Math.min(3f, rate)));
            tts.setPitch(Math.max(0.5f, Math.min(2f, pitch)));
            Bundle b = new Bundle();
            b.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, 1f);
            /* the voice follows the character: a new subtitle line replaces what is still waiting or being read for long */
            long now = android.os.SystemClock.elapsedRealtime();
            boolean busy = tts.isSpeaking();
            boolean flush = !queue || (busy && now - lastAt > 2500);
            if (flush || !busy) lastAt = now;
            tts.speak(text, flush ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD, b, "hs" + (++seq));
        } catch (Exception ignored) { }
    }

    static void stop() { try { if (tts != null) tts.stop(); } catch (Exception ignored) { } }

    /* G2 (8/12/2026, learnt from Console Translator): with a phone, an Android TV read the lines with the TV's own voice,
       not the voice chosen in Hóng Sub. The phone now makes the line into a WAV file with its own Vietnamese voice; the page
       sends it to the TV over the home network, as the computer does. The answer comes back as the phone event "clip":
       {id, ok, b64, mime, dur (seconds)} */
    static void clip(String id, String text, String name, float pitch) {
        if (tts == null || !ready || app == null || text == null || text.trim().isEmpty()) { clipSend(id, false, null, 0); return; }
        try {
            for (android.speech.tts.Voice v : vi) if (name != null && !name.isEmpty() && name.endsWith(v.getName())) { tts.setVoice(v); break; }
            tts.setSpeechRate(1f);
            tts.setPitch(Math.max(0.5f, Math.min(2f, pitch)));
            java.io.File f = new java.io.File(app.getCacheDir(), "hsclip-" + id.replaceAll("[^A-Za-z0-9]", "") + ".wav");
            synchronized (clips) { clips.put("clip:" + id, f); }
            Bundle b = new Bundle();
            int r = tts.synthesizeToFile(text, b, f, "clip:" + id);
            if (r != TextToSpeech.SUCCESS) clipDone("clip:" + id, false);
        } catch (Exception e) { clipSend(id, false, null, 0); }
    }

    private static void clipDone(String uid, boolean ok) {
        java.io.File f; synchronized (clips) { f = clips.remove(uid); }
        String id = uid.substring(5);
        if (!ok || f == null || !f.exists()) { if (f != null) f.delete(); clipSend(id, false, null, 0); return; }
        try {
            byte[] buf;   /* Android 7 has no Files.readAllBytes */
            try (java.io.FileInputStream in = new java.io.FileInputStream(f); java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream()) { byte[] k = new byte[16384]; int n; while ((n = in.read(k)) > 0) bo.write(k, 0, n); buf = bo.toByteArray(); }
            f.delete();
            double dur = 0;
            if (buf.length > 44) { int rate = (buf[28] & 255) | (buf[29] & 255) << 8 | (buf[30] & 255) << 16 | (buf[31] & 255) << 24; if (rate > 0) dur = (buf.length - 44) / (double) rate; }
            clipSend(id, buf.length > 200, Base64.encodeToString(buf, Base64.NO_WRAP), dur);
        } catch (Exception e) { clipSend(id, false, null, 0); }
    }

    private static void clipSend(String id, boolean ok, String b64, double dur) {
        try {
            JSONObject j = new JSONObject().put("id", id).put("ok", ok);
            if (ok) j.put("b64", b64).put("mime", "audio/wav").put("dur", dur);
            MainActivity.event("clip", j.toString());
        } catch (Exception ignored) { }
    }
}
