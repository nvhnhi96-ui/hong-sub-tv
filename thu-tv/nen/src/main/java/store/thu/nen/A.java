package store.thu.nen;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.widget.ImageView;

/** Only for the test of the TV app on a made-up Android TV: a full-screen picture standing in for the game on HDMI. */
public class A extends Activity {
    private ImageView v;
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        v = new ImageView(this);
        v.setScaleType(ImageView.ScaleType.FIT_XY);
        v.setSystemUiVisibility(View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        setContentView(v);
        go(getIntent());
    }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); go(i); }
    private void go(Intent i) {
        final String u = i.getStringExtra("u");
        if (u == null) return;
        new Thread(() -> {
            try { final Bitmap b = BitmapFactory.decodeStream(new java.net.URL(u).openStream()); runOnUiThread(() -> v.setImageBitmap(b)); } catch (Exception e) { android.util.Log.e("nen", "" + e); }
        }).start();
    }
}
