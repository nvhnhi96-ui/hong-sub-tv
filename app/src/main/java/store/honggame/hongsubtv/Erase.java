package store.honggame.hongsubtv;

import android.app.ActivityManager;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BlurMaskFilter;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.RadialGradient;
import android.graphics.Shader;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.text.Layout;
import android.text.TextPaint;
import android.util.Base64;
import android.util.DisplayMetrics;
import android.view.Choreographer;
import android.view.View;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * "Xóa chữ gốc, không nền" on this TV (26/12/2026; made anew 27/12/2026, shop: "TV hiển thị giống app nhất có thể").
 * The game comes straight from the PS5 over HDMI: an app cannot change that picture, only lie on top of it. Everything is worked out in
 * Hóng Sub; here it is only put where it says:
 *  - the strokes of the English letters, once for each line ("E1": a grid of colours, and the strokes as runs of no / yes), as soon as
 *    Hóng Sub sees them, also before the Vietnamese is there (ah: they stay up to 4 s without a line)
 *  - then only the grid of colours behind the strokes (c), 10 a second while the scene moves, nothing while it stands still. It is laid
 *    smoothly over the strokes kept here
 *  - the Vietnamese, piece by piece (Lay)
 * How long each one took from arriving here to being on the screen is kept, told to Hóng Sub with every answer and written in the diary;
 * a TV that falls behind says so and gets fewer, then none (the black band again).
 */
final class Erase {
    /* told to Hóng Sub: little memory (off unless asked for); slow, ms, longest, shown, came late (an older one after a newer), for a line already gone; need: these strokes are not here, once more */
    private static int hdrV = -1;
    /** 1: this TV can show HDR. A PS5 then sends HDR unless it was switched off, and the TV shows an app's colours another way (Hóng Sub's "HDR" colours) */
    static int hdr(android.content.Context c) {
        if (hdrV >= 0) return hdrV;
        try {
            if (android.os.Build.VERSION.SDK_INT < 24) return hdrV = 0;
            android.hardware.display.DisplayManager dm = (android.hardware.display.DisplayManager) c.getSystemService(android.content.Context.DISPLAY_SERVICE);
            android.view.Display d = dm.getDisplay(android.view.Display.DEFAULT_DISPLAY);
            android.view.Display.HdrCapabilities h = d == null ? null : d.getHdrCapabilities();
            return hdrV = h != null && h.getSupportedHdrTypes().length > 0 ? 1 : 0;
        } catch (Throwable e) { return 0; }
    }
    static volatile int low = 0, slow = 0, ms = 0, max = 0, shown = 0, late = 0, gone = 0, lag = 0, need = 0;

    static JSONArray stat() {
        JSONArray a = new JSONArray();
        a.put(slow).put(ms).put(max).put(shown).put(late).put(gone);
        slow = 0;   // told once
        return a;
    }

    /** a TV with little memory: under about 1.2 GB for everything, or one Android itself calls a low-memory device */
    static void look(Context c) {
        try {
            ActivityManager am = (ActivityManager) c.getSystemService(Context.ACTIVITY_SERVICE);
            ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
            am.getMemoryInfo(mi);
            low = am.isLowRamDevice() || mi.totalMem < 1_200_000_000L ? 1 : 0;
            Diag.log("TV có " + (mi.totalMem / 1048576) + " MB bộ nhớ, còn trống " + (mi.availMem / 1048576) + " MB" + (low == 1 ? " (TV ít bộ nhớ: xóa chữ gốc tắt sẵn)" : ""));
        } catch (Throwable ignored) { }
    }

