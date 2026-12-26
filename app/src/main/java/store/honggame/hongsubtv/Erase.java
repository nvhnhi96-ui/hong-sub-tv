package store.honggame.hongsubtv;

import android.app.ActivityManager;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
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
 * "Xóa chữ gốc, không nền" on this TV (26/12/2026, shop: "phụ đề trên TV phải giống kiểu Xóa chữ gốc trong app, không còn dải đen").
 * The game comes straight from the PS5 over HDMI: an app cannot change that picture, only lie on top of it.
 *  - the patch: Hóng Sub sends a small see-through picture (about 320 x 55) of the English letters' strokes filled with the
 *    colours of the scene around them, at most 5 a second; it is put exactly over the English, under the Vietnamese
 *  - the Vietnamese gets a thick dark outline and a soft shadow, drawn once for each line (Halo)
 * How long each patch took from arriving here to being on the screen is kept, told to Hóng Sub with every answer and written
 * in the diary; a TV that falls behind says so and gets fewer, then none (the black band again).
 */
final class Erase {
    /* told to Hóng Sub: this app knows the patch; little memory (off unless asked for); slow, ms, longest, shown, left out */
    static volatile int low = 0, slow = 0, ms = 0, max = 0, shown = 0, drop = 0, lag = 0;

    static JSONArray stat() {
        JSONArray a = new JSONArray();
        a.put(slow).put(ms).put(max).put(shown).put(drop);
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

    private final Context ctx;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final WindowManager wm;
    private final FrameLayout layer;
    private final Runnable onShown;     // the first patch of a line is up
    private ImageView view;
    /* three pictures in turn: one on the screen, one that may still be drawn by the last frame, one to decode into. No new
       memory for each patch (5 a second would keep the TV's memory cleaner busy) */
    private final Bitmap[] buf = new Bitmap[3];
    private int turn = 0;
    private String snd = "";
    private long lastN = 0;
    private volatile long upAt = 0;     // when the patch now up was put there; 0: none
    private volatile boolean wanted = false;
    private final long[] last = new long[8];
    private int nLast = 0;
    private int mem0 = 0;
    private long saidAt = 0;

    Erase(Context c, WindowManager w, FrameLayout l, Runnable shown) { ctx = c; wm = w; layer = l; onShown = shown; }

    boolean up() { return upAt > 0; }

    /** a line is up whose English is to be erased (true), or none is (false: the patch goes too) */
    void want(boolean on) { wanted = on; if (!on) hide(); }

    /** every view of the layer was taken off: the patch's own goes back in at the next patch */
    void relay() { view = null; upAt = 0; }

    void hide() {
        upAt = 0;
        main.post(() -> { if (view != null && upAt == 0) view.setVisibility(View.GONE); });
    }

    /** the same line is put back (this TV's own timer had taken it off): its patch too. Hóng Sub sends no new one while the colours are the same */
    void again() { main.post(() -> { if (wanted && view != null && upAt == 0 && view.getDrawable() != null) { view.setVisibility(View.VISIBLE); upAt = SystemClock.elapsedRealtime(); } }); }

    /** one patch, on the network's thread: made into a picture here, the screen's thread only puts it up */
    synchronized void take(JSONObject j) {
        final long t0 = SystemClock.elapsedRealtime();
        String s = j.optString("snd", "");
        long n = j.optLong("n", 0);
        if (s.equals(snd) && n > 0 && n <= lastN && lastN - n < 1000) { drop++; return; }   // an older one arriving late
        snd = s; lastN = n;
        if (j.optInt("off", 0) == 1) { hide(); return; }
        if (layer == null) return;
        String im = j.optString("im", "");
        final boolean tiny = im.startsWith("E1:");
        int c = im.indexOf("base64,");
        if (!tiny && c < 0 || im.length() > 120_000) return;
        final double x = j.optDouble("x", 0), y = j.optDouble("y", 0), w = j.optDouble("w", 0), h = j.optDouble("h", 0);
        if (!(w > 0.005 && w < 1.2 && h > 0.005 && h < 0.6)) return;
        if (j.optInt("lg", 0) > 0) lag = j.optInt("lg", 0);
        final Bitmap bm;
        try {
            if (tiny) {
                Bitmap t = tiny(im);
                if (t == null) return;
                bm = t;
            } else {
            byte[] d = Base64.decode(im.substring(c + 7), Base64.DEFAULT);
            turn = (turn + 1) % buf.length;
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inMutable = true;
            o.inSampleSize = 1;
            o.inBitmap = buf[turn];
            Bitmap b;
            try { b = BitmapFactory.decodeByteArray(d, 0, d.length, o); }
            catch (IllegalArgumentException e) { o.inBitmap = null; b = BitmapFactory.decodeByteArray(d, 0, d.length, o); }   // this one is bigger than the picture kept for it
            if (b == null) return;
            buf[turn] = bm = b;
            }
        } catch (Throwable e) { return; }
        main.post(() -> {
            if (!wanted) { drop++; return; }
            try {
                DisplayMetrics dm = new DisplayMetrics();
                wm.getDefaultDisplay().getRealMetrics(dm);
                if (view == null) {
                    view = new ImageView(ctx);
                    view.setScaleType(ImageView.ScaleType.FIT_XY);
                    layer.addView(view, 0);
                }
                int L = (int) Math.round(x * dm.widthPixels), T = (int) Math.round(y * dm.heightPixels), W = Math.max(1, (int) Math.round(w * dm.widthPixels)), H = Math.max(1, (int) Math.round(h * dm.heightPixels));
                FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) view.getLayoutParams();
                if (lp.width != W || lp.height != H || lp.leftMargin != L || lp.topMargin != T) {
                    lp.width = W; lp.height = H; lp.leftMargin = L; lp.topMargin = T;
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

    /** the small form that comes through the Cloudflare relay, one per line (ertTiny in Hóng Sub): a grid of colours, and the strokes as runs of no / yes, half a byte each */
    private static Bitmap tiny(String t) {
        try {
            String[] p = t.split(":"), z = p[1].split(",");
            int W = Integer.parseInt(z[0]), H = Integer.parseInt(z[1]), cw = Integer.parseInt(z[2]), ch = Integer.parseInt(z[3]);
            byte[] s = Base64.decode(p[2], Base64.DEFAULT), r = Base64.decode(p[3], Base64.DEFAULT);
            if (W < 1 || W > 400 || H < 1 || H > 200 || cw < 2 || cw > 32 || ch < 2 || ch > 16 || s.length < cw * ch * 2) return null;
            float[][] c = new float[cw * ch][3];
            for (int i = 0; i < c.length; i++) { int n = (s[i * 2] & 255) << 8 | (s[i * 2 + 1] & 255); c[i][0] = (n >> 11) * 255f / 31; c[i][1] = (n >> 5 & 63) * 255f / 63; c[i][2] = (n & 31) * 255f / 31; }
            int[] px = new int[W * H];
            int k = 0, bit = 0, i = 0, all = r.length * 2;
            while (i < px.length && k < all) {
                int n = 0, v;
                do { v = (k & 1) == 0 ? (r[k >> 1] >> 4) & 15 : r[k >> 1] & 15; k++; n += v; } while (v == 15 && k < all);
                for (int e = Math.min(px.length, i + n); i < e; i++) {
                    if (bit == 0) continue;
                    float fx = Math.max(0, Math.min(cw - 1, (i % W + .5f) * cw / W - .5f)), fy = Math.max(0, Math.min(ch - 1, (i / W + .5f) * ch / H - .5f));
                    int x0 = (int) fx, y0 = (int) fy, x1 = Math.min(cw - 1, x0 + 1), y1 = Math.min(ch - 1, y0 + 1);
                    float tx = fx - x0, ty = fy - y0;
                    int q = 0xFF;
                    for (int j = 0; j < 3; j++) q = q << 8 | Math.round((c[y0 * cw + x0][j] * (1 - tx) + c[y0 * cw + x1][j] * tx) * (1 - ty) + (c[y1 * cw + x0][j] * (1 - tx) + c[y1 * cw + x1][j] * tx) * ty);
                    px[i] = q;
                }
                bit ^= 1;
            }
            return Bitmap.createBitmap(px, W, H, Bitmap.Config.ARGB_8888);
        } catch (Throwable e) { return null; }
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
            if (s[4] > 90) { slow = 1; nLast = 0; Diag.log("miếng che chữ gốc: TV dán " + s[4] + " ms một hình, báo Hóng Sub gửi thưa lại"); }
        }
        final long now = SystemClock.elapsedRealtime();
        if (shown == 1 || shown == 50 || now - saidAt > 300_000) {
            final boolean start = shown == 1;
            saidAt = now;
            new Thread(() -> {   // measuring the memory takes a few dozen ms: not on the screen's thread
                int m = (int) (android.os.Debug.getPss() / 1024);
                if (start) { mem0 = m; Diag.log("miếng che chữ gốc: bắt đầu, app dùng " + m + " MB"); }
                else Diag.log("miếng che chữ gốc: " + shown + " hình, dán " + ms + " ms (lâu nhất " + max + "), trễ " + lag + " ms, bỏ " + drop + ", bộ nhớ " + mem0 + " → " + m + " MB");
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
