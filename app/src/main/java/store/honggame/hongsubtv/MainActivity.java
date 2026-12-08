package store.honggame.hongsubtv;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.StateListDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/** TV home screen: shows the pairing code, asks for the overlay permission and toggles the subtitle bar. */
public class MainActivity extends Activity {
    private static final int YELLOW = Color.rgb(255, 196, 0);
    private static final int INK = Color.rgb(11, 11, 13);
    private static final int MUTED = Color.rgb(160, 160, 172);

    private Prefs prefs;
    private TextView codeView, ipView;
    private TextView statusView, verView;
    private Button permBtn, runBtn, testBtn, codeBtn, repBtn;
    private TextView repLbl;
    private boolean repBusy;
    private final android.os.Handler tick = new android.os.Handler(android.os.Looper.getMainLooper());
    private final Runnable ticker = new Runnable() { @Override public void run() { refresh(); tick.postDelayed(this, 2000); } };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        Crash.install(this);
        prefs = new Prefs(this);
        setContentView(buildUi());
    }

    @Override
    protected void onResume() {
        super.onResume();
        // opening the app means the TV should be ready: start listening right away
        if (canOverlay() && (!prefs.running() || !OverlayService.alive)) restartService(null);
        refresh();
        tick.removeCallbacks(ticker); tick.postDelayed(ticker, 2000);
        if (!canOverlay()) permBtn.requestFocus(); else runBtn.requestFocus();
        // a new build: fetch it and install now (the app is open, so Android may show one "Cập nhật" button)
        Updater.check(this, true, 10 * 60 * 1000L, (t, busy) -> { if (verView != null) verView.setText(t); });
    }

    @Override
    protected void onPause() {
        super.onPause();
        tick.removeCallbacks(ticker);
    }

    private static String agoText(long ms) {
        long s = ms / 1000;
        return s < 60 ? s + " giây trước" : (s / 60) + " phút trước";
    }

    /* what reached this TV from the computer: so the person sees right away whether the computer is connected */
    private String linkText() {
        long lan = Link.ago(Link.lanAt), rel = Link.ago(Link.relayAt), ping = Link.ago(Link.pingAt);
        long last = Math.min(lan, rel);
        String pc = Link.pcIp.isEmpty() ? "" : " " + Link.pcIp;
        if (last < 10 * 60 * 1000L)
            return "Đang nhận phụ đề từ máy tính" + (lan <= rel ? pc + " (qua mạng nhà)" : " (qua mã TV " + prefs.code() + ")")
                    + ", lần cuối " + agoText(last) + ". Có thể chuyển sang cổng HDMI của PS5.";
        if (ping < 60 * 1000L)
            return "Máy tính" + pc + " đã nối với TV. Đang chờ phụ đề: trên máy tính bấm Bắt đầu dịch. Có thể chuyển sang cổng HDMI của PS5.";
        boolean net = Link.relayOkAt != 0 && Link.ago(Link.relayOkAt) < 30 * 1000L;
        return "Chưa có máy tính nào gửi tới TV này. Trên máy tính: Hóng Sub › Kết nối PS và TV › chọn Android TV, rồi bấm \"Tìm TV\" hoặc gõ mã "
                + prefs.code() + " vào ô Mã TV."
                + (net ? "" : " (TV đang không vào được internet: chỉ nối được khi máy tính dùng chung mạng với TV.)");
    }

    private int dp(float v) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics());
    }

    private TextView text(String s, float sp, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        t.setTextColor(color);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }

    private Button button(String label, boolean primary, View.OnClickListener l) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        b.setFocusable(true);
        b.setPadding(dp(18), dp(10), dp(18), dp(10));
        GradientDrawable normal = new GradientDrawable();
        normal.setCornerRadius(dp(10));
        normal.setColor(primary ? YELLOW : Color.rgb(32, 32, 40));
        normal.setStroke(dp(2), primary ? YELLOW : Color.rgb(55, 55, 66));
        GradientDrawable focused = new GradientDrawable();
        focused.setCornerRadius(dp(10));
        focused.setColor(primary ? Color.rgb(255, 214, 80) : Color.rgb(48, 48, 58));
        focused.setStroke(dp(3), Color.WHITE);
        StateListDrawable s = new StateListDrawable();
        s.addState(new int[]{android.R.attr.state_focused}, focused);
        s.addState(new int[]{android.R.attr.state_pressed}, focused);
        s.addState(new int[]{}, normal);
        b.setBackground(s);
        b.setTextColor(primary ? INK : Color.WHITE);
        b.setOnClickListener(l);
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        p.setMargins(0, 0, dp(10), dp(10));
        b.setLayoutParams(p);
        return b;
    }

    private LinearLayout row() {
        LinearLayout r = new LinearLayout(this);
        r.setOrientation(LinearLayout.HORIZONTAL);
        r.setGravity(Gravity.CENTER_VERTICAL);
        return r;
    }

    private View buildUi() {
        ScrollView sv = new ScrollView(this);
        sv.setBackgroundColor(INK);
        sv.setFillViewport(true);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.HORIZONTAL);
        root.setPadding(dp(48), dp(32), dp(48), dp(32));
        sv.addView(root);

        // Left column: brand + code
        LinearLayout left = new LinearLayout(this);
        left.setOrientation(LinearLayout.VERTICAL);
        root.addView(left, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));

        TextView brand = text("HÓNG SUB TV", 34, Color.WHITE, true);
        left.addView(brand);
        left.addView(text("by Hóng Game Store · honggame.store", 14, MUTED, false));

        TextView codeLbl = text("MÃ TV CỦA BẠN", 14, YELLOW, true);
        codeLbl.setPadding(0, dp(26), 0, dp(4));
        left.addView(codeLbl);
        codeView = text("", 64, Color.WHITE, true);
        codeView.setLetterSpacing(0.18f);
        left.addView(codeView);
        TextView ipLbl = text("IP MẠNG CỦA TV", 14, YELLOW, true);
        ipLbl.setPadding(0, dp(18), 0, dp(4));
        left.addView(ipLbl);
        ipView = text("", 40, Color.WHITE, true);
        left.addView(ipView);
        TextView codeHelp = text("Trên máy tính: Hóng Sub › Kết nối PS và TV › bấm \"Tìm TV\", hoặc nhập IP này. Máy tính và TV phải dùng chung một mạng wifi/modem. Không cùng mạng thì dùng mã TV.", 15, MUTED, false);
        codeHelp.setPadding(0, dp(4), 0, 0);
        left.addView(codeHelp);

        statusView = text("", 16, Color.WHITE, true);
        statusView.setPadding(0, dp(22), 0, 0);
        left.addView(statusView);

        // the app keeps itself up to date: this line says which build runs and what the updater is doing
        verView = text("Bản " + Updater.current(this), 14, MUTED, false);
        verView.setPadding(0, dp(14), 0, 0);
        left.addView(verView);

        // Right column: steps + controls
        LinearLayout right = new LinearLayout(this);
        right.setOrientation(LinearLayout.VERTICAL);
        right.setPadding(dp(32), 0, 0, 0);
        root.addView(right, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1.2f));

        right.addView(text("1. Cho phép hiển thị trên ứng dụng khác", 17, Color.WHITE, true));
        permBtn = button("Cấp quyền", true, v -> askPermission());
        LinearLayout r1 = row(); r1.setPadding(0, dp(8), 0, dp(14)); r1.addView(permBtn); right.addView(r1);

        right.addView(text("2. Trên máy tính: mở Hóng Sub › Kết nối PS và TV › bấm Tìm TV (hoặc nhập IP bên trái)", 17, Color.WHITE, true));
        LinearLayout r2 = row(); r2.setPadding(0, dp(8), 0, dp(14));
        runBtn = button("Bật phụ đề", true, v -> toggleRun());
        testBtn = button("Thử hiện chữ", false, v -> restartService(OverlayService.ACTION_REFRESH));
        r2.addView(runBtn); r2.addView(testBtn); right.addView(r2);

        right.addView(text("3. Chuyển TV sang cổng HDMI của PS5 và chơi. Phụ đề hiện đè lên game.", 17, Color.WHITE, true));

        // every text setting (size, place, English line, reading aloud) is set in Hóng Sub on the computer
        TextView setLbl = text("Cỡ chữ, chỗ hiện chữ, câu tiếng Anh và giọng đọc chỉnh trên máy tính: Hóng Sub › Kết nối PS và TV. TV đổi theo ngay.", 15, MUTED, false);
        setLbl.setPadding(0, dp(20), 0, dp(8));
        right.addView(setLbl);
        LinearLayout r4 = row();
        codeBtn = button("Đổi mã TV", false, v -> { prefs.newCode(); applyLive(); });
        r4.addView(codeBtn);
        // 8/12/2026: the TV had no way to send a report by hand
        repBtn = button("Gửi lỗi cho shop", false, v -> sendReport());
        r4.addView(repBtn);
        right.addView(r4);
        repLbl = text("", 15, MUTED, false);
        repLbl.setPadding(0, dp(6), 0, 0);
        right.addView(repLbl);

        TextView help = text("Cần hỗ trợ cài đặt? Vào nhóm Telegram Hóng Sub (t.me/honggamesub) để được hướng dẫn.", 14, MUTED, false);
        help.setPadding(0, dp(18), 0, 0);
        right.addView(help);
        return sv;
    }

    private boolean canOverlay() {
        return Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(this);
    }

    private void askPermission() {
        if (Build.VERSION.SDK_INT < 23) return;
        try {
            startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName())));
        } catch (ActivityNotFoundException e) {
            try {
                startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())));
            } catch (ActivityNotFoundException e2) {
                statusView.setText("TV này không mở được màn hình cấp quyền. Vào Cài đặt › Ứng dụng › Hóng Sub TV › Quyền đặc biệt › Hiển thị trên ứng dụng khác.");
            }
        }
    }

    private void toggleRun() {
        if (prefs.running()) {
            Intent i = new Intent(this, OverlayService.class).setAction(OverlayService.ACTION_STOP);
            startService(i);
            prefs.running(false);
        } else {
            if (!canOverlay()) { askPermission(); return; }
            restartService(null);
        }
        refresh();
    }

    private void restartService(String action) {
        if (!canOverlay()) { askPermission(); return; }
        Intent i = new Intent(this, OverlayService.class);
        if (action != null) i.setAction(action);
        if (Build.VERSION.SDK_INT >= 26) startForegroundService(i); else startService(i);
        prefs.running(true);
        refresh();
    }

    private void applyLive() {
        if (prefs.running()) restartService(OverlayService.ACTION_REFRESH);
        refresh();
    }

    private void refresh() {
        codeView.setText(prefs.code());
        String ip = LanServer.ipFast(() -> runOnUiThread(this::refresh));
        ipView.setText(ip.isEmpty() ? "Chưa nối mạng" : ip);
        boolean ok = canOverlay();
        permBtn.setText(ok ? "Đã có quyền ✓" : "Cấp quyền");
        runBtn.setText(prefs.running() ? "Tắt phụ đề" : "Bật phụ đề");
        if (!ok) {
            statusView.setTextColor(Color.rgb(255, 159, 67));
            statusView.setText("Chưa có quyền hiển thị trên ứng dụng khác. Bấm \"Cấp quyền\", bật Hóng Sub TV rồi quay lại.");
        } else if (prefs.running()) {
            boolean got = Math.min(Link.ago(Link.lanAt), Link.ago(Link.relayAt)) < 10 * 60 * 1000L || Link.ago(Link.pingAt) < 60 * 1000L;
            statusView.setTextColor(got ? Color.rgb(61, 220, 132) : Color.rgb(255, 159, 67));
            statusView.setText(linkText());
        } else {
            statusView.setTextColor(Color.WHITE);
            statusView.setText("Bấm \"Bật phụ đề\" để bắt đầu.");
        }
    }

    private void sendReport() {
        if (repBusy) return;
        repBusy = true;
        repBtn.setEnabled(false);
        repLbl.setText("Đang gửi…");
        Diag.log("khách bấm Gửi lỗi cho shop");
        Diag.userReport(this, prefs.code(), rid -> {
            repBusy = false;
            repBtn.setEnabled(true);
            if (rid == null) repLbl.setText("Chưa gửi được. Kiểm tra mạng của TV rồi bấm lại.");
            else if (rid.isEmpty()) repLbl.setText("Vừa gửi rồi, chờ 1 phút rồi bấm lại.");
            else repLbl.setText("Đã gửi cho shop. Mã báo lỗi: " + rid + ". Nhắn mã này cho shop qua Zalo/Telegram.");
        });
    }
}