    private static final long AHEAD_MS = 4000;
    private final Context ctx;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final WindowManager wm;
    private final FrameLayout layer;
    private final Runnable onShown;     // the first patch of a line is up
    private ImageView view;
    /* three pictures in turn: one on the screen, one that may still be drawn by the last frame, one to work on. No new
       memory for each grid of colours (10 a second would keep the TV's memory cleaner busy) */
    private final Bitmap[] buf = new Bitmap[3];
    private int turn = 0;
    private String snd = "";
    private long lastN = 0, key = -1;
    private int np;                     // how the colours of half-clear points are handed over (plain)
    private int W, H, cw, ch, gr;       // the strokes: points, the grid of colours over them, how grainy the ground is
    private byte[] mask, noise;         // how much of each point is covered (0..5), its own grain
    private int[] px, xi, xf;
    private double rx, ry, rw, rh;      // their place, parts of the screen
    private volatile long upAt = 0;     // when the patch now up was put there; 0: none
    private volatile long heardAt = 0;  // the last word about the strokes, "none" too
    private volatile long ahAt = 0;     // strokes of a line that is still on its way
    private volatile boolean wanted = false;
    private final long[] last = new long[8];
    private int nLast = 0;
    private int mem0 = 0;
    private long saidAt = 0;

    Erase(Context c, WindowManager w, FrameLayout l, Runnable shown) { ctx = c; wm = w; layer = l; onShown = shown; }

    boolean up() { return upAt > 0; }
    /** Hóng Sub said something about the strokes of this line (also "none to cover") in the last while */
    boolean heard(long ms) { return heardAt > 0 && SystemClock.elapsedRealtime() - heardAt < ms; }

    /** a line is up whose English is to be erased (true), or none is (false: the patch goes too, unless it is already the next line's) */
    void want(boolean on) {
        wanted = on;
        if (on) { ahAt = 0; return; }
        long left = AHEAD_MS - (SystemClock.elapsedRealtime() - ahAt);
        if (ahAt > 0 && left > 0) { main.removeCallbacks(ahEnd); main.postDelayed(ahEnd, left + 100); return; }
        hide();
    }
    private final Runnable ahEnd = () -> { if (!wanted && SystemClock.elapsedRealtime() - ahAt >= AHEAD_MS) hide(); };

    void hide() {
        upAt = 0;
        main.post(() -> { if (view != null && upAt == 0) view.setVisibility(View.GONE); });
    }

    /** the same line is put back (this TV's own timer had taken it off): its patch too. Hóng Sub sends no new one while the colours are the same */
    void again() { main.post(() -> { if (wanted && view != null && upAt == 0 && view.getDrawable() != null) { view.setVisibility(View.VISIBLE); upAt = SystemClock.elapsedRealtime(); } }); }

