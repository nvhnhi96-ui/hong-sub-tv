package store.honggame.ocrbench;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Rect;
import android.os.Debug;
import android.os.SystemClock;
import android.util.Log;

import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;

import com.google.android.gms.tasks.Tasks;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** Every picture in the test assets (img/*.png) read with ML Kit; the lines, their confidence and the time of each
 *  reading go to files/mlkit.json of the app (taken off with "run-as"). */
@RunWith(AndroidJUnit4.class)
public class MlkitBench {
    private static Bitmap load(Context c, String name) throws Exception {
        try (InputStream in = c.getAssets().open("img/" + name)) { return BitmapFactory.decodeStream(in); }
    }

    @Test
    public void readAll() throws Exception {
        Context tc = InstrumentationRegistry.getInstrumentation().getContext();
        Context ac = InstrumentationRegistry.getInstrumentation().getTargetContext();
        String[] names = tc.getAssets().list("img");
        Arrays.sort(names);
        long pss0 = Debug.getPss();
        Log.i("OCRBENCH", "start " + names.length + " pictures");
        long t0 = SystemClock.elapsedRealtime();
        TextRecognizer r = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
        Tasks.await(r.process(InputImage.fromBitmap(load(tc, names[0]), 0)));   // the model loaded, first reading
        long initMs = SystemClock.elapsedRealtime() - t0;
        Log.i("OCRBENCH", "first reading done in " + initMs + " ms");
        long deadline = SystemClock.elapsedRealtime() + 20 * 60 * 1000L;   // a stuck or very slow emulator: keep what was read
        JSONObject items = new JSONObject();
        long pssMax = 0;
        for (String n : names) {
            Bitmap b = load(tc, n);
            long s = SystemClock.elapsedRealtime();
            Text res = Tasks.await(r.process(InputImage.fromBitmap(b, 0)));
            long ms = SystemClock.elapsedRealtime() - s;
            List<Text.Line> ls = new ArrayList<>();
            for (Text.TextBlock bl : res.getTextBlocks()) ls.addAll(bl.getLines());
            ls.sort((p, q) -> {
                Rect a = p.getBoundingBox(), c = q.getBoundingBox();
                if (a == null || c == null) return 0;
                int ya = a.centerY(), yc = c.centerY();
                if (Math.abs(ya - yc) > Math.min(a.height(), c.height()) / 2) return Integer.compare(ya, yc);
                return Integer.compare(a.left, c.left);
            });
            JSONArray arr = new JSONArray();
            StringBuilder sb = new StringBuilder();
            for (Text.Line l : ls) {
                JSONObject o = new JSONObject();
                o.put("t", l.getText());
                o.put("c", (double) l.getConfidence());
                Rect bb = l.getBoundingBox();
                o.put("h", bb == null ? 0 : bb.height());
                arr.put(o);
                if (sb.length() > 0) sb.append('\n');
                sb.append(l.getText());
            }
            JSONObject it = new JSONObject();
            it.put("text", sb.toString());
            it.put("ms", ms);
            it.put("lines", arr);
            items.put(n.replace(".png", ""), it);
            b.recycle();
            if (items.length() % 25 == 0) {
                long p = Debug.getPss(); if (p > pssMax) pssMax = p;
                Log.i("OCRBENCH", items.length() + "/" + names.length + " last " + ms + " ms");
                save(ac, initMs, pss0, pssMax, items);
            }
            if (SystemClock.elapsedRealtime() > deadline) { Log.i("OCRBENCH", "time up"); break; }
        }
        save(ac, initMs, pss0, pssMax, items);
        Log.i("OCRBENCH", "done " + items.length() + " init " + initMs + " ms");
    }

    private static void save(Context ac, long initMs, long pss0, long pssMax, JSONObject items) throws Exception {
        JSONObject out = new JSONObject();
        out.put("model", "mlkit");
        out.put("init_ms", initMs);
        out.put("pss_kb_before", pss0);
        out.put("pss_kb_max", Math.max(pssMax, Debug.getPss()));
        out.put("items", items);
        try (FileOutputStream f = new FileOutputStream(new File(ac.getFilesDir(), "mlkit.json"))) {
            f.write(out.toString().getBytes(StandardCharsets.UTF_8));
        }
    }
}
