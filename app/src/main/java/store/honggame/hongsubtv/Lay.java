package store.honggame.hongsubtv;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BlurMaskFilter;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.view.View;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * The Vietnamese exactly as Hóng Sub laid it out (27/12/2026, shop: "app tính vị trí, cỡ chữ, xuống dòng, màu; TV chỉ dán đúng như vậy"):
 * every piece with its place, width, letter size and colour, in px of a screen of 1920 x 1080 (tvLay in Hóng Sub). Nothing is measured,
 * wrapped or moved here; a piece is only stretched by the hair this TV's own letters differ. Under the letters a dark outline and a
 * soft shadow, made once per line.
 */
final class Lay extends View {
    static final class Set {
        String key;
        String[] t;
        float[] x, y, w, f, k;      // px of this screen: left, baseline, width, letter size; k: the stretch
        int[] c;
        Typeface face;
        Bitmap halo;
        int hx, hy, l, tp, r, b;
        int vx, vy, vw, vh;                     // the part of the screen it takes
        android.graphics.drawable.Drawable band; // "Dải nền che chữ gốc": the black band under the newest line, where the app has it
        long ms;
    }

    private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG), k = new Paint(Paint.FILTER_BITMAP_FLAG);
    private Set s;

    Lay(Context c) { super(c); k.setColor(Color.BLACK); setVisibility(GONE); }

    Set now() { return s; }
    void put(Set n) {
        s = n;
        if (n != null && n.halo != null && getLayoutParams() instanceof android.widget.FrameLayout.LayoutParams) {   // only as large as the line: the TV draws no more than that anew
            android.widget.FrameLayout.LayoutParams lp = (android.widget.FrameLayout.LayoutParams) getLayoutParams();
            int w = n.vw, h = n.vh;
            if (lp.width != w || lp.height != h || lp.leftMargin != n.vx || lp.topMargin != n.vy) { lp.width = w; lp.height = h; lp.leftMargin = n.vx; lp.topMargin = n.vy; setLayoutParams(lp); }
        }
        invalidate();
    }

    /** made ready on the network's thread */
    static Set make(JSONObject j, Typeface face, int W, int H) {
        if (j == null) return null;
        try {
            long t0 = android.os.SystemClock.elapsedRealtime();
            JSONArray r = j.optJSONArray("r");
            if (r == null || r.length() > 40) return null;
            int n = r.length();
            Set s = new Set();
            s.key = j.toString() + W + "x" + H;
            s.t = new String[n]; s.x = new float[n]; s.y = new float[n]; s.w = new float[n]; s.f = new float[n]; s.k = new float[n]; s.c = new int[n]; s.face = face;
            if (n == 0) return s;   // a new English line is being translated: nothing to read yet, its letters are hidden by the patch alone
            Paint q = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
            q.setTypeface(face);
            float sx = W / 1920f, sy = H / 1080f, x0 = 1e9f, y0 = 1e9f, x1 = -1e9f, y1 = -1e9f, big = 0;
            float o = (float) Math.max(0.02, Math.min(0.3, j.optDouble("o", 0.158))), g = (float) Math.max(0, Math.min(0.6, j.optDouble("g", 0.237)));
            for (int i = 0; i < n; i++) {
                JSONArray e = r.getJSONArray(i);
                s.x[i] = (float) e.getDouble(0) * sx; s.y[i] = (float) e.getDouble(1) * sy; s.w[i] = (float) e.getDouble(2) * sx; s.f[i] = Math.max(6f, (float) e.getDouble(3) * sy);
                int c = Color.WHITE;
                try { c = Color.parseColor(e.optString(4, "#ffffff")); } catch (Exception ignored) { }
                s.c[i] = c; s.t[i] = e.optString(5, "");
                q.setTextSize(s.f[i]);
                float m = q.measureText(s.t[i]);
                s.k[i] = m > 0 ? Math.max(0.8f, Math.min(1.25f, s.w[i] / m)) : 1f;
                x0 = Math.min(x0, s.x[i]); x1 = Math.max(x1, s.x[i] + s.w[i]); y0 = Math.min(y0, s.y[i] - s.f[i] * 1.05f); y1 = Math.max(y1, s.y[i] + s.f[i] * 0.32f);
                big = Math.max(big, s.f[i]);
            }
            float m = big * (o + g * 2.2f) + 2;
            s.l = Math.round(x0); s.tp = Math.round(y0); s.r = Math.round(x1); s.b = Math.round(y1);
            int bx = Math.max(0, (int) (x0 - m)), by = Math.max(0, (int) (y0 - m)), bw = Math.min(W, (int) Math.ceil(x1 + m)) - bx, bh = Math.min(H, (int) Math.ceil(y1 + m)) - by;
            if (bw < 4 || bh < 4 || (long) bw * bh > 4_000_000L) return null;
            Bitmap a = Bitmap.createBitmap(bw, bh, Bitmap.Config.ALPHA_8);
            Canvas c = new Canvas(a);
            c.translate(-bx, -by);
            q.setStyle(Paint.Style.FILL_AND_STROKE); q.setStrokeJoin(Paint.Join.ROUND); q.setColor(Color.BLACK);
            for (int i = 0; i < n; i++) { q.setTextSize(s.f[i]); q.setTextScaleX(s.k[i]); q.setStrokeWidth(s.f[i] * o * 2); c.drawText(s.t[i], s.x[i], s.y[i], q); }
            Bitmap out = Bitmap.createBitmap(bw, bh, Bitmap.Config.ALPHA_8);
            Canvas d = new Canvas(out);
            Paint z = new Paint(Paint.ANTI_ALIAS_FLAG);
            z.setColor(Color.argb((int) Math.round(255 * Math.max(0.2, Math.min(1, j.optDouble("a", 0.88)))), 0, 0, 0));
            if (g > 0.01f) {
                Paint bp = new Paint(Paint.ANTI_ALIAS_FLAG);
                bp.setMaskFilter(new BlurMaskFilter(Math.max(1f, big * g * 1.25f), BlurMaskFilter.Blur.NORMAL));
                int[] off = new int[2];
                Bitmap glow = a.extractAlpha(bp, off);
                d.drawBitmap(glow, off[0], off[1], z);
                glow.recycle();
            }
            d.drawBitmap(a, 0, 0, z);
            a.recycle();
            s.halo = out; s.hx = bx; s.hy = by;
            s.vx = bx; s.vy = by; s.vw = bw; s.vh = bh;
            JSONArray bd = j.optJSONArray("bd");
            if (bd != null && bd.length() >= 5) {
                int l = Math.max(0, Math.round((float) bd.getDouble(0) * sx)), t = Math.max(0, Math.round((float) bd.getDouble(1) * sy));
                int e = Math.min(W, Math.round((float) (bd.getDouble(0) + bd.getDouble(2)) * sx)), u = Math.min(H, Math.round((float) (bd.getDouble(1) + bd.getDouble(3)) * sy));
                float f0 = Math.max(6f, (float) bd.getDouble(4) * sy);
                if (e - l > 8 && u - t > 8) {
                    s.band = new OverlayService.SoftPatch(Color.BLACK, 255, Math.round(f0 * 6.4f), Math.round(f0 * 0.78f), true);
                    s.band.setBounds(l, t, e, u);
                    int r2 = Math.max(bx + bw, e), b2 = Math.max(by + bh, u);
                    s.vx = Math.min(bx, l); s.vy = Math.min(by, t); s.vw = r2 - s.vx; s.vh = b2 - s.vy;
                }
            }
            s.ms = android.os.SystemClock.elapsedRealtime() - t0;
            return s;
        } catch (Throwable e) { return null; }
    }

    @Override protected void onDraw(Canvas c) {
        Set q = s;
        if (q == null) return;
        if (q.halo == null) return;
        c.translate(-q.vx, -q.vy);
        if (q.band != null) q.band.draw(c);
        c.drawBitmap(q.halo, q.hx, q.hy, k);
        p.setTypeface(q.face);
        for (int i = 0; i < q.t.length; i++) { p.setTextSize(q.f[i]); p.setTextScaleX(q.k[i]); p.setColor(q.c[i]); c.drawText(q.t[i], q.x[i], q.y[i], p); }
    }
}