    /** one message, on the network's thread: made into a picture here, the screen's thread only puts it up */
    synchronized void take(JSONObject j) {
        final long t0 = SystemClock.elapsedRealtime();
        String s = j.optString("snd", "");
        long n = j.optLong("n", 0);
        if (s.equals(snd) && n > 0 && n <= lastN && lastN - n < 1000) { late++; return; }   // an older one arriving after a newer
        if (!s.equals(snd)) key = -1;
        snd = s; lastN = n; heardAt = t0;
        if (j.optInt("off", 0) == 1) { key = -1; ahAt = 0; hide(); return; }
        if (layer == null) return;
        if (j.optInt("lg", 0) > 0) lag = j.optInt("lg", 0);
        if (j.optInt("ah", 0) == 1 && !wanted) { ahAt = t0; main.removeCallbacks(ahEnd); main.postDelayed(ahEnd, AHEAD_MS + 100); }
        else if (j.optInt("ah", 0) == 1) ahAt = t0;   // no line up now: the strokes are kept all the same, whether they are shown is seen below, on the screen's thread
        String im = j.optString("im", "");
        byte[] c;
        try {
            if (!im.isEmpty()) {
                c = im.length() < 120_000 && im.startsWith("E1:") ? strokes(im, j.optInt("gr", 0)) : null;
                if (c == null) return;
                key = j.optLong("k", 0); np = j.optInt("np", 0);
                rx = j.optDouble("x", 0); ry = j.optDouble("y", 0); rw = j.optDouble("w", 0); rh = j.optDouble("h", 0);
                if (!(rw > 0.005 && rw < 1.2 && rh > 0.005 && rh < 0.6)) { key = -1; return; }
            } else {
                if (key < 0 || key != j.optLong("k", -2)) { need = 1; return; }   // this app started again meanwhile: the strokes once more
                c = Base64.decode(j.optString("c", ""), Base64.DEFAULT);
            }
        } catch (Throwable e) { return; }
        final Bitmap bm;
        try { bm = lay(c); } catch (Throwable e) { return; }
        if (bm == null) return;
        final double x = rx, y = ry, w = rw, h = rh;
        main.post(() -> {
            if (!wanted && !(ahAt > 0 && SystemClock.elapsedRealtime() - ahAt < AHEAD_MS)) { gone++; return; }
            try {
                DisplayMetrics dm = new DisplayMetrics();
                wm.getDefaultDisplay().getRealMetrics(dm);
                if (view == null) {
                    view = new ImageView(ctx);
                    view.setScaleType(ImageView.ScaleType.FIT_XY);
                    layer.addView(view, 0);
                }
                int L = (int) Math.round(x * dm.widthPixels), T = (int) Math.round(y * dm.heightPixels), Wp = Math.max(1, (int) Math.round(w * dm.widthPixels)), Hp = Math.max(1, (int) Math.round(h * dm.heightPixels));
                FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) view.getLayoutParams();
                if (lp.width != Wp || lp.height != Hp || lp.leftMargin != L || lp.topMargin != T) {
                    lp.width = Wp; lp.height = Hp; lp.leftMargin = L; lp.topMargin = T;
                    view.setLayoutParams(lp);
                }
                android.graphics.drawable.BitmapDrawable bd = new android.graphics.drawable.BitmapDrawable(ctx.getResources(), bm);
                bd.setFilterBitmap(true);
                view.setImageDrawable(bd);
                view.setVisibility(View.VISIBLE);
                boolean first = upAt == 0;
                upAt = SystemClock.elapsedRealtime();
                if (first && onShown != null) onShown.run();
                Choreographer.getInstance().postFrameCallback(f -> note(SystemClock.elapsedRealtime() - t0));
            } catch (Throwable e) { Crash.note(ctx, e); }
        });
    }

    /** "E1:width,height,columns,rows:colours:runs" (ertE1 in Hóng Sub), half a byte a run: the strokes are kept, the colours given back */
    private byte[] strokes(String t, int grain) {
        String[] p = t.split(":"), z = p[1].split(",");
        int w = Integer.parseInt(z[0]), h = Integer.parseInt(z[1]), gw = Integer.parseInt(z[2]), gh = Integer.parseInt(z[3]);
        byte[] s = Base64.decode(p[2], Base64.DEFAULT), r = Base64.decode(p[3], Base64.DEFAULT);
        if (w < 1 || w > 800 || h < 1 || h > 320 || gw < 2 || gw > 32 || gh < 2 || gh > 16 || s.length < gw * gh * 2) return null;
        int n = w * h, k = 0, bit = 0, i = 0, all = r.length * 2;
        byte[] a = new byte[n];
        while (i < n && k < all) {
            int m = 0, v;
            do { v = (k & 1) == 0 ? (r[k >> 1] >> 4) & 15 : r[k >> 1] & 15; k++; m += v; } while (v == 15 && k < all);
            int e = Math.min(n, i + m);
            if (bit == 1) java.util.Arrays.fill(a, i, e, (byte) 1);
            i = e; bit ^= 1;
        }
        W = w; H = h; cw = gw; ch = gh; gr = Math.max(0, Math.min(20, grain));
        if (mask == null || mask.length < n) { mask = new byte[n]; px = new int[n]; }
        for (int y = 0, o = 0; y < h; y++) for (int x = 0; x < w; x++, o++) {   // a little soft at the edges: how many of the 9 points round it are strokes
            int c = 0;
            for (int q = Math.max(0, y - 1); q <= y + 1 && q < h; q++) { int b = q * w + x; c += a[b] + (x > 0 ? a[b - 1] : 0) + (x < w - 1 ? a[b + 1] : 0); }
            mask[o] = (byte) Math.min(5, c);
        }
        for (int y = 0, o = 0; y < h; y++) for (int x = 0; x < w; x++, o++)   // clear, but beside a stroke: keeps the colour (np 1)
            if (mask[o] == 0 && (x > 0 && in(mask[o - 1]) || x < w - 1 && in(mask[o + 1]) || y > 0 && in(mask[o - w]) || y < h - 1 && in(mask[o + w]))) mask[o] = 6;
        if (gr > 0) {
            if (noise == null) { noise = new byte[4099]; java.util.Random rd = new java.util.Random(7); for (int q = 0; q < noise.length; q++) noise[q] = (byte) Math.round((rd.nextFloat() + rd.nextFloat() - 1) * 39); }   // sixteenths: 2.45 times the strength at most
        }
        if (xi == null || xi.length < w) { xi = new int[w]; xf = new int[w]; }
        for (int x = 0; x < w; x++) { float f = Math.max(0, Math.min(cw - 1, (x + .5f) * cw / w - .5f)); xi[x] = (int) f; xf[x] = Math.round((f - (int) f) * 256); }
        return s;
    }

    private static boolean in(byte m) { return m > 0 && m < 6; }
    /** clearness (0..255) to the power 1 / 2.2, of 256 */
    /** the soft points round the strokes: the shop's TV loses a part of their colour (27/12/2026 17:36, measured on its pictures: 23% darker where a point is 40% covered), so they are told brighter */
    private static final int[] LIFT = {256, 420, 350, 305, 276, 256, 256};
    private static final int[] POW = new int[256];
    static { for (int i = 0; i < 256; i++) POW[i] = (int) Math.round(256 * Math.pow(i / 255.0, 1 / 2.2)); }

    /**
     * 27/12/2026 (shop, 2 pictures of a Sony BRAVIA with HDR on: a thin dark line round every patch, the letters outside one thinner than those in it).
     * An app hands over its half-clear points with the colour already multiplied by the clearness. With HDR this TV multiplies once more: every soft
     * edge comes out dark, and so does a hard one, because the TV makes 2160 lines of these 1080 and puts half-clear points between. So the picture
     * is handed over with its plain colours, and the clear points right beside it have the colour of their neighbours (np 1). np 2: for a TV
     * that mixes in light. src: read without multiplying (inPremultiplied false)
     */
    static Bitmap plain(Bitmap src, int np) {
        final int w = src.getWidth(), h = src.getHeight(), n = w * h;
        if (src.isPremultiplied() || !src.isMutable() || src.getConfig() != Bitmap.Config.ARGB_8888 || src.getRowBytes() != w * 4) { src.setPremultiplied(true); return src; }
        int[] p = new int[n];
        src.copyPixelsToBuffer(java.nio.IntBuffer.wrap(p));
        if (np == 2) {
            for (int i = 0; i < n; i++) { int v = p[i], a = v >>> 24; if (a == 255) continue; int k = POW[a]; p[i] = a == 0 ? 0 : a << 24 | ((v >> 16 & 255) * k >> 8) << 16 | ((v >> 8 & 255) * k >> 8) << 8 | (v & 255) * k >> 8; }
        } else {
            for (int i = 0; i < n; i++) if (p[i] >>> 24 == 0) p[i] = 0;
            int[] q = p.clone();
            for (int y = 0, i = 0; y < h; y++) for (int x = 0; x < w; x++, i++) {
                if (p[i] != 0) continue;
                int r = 0, g = 0, b = 0, c = 0;
                for (int yy = Math.max(0, y - 1); yy <= y + 1 && yy < h; yy++) for (int xx = Math.max(0, x - 1); xx <= x + 1 && xx < w; xx++) { int v = p[yy * w + xx]; if (v >>> 24 == 0) continue; r += v & 255; g += v >> 8 & 255; b += v >> 16 & 255; c++; }
                if (c > 0) q[i] = (b / c) << 16 | (g / c) << 8 | r / c;
            }
            p = q;
        }
        src.copyPixelsFromBuffer(java.nio.IntBuffer.wrap(p));
        src.setPremultiplied(true);   // only says so: the points stay as they are
        return src;
    }

    /** the grid of colours laid smoothly over the strokes: 3 bytes a colour, or 2 (through the relay) */
    private Bitmap lay(byte[] c) {
        int n = cw * ch;
        boolean three = c.length >= n * 3;
        if (c.length < n * 2 || mask == null) return null;
        int[] g = new int[n * 3], row = new int[cw * 3];
        for (int i = 0; i < n; i++) {
            if (three) { g[i * 3] = c[i * 3] & 255; g[i * 3 + 1] = c[i * 3 + 1] & 255; g[i * 3 + 2] = c[i * 3 + 2] & 255; }
            else { int q = (c[i * 2] & 255) << 8 | (c[i * 2 + 1] & 255); g[i * 3] = (q >> 11) * 255 / 31; g[i * 3 + 1] = (q >> 5 & 63) * 255 / 63; g[i * 3 + 2] = (q & 31) * 255 / 31; }
        }
        for (int y = 0, i = 0; y < H; y++) {
            float f = Math.max(0, Math.min(ch - 1, (y + .5f) * ch / H - .5f));
            int y0 = (int) f, y1 = Math.min(ch - 1, y0 + 1), t = Math.round((f - y0) * 256);
            for (int q = 0; q < row.length; q++) row[q] = g[y0 * cw * 3 + q] * (256 - t) + g[y1 * cw * 3 + q] * t;
            for (int x = 0; x < W; x++, i++) {
                int m = mask[i];
                if (m == 0 || m == 6 && np != 1) { px[i] = 0; continue; }
                if (m == 6) m = 0;
                int a = xi[x] * 3, b = Math.min(cw - 1, xi[x] + 1) * 3, u = xf[x], nz = gr > 0 ? noise[(int) ((i * 31L + y * 7L) % 4099)] * gr / 16 : 0;
                int R = ((row[a] * (256 - u) + row[b] * u) >> 16) + nz, G = ((row[a + 1] * (256 - u) + row[b + 1] * u) >> 16) + nz, B = ((row[a + 2] * (256 - u) + row[b + 2] * u) >> 16) + nz;
                if (np > 0) {   // as the bytes lie in a picture: red first, clearness last
                    int al = m * 51, k = np == 2 ? POW[al] : LIFT[m];
                    px[i] = al << 24 | ((B < 0 ? 0 : B > 255 ? 255 : B) * k >> 8) << 16 | ((G < 0 ? 0 : G > 255 ? 255 : G) * k >> 8) << 8 | (R < 0 ? 0 : R > 255 ? 255 : R) * k >> 8;
                    continue;
                }
                px[i] = (m * 51) << 24 | (R < 0 ? 0 : R > 255 ? 255 : R) << 16 | (G < 0 ? 0 : G > 255 ? 255 : G) << 8 | (B < 0 ? 0 : B > 255 ? 255 : B);
            }
        }
        turn = (turn + 1) % buf.length;
        Bitmap b = buf[turn];
        if (b == null || b.getWidth() != W || b.getHeight() != H) {
            if (b != null && b.getAllocationByteCount() >= W * H * 4) b.reconfigure(W, H, Bitmap.Config.ARGB_8888);
            else buf[turn] = b = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888);
        }
        if (np > 0) b.copyPixelsFromBuffer(java.nio.IntBuffer.wrap(px, 0, W * H));   // as they are: setPixels would multiply them
        else b.setPixels(px, 0, W, 0, 0, W, H);
        return b;
    }

    /** on the screen: how long it took from arriving */
    private void note(long t) {
        shown++;
        ms = ms == 0 ? (int) t : Math.round(ms * 0.85f + t * 0.15f);
        if (t > max) max = (int) t;
        last[nLast++ % last.length] = t;
        if (nLast >= last.length) {
            long[] s = last.clone();
            java.util.Arrays.sort(s);
            if (s[4] > 90) { slow = 1; nLast = 0; Diag.log("miếng che chữ gốc: TV dán " + s[4] + " ms một lần, báo Hóng Sub gửi thưa lại"); }
        }
        final long now = SystemClock.elapsedRealtime();
        if (shown == 1 || shown == 50 || now - saidAt > 300_000) {
            final boolean start = shown == 1;
            saidAt = now;
            new Thread(() -> {   // measuring the memory takes a few dozen ms: not on the screen's thread
                int m = (int) (android.os.Debug.getPss() / 1024);
                if (start) { mem0 = m; Diag.log("miếng che chữ gốc: bắt đầu, app dùng " + m + " MB"); }
                else Diag.log("miếng che chữ gốc: " + shown + " lần, dán " + ms + " ms (lâu nhất " + max + "), trễ " + lag + " ms, đến muộn " + late + ", câu đã tắt " + gone + ", bộ nhớ " + mem0 + " → " + m + " MB");
            }, "hs-erase-mem").start();
        }
    }

    /**
     * The thick dark outline and the soft shadow of the letters, drawn once per line into a one-byte-a-point picture:
     * outline 6 px and shadow 8 px further on letters 38 px tall, 88% dark, in proportion to the letters. barL / barR: how far
     * the soft shadow goes on to the left and right of a row that is much shorter than its English (px).
     */
    static Bitmap halo(TextView tv, int left, int top, int w, int h, float[] barL, float[] barR) {
        Layout l = tv.getLayout();
        if (l == null || w < 4 || h < 4 || (long) w * h > 4_000_000L) return null;
        float f = tv.getTextSize(), o = f * 0.158f, g = f * 0.21f;
        Bitmap a = Bitmap.createBitmap(w, h, Bitmap.Config.ALPHA_8);
        Canvas c = new Canvas(a);
        TextPaint p = l.getPaint();
        Paint.Style st = p.getStyle();
        float sw = p.getStrokeWidth();
        Paint.Join jo = p.getStrokeJoin();
        try {
            p.setStyle(Paint.Style.FILL_AND_STROKE); p.setStrokeWidth(o * 2); p.setStrokeJoin(Paint.Join.ROUND);
            c.translate(left, top);
            l.draw(c);
            c.translate(-left, -top);
        } finally { p.setStyle(st); p.setStrokeWidth(sw); p.setStrokeJoin(jo); }
        Paint bp = new Paint(Paint.ANTI_ALIAS_FLAG);
        bp.setMaskFilter(new BlurMaskFilter(Math.max(1f, g * 1.25f), BlurMaskFilter.Blur.NORMAL));
        int[] off = new int[2];
        Bitmap glow = a.extractAlpha(bp, off);
        Bitmap out = Bitmap.createBitmap(w, h, Bitmap.Config.ALPHA_8);
        Canvas q = new Canvas(out);
        Paint k = new Paint(Paint.ANTI_ALIAS_FLAG);
        k.setColor(Color.argb(224, 0, 0, 0));
        if (barL != null) for (int i = 0; i < l.getLineCount() && i < barL.length; i++) {
            float y = top + (l.getLineBaseline(i) - f * 0.33f), x0 = left + l.getLineLeft(i), x1 = left + l.getLineRight(i);
            if (barL[i] > f * 0.15f) bar(q, x0 - barL[i] - f * 0.35f, x0 + f * 0.5f, y, f * 0.68f);
            if (barR[i] > f * 0.15f) bar(q, x1 - f * 0.5f, x1 + barR[i] + f * 0.35f, y, f * 0.68f);
        }
        q.drawBitmap(glow, off[0], off[1], k);
        q.drawBitmap(a, 0, 0, k);
        glow.recycle();
        a.recycle();
        return out;
    }

    /* one flat ellipse, from just past the English to a little way under the Vietnamese: faded all around, no straight edge beside the last letter */
    private static void bar(Canvas c, float xa, float xb, float y, float ry) {
        float r = (xb - xa) / 2;
        if (r < 2) return;
        RadialGradient s = new RadialGradient(0, 0, 1f, new int[]{Color.argb(112, 0, 0, 0), Color.argb(94, 0, 0, 0), Color.argb(38, 0, 0, 0), 0}, new float[]{0f, 0.45f, 0.78f, 1f}, Shader.TileMode.CLAMP);
        Matrix m = new Matrix();
        m.setScale(r, ry);
        m.postTranslate((xa + xb) / 2, y);
        s.setLocalMatrix(m);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setShader(s);
        c.drawRect(xa, y - ry, xb, y + ry, p);
    }

    /** a little room between the letters of one row, so it is as long as its English */
    static final class Gap extends android.text.style.MetricAffectingSpan {
        private final float em;
        Gap(float e) { em = e; }
        @Override public void updateMeasureState(TextPaint p) { p.setLetterSpacing(em); }
        @Override public void updateDrawState(TextPaint p) { p.setLetterSpacing(em); }
    }
}
